import { Injectable, NgZone, OnDestroy, inject } from '@angular/core';
import { BehaviorSubject, Observable, Subject, Subscription } from 'rxjs';
import { DetectedNote } from '../../models/transcription.model';
import { DETECTION_SAMPLE_RATE } from '../note-detector';
import { WorkerDetector } from '../worker-detector';
import { PlaybackClock } from '../workout-stage';
import { Calibration, calibrationOf } from './calibration';
import { CalibrationPlan } from './calibration-view';
import { CAPTURE_PROCESSOR, captureWorkletUrlOf } from './capture-worklet';
import { ListenBar } from './listen-bars';
import { SongClock } from './listen-clock';
import { ListenReply, ListenRequest } from './listen-protocol';
import { LiveMarks, liveMarksAfter, liveMarksOf } from './live-marks';
import { TrackedHop, TrackedNote } from './pitch-tracker';
import { BarVerdict, barVerdictOf, playedNotesOf } from './verdict';

/**
 * The listener (W4, design Part 3): the microphone, the live marks and the per-bar verdicts. Provided by the workout
 * page, so leaving the page lets go of the mic.
 *
 * Off until asked: **Listen** asks for the mic with echo cancellation, noise suppression and automatic gain off -
 * they mangle a guitar. The mic goes through a capture worklet to the listening worker (`listen.worker.ts`), which
 * tracks it live and keeps the last forty seconds. Each YOUR TURN bar, once played, is cut out a beat either side and
 * sent to the Basic Pitch worker; its verdict lands on its own bar, however late, unless that bar has been played
 * again since.
 *
 * Calibration is per device and kept in `localStorage`: without it there is no latency to take off, so nothing is
 * marked until it is done.
 *
 * **Every pass is reported** (W5), listening or not: once a pass is over - the loop coming round, Stop, the end, the
 * exercise changing, the page left - and every verdict of it has landed, `passes$` says how far it played and what was
 * heard. The page keeps it as a run.
 *
 * **Every bar judged keeps what was heard** (W6): the audio Basic Pitch was given and what it reported, on the pass, so
 * a run can be saved as takes to tune the verdicts against.
 */

export type ListenStatus = 'off' | 'starting' | 'needsCalibration' | 'calibrating' | 'listening' | 'denied' | 'failed';

export interface ListenDevice {
  id: string;
  label: string;
}

export type AttemptVerdict =
  | { state: 'pending' }
  | { state: 'done'; verdict: BarVerdict }
  | { state: 'unavailable'; reason: string };

export interface ListenState {
  status: ListenStatus;
  /** What to tell the player: why the mic is off, what calibration found. */
  message: string | null;
  devices: ListenDevice[];
  deviceId: string | null;
  calibration: Calibration | null;
  /** By view bar: the marks lit while it was played. */
  live: Record<number, LiveMarks>;
  /** By view bar: its verdict. */
  verdicts: Record<number, AttemptVerdict>;
  /** How long the last verdict took Basic Pitch, and on what: the design's speed check. */
  detectMs: number | null;
  backend: string | null;
}

/** What listening heard in a response (W6): the audio Basic Pitch was given, and what it reported. */
export interface HeardBar {
  /** The bar's stretch of the mic, a beat either side, mono at `DETECTION_SAMPLE_RATE`. */
  audio: Float32Array;
  /** What Basic Pitch reported, onsets from the audio's start. */
  detected: DetectedNote[];
  /** How far the audio begins before the bar: a beat. */
  leadSec: number;
  /** The calibrated latency taken off as the bar was cut. */
  latencySec: number;
  /** Where Basic Pitch ran: `webgl`, `cpu`. */
  backend: string | null;
}

/**
 * One pass of the bars listened to, once it is over and its verdicts are in (W5): what a run is made of. A pass is the
 * exercise from its start until the loop comes round, Stop, its end, another exercise or tempo, or the page is left;
 * a pause and a resume are one pass.
 */
export interface ListenedPass {
  /** The bars `listenTo` was given: the same array, so the page can tell which exercise it was. */
  bars: ListenBar[];
  /** `Date.now()` when it began to play. A pass that never reached its first response is not reported. */
  startedAt: number;
  /** The furthest it played, in song time. */
  reachedSec: number;
  /** Listening was on, and calibrated, as its first response began. */
  listened: boolean;
  /** By view bar: each response begun while listening, and what was heard. None is pending. */
  verdicts: Record<number, AttemptVerdict>;
  /** By view bar: each response judged, what Basic Pitch was given and reported (W6). */
  heard: Record<number, HeardBar>;
}

/** A pass being played, or over and waiting on its verdicts. */
interface PassRecord {
  bars: ListenBar[];
  startedAt: number | null;
  reachedSec: number;
  /** Decided as its first response begins: null before. */
  listened: boolean | null;
  verdicts: Record<number, AttemptVerdict>;
  heard: Record<number, HeardBar>;
}

const OFF: ListenState = {
  status: 'off',
  message: null,
  devices: [],
  deviceId: null,
  calibration: null,
  live: {},
  verdicts: {},
  detectMs: null,
  backend: null
};

/** `localStorage` key: calibrations by device id. */
export const CALIBRATION_STORAGE_KEY = 'workout-calibration';

/** A jump back in song time this big is the loop coming round, or the player reset to the start: a new pass. */
const JUMP_BACK_SEC = 1;
/** Margin after a slice's end before it is cut: the last blocks are still on their way from the worklet. */
const SLICE_SETTLE_SEC = 0.15;
/** Calibration's clicks are cut out this far either side of the first and last. */
const CLICK_MARGIN_SEC = { before: 0.4, after: 0.8 } as const;

/** A stretch of the mic, in its context's time. */
interface MicRange {
  fromSec: number;
  toSec: number;
}

@Injectable()
export class WorkoutListenerService implements OnDestroy {
  private readonly zone = inject(NgZone);
  private readonly state = new BehaviorSubject<ListenState>(OFF);
  readonly state$: Observable<ListenState> = this.state.asObservable();

  private context: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private worker: Worker | null = null;
  private readonly detector = new WorkerDetector();
  /** Basic Pitch takes one detection at a time: each waits on the one before. */
  private detections: Promise<unknown> = Promise.resolve();
  private detectorBroken: string | null = null;
  private readonly songClock = new SongClock();
  private clockSubscription: Subscription | null = null;

  private bars: ListenBar[] = [];
  /** Bumped when playback jumps back: the loop coming round, or Play from the start. */
  private pass = 0;
  private lastSongSec = 0;
  private playing = false;
  /** The pass each bar last began in: a verdict lands only if its bar has not begun again since. */
  private readonly barPass = new Map<number, number>();
  /** Bars begun this pass and not yet sent for a verdict. */
  private open = new Set<number>();
  private nextSliceId = 0;
  private readonly slices = new Map<number, (audio: Float32Array | null) => void>();
  /** The pass being played. */
  private record: PassRecord = passRecordOf([]);
  /** Passes over and waiting on verdicts, by pass. */
  private readonly closing = new Map<number, PassRecord>();
  private readonly passesSubject = new Subject<ListenedPass>();
  /** Each pass, once it is over and every verdict of it has landed. */
  readonly passes$: Observable<ListenedPass> = this.passesSubject.asObservable();

  private calibrationPlan: CalibrationPlan | null = null;
  private calibrationHops: TrackedHop[] = [];
  private calibrationNotes: TrackedNote[] = [];
  /** The song-to-mic offset while calibration played: the player's stop resets the clock before the page says it ended. */
  private calibrationOffset: number | null = null;
  /** The calibration has played through once: the player's jump back to the start must not move its offset. */
  private calibrationPlayed = false;

  get snapshot(): ListenState {
    return this.state.value;
  }

  ngOnDestroy(): void {
    this.stop();
    this.detector.terminate();
    this.clockSubscription?.unsubscribe();
  }

  /** Asks for the mic - `deviceId`'s, or the default - and starts listening. */
  async start(deviceId: string | null = null): Promise<void> {
    this.stop();
    this.update({ status: 'starting', message: null, deviceId });
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          deviceId: deviceId ? { exact: deviceId } : undefined,
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false
        }
      });
    } catch (error) {
      const denied = error instanceof DOMException && (error.name === 'NotAllowedError' || error.name === 'SecurityError');
      this.update({
        status: denied ? 'denied' : 'failed',
        message: denied
          ? 'The microphone was not allowed, so listening is off. The workout plays as before.'
          : `No microphone could be opened (${errorMessageOf(error)}). The workout plays as before.`
      });
      return;
    }

    try {
      await this.openAudio(this.stream);
    } catch (error) {
      this.stop();
      this.update({ status: 'failed', message: `Listening could not start: ${errorMessageOf(error)}.` });
      return;
    }

    const devices = (await navigator.mediaDevices.enumerateDevices())
      .filter(device => device.kind === 'audioinput')
      .map((device, index) => ({ id: device.deviceId, label: device.label || `Microphone ${index + 1}` }));
    const usedId = this.stream.getAudioTracks()[0]?.getSettings().deviceId ?? deviceId;
    const calibration = storedCalibrationsOf()[usedId || 'default'] ?? null;
    if (calibration) this.post({ type: 'floor', floorDb: calibration.floorDb });
    this.update({
      status: calibration ? 'listening' : 'needsCalibration',
      devices,
      deviceId: usedId ?? null,
      calibration,
      message: calibration ? null : 'Calibrate once on this microphone, with headphones on, before anything is marked.'
    });
  }

  /** Lets go of the mic. A response being played is left without a verdict, and says why. */
  stop(): void {
    for (const bar of this.bars) {
      if (this.open.has(bar.bar)) this.land(bar, this.pass, { state: 'unavailable', reason: 'Listening was turned off.' });
    }
    this.slices.forEach(resolve => resolve(null));
    this.stream?.getTracks().forEach(track => track.stop());
    this.stream = null;
    void this.context?.close();
    this.context = null;
    this.worker?.terminate();
    this.worker = null;
    this.calibrationPlan = null;
    this.slices.clear();
    this.open = new Set();
    if (this.state.value.status !== 'off') this.update({ ...OFF });
  }

  /** Follows the player: its clock lines song time up with the mic's, and says when a bar is done. */
  follow(clock$: Observable<PlaybackClock>): void {
    this.clockSubscription?.unsubscribe();
    this.clockSubscription = clock$.subscribe(clock => this.onClock(clock));
  }

  /** The bars to listen to: the exercise on screen's responses. Clears the marks, and ends the pass of the bars before. */
  listenTo(bars: ListenBar[]): void {
    this.closeBars(this.lastSongSec);
    this.bars = bars;
    this.barPass.clear();
    this.newPass();
    // The new bars play from their own start: that is not a jump back from wherever the old ones were.
    this.lastSongSec = 0;
    this.update({ live: {}, verdicts: {} });
  }

  /**
   * Ends the pass being played and reports every pass still waiting, now: a verdict not in yet is left unavailable.
   * For the page to call as it is left, while it still hears `passes$`.
   */
  flushPasses(): void {
    this.closeBars(this.lastSongSec);
    this.newPass();
    for (const [pass, record] of this.closing) {
      for (const bar of Object.keys(record.verdicts).map(Number)) {
        if (record.verdicts[bar].state === 'pending') {
          record.verdicts[bar] = { state: 'unavailable', reason: 'The page was left before its verdict came back.' };
        }
      }
      this.settle(pass);
    }
  }

  /** Calibration begins: the page plays `plan.view`, and calls `finishCalibration` when it has played out. */
  beginCalibration(plan: CalibrationPlan): void {
    if (!this.context) return;
    // Whatever was playing ends here: the calibration is not a pass of the exercise.
    this.closeBars(this.lastSongSec);
    this.newPass();
    this.calibrationPlan = plan;
    this.calibrationHops = [];
    this.calibrationNotes = [];
    this.calibrationOffset = null;
    this.calibrationPlayed = false;
    // It plays from the start: that is not a jump back from wherever the exercise was.
    this.lastSongSec = 0;
    this.songClock.reset();
    this.update({ status: 'calibrating', message: null });
  }

  /**
   * The calibration has played: work it out, and keep it for this device if it worked. The answers to the clicks are
   * timed by Basic Pitch, as the verdicts are, so any lean in its onsets is measured out with the rest; the live
   * tracker's notes stand in only when Basic Pitch cannot run.
   */
  async finishCalibration(): Promise<void> {
    const plan = this.calibrationPlan;
    const offset = this.calibrationOffset;
    this.calibrationPlan = null;
    if (!plan) return;
    if (offset === null) {
      this.calibrationFailed('The player never started, so nothing was measured.');
      return;
    }
    const contextOf = (songSec: number): number => songSec + offset;
    const within = (range: { fromSec: number; toSec: number }) => (hop: TrackedHop) =>
      hop.timeSec >= contextOf(range.fromSec) && hop.timeSec < contextOf(range.toSec);
    const clicks: MicRange = {
      fromSec: contextOf(plan.clickSec[0] - CLICK_MARGIN_SEC.before),
      toSec: contextOf(plan.clickSec[plan.clickSec.length - 1] + CLICK_MARGIN_SEC.after)
    };
    const detected = await this.detectRange(clicks);
    const played = detected
      ? detected.map(note => ({ midi: note.pitch, timeSec: clicks.fromSec + note.onsetSec }))
      : this.calibrationNotes;

    const result = calibrationOf({
      quiet: this.calibrationHops.filter(within(plan.quiet)),
      chord: this.calibrationHops.filter(within(plan.chord)),
      clickTimes: plan.clickSec.map(contextOf),
      played
    });
    if ('problem' in result) {
      this.calibrationFailed(result.problem);
      return;
    }
    const calibration = result.calibration;
    const stored = storedCalibrationsOf();
    stored[this.state.value.deviceId || 'default'] = calibration;
    localStorage.setItem(CALIBRATION_STORAGE_KEY, JSON.stringify(stored));
    this.post({ type: 'floor', floorDb: calibration.floorDb });
    this.update({
      status: 'listening',
      calibration,
      message:
        `Calibrated: your notes land ${Math.round(calibration.latencySec * 1000)} ms after the player's.` +
        (calibration.bleed ? ' The mic heard the chord track - use headphones, or the chords will be marked as your playing.' : '')
    });
  }

  /** Calibration was stopped part way: nothing is kept. */
  cancelCalibration(): void {
    if (!this.calibrationPlan) return;
    this.calibrationPlan = null;
    this.calibrationFailed('Calibration was stopped before the end.');
  }

  private calibrationFailed(message: string): void {
    this.update({ status: this.state.value.calibration ? 'listening' : 'needsCalibration', message });
  }

  private async openAudio(stream: MediaStream): Promise<void> {
    const context = new AudioContext({ latencyHint: 'interactive' });
    this.context = context;
    const url = captureWorkletUrlOf();
    try {
      await context.audioWorklet.addModule(url);
    } finally {
      URL.revokeObjectURL(url);
    }
    const source = context.createMediaStreamSource(stream);
    const capture = new AudioWorkletNode(context, CAPTURE_PROCESSOR, { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1 });
    // Silent, but connected: a node nothing pulls on is not run.
    const mute = context.createGain();
    mute.gain.value = 0;
    source.connect(capture).connect(mute).connect(context.destination);

    const worker = new Worker(new URL('../../workers/listen.worker', import.meta.url), { type: 'module' });
    this.worker = worker;
    worker.onmessage = ({ data }: MessageEvent<ListenReply>) => this.zone.run(() => this.onReply(data));
    const channel = new MessageChannel();
    capture.port.postMessage({ port: channel.port1 }, [channel.port1]);
    this.post({ type: 'start', port: channel.port2, sampleRate: context.sampleRate, floorDb: -55 }, [channel.port2]);
    if (context.state === 'suspended') await context.resume();
  }

  private post(request: ListenRequest, transfer: Transferable[] = []): void {
    this.worker?.postMessage(request, transfer);
  }

  /**
   * Follows the player. A jump back while playing - the loop coming round, or the player put back to the start, which
   * it reports before it says it has stopped - closes the pass and starts another; a stop closes it. A pause and a
   * resume are one pass.
   */
  private onClock(clock: PlaybackClock): void {
    const songSec = clock.timeMs / 1000;
    const wasPlaying = this.playing;
    this.playing = clock.playing;
    const jumpedBack = clock.playing && songSec < this.lastSongSec - JUMP_BACK_SEC;
    if (jumpedBack || (wasPlaying && !clock.playing)) this.closeBars(this.lastSongSec);
    if (jumpedBack) this.newPass();
    if (jumpedBack && this.calibrationPlan) this.calibrationPlayed = true;
    if (clock.playing) this.lastSongSec = songSec;
    if (clock.playing && !this.calibrationPlan) this.followPass(songSec, !wasPlaying);

    if (!this.context || !clock.playing) return;
    this.songClock.note(clock, { contextTime: this.context.currentTime, performanceTime: performance.now() });
    if (this.calibrationPlan && !this.calibrationPlayed) this.calibrationOffset = this.songClock.offsetSec;
    if (this.state.value.status === 'listening') this.followBars(songSec);
  }

  /**
   * Keeps the pass's record: when it began - again, if it is started afresh before its first response - how far it
   * has played, and whether listening was on as its first response began.
   */
  private followPass(songSec: number, started: boolean): void {
    const record = this.record;
    const first = record.bars[0];
    if (!first) return;
    const firstFrom = first.startSec + first.fromSec;
    if (record.startedAt === null || (started && record.reachedSec < firstFrom)) record.startedAt = Date.now();
    record.reachedSec = Math.max(record.reachedSec, songSec);
    if (record.listened === null && songSec >= firstFrom) record.listened = this.state.value.status === 'listening';
  }

  /** Clears each bar's marks as it begins, and sends it for its verdict once a beat past its end has been recorded. */
  private followBars(songSec: number): void {
    const latency = this.state.value.calibration?.latencySec ?? 0;
    for (const bar of this.bars) {
      const beatSec = bar.barSec / 4;
      const end = bar.startSec + bar.barSec;
      if (songSec >= bar.startSec + bar.fromSec && songSec < end && this.barPass.get(bar.bar) !== this.pass) {
        this.barPass.set(bar.bar, this.pass);
        this.open.add(bar.bar);
        this.record.verdicts[bar.bar] = { state: 'pending' };
        this.update({
          live: { ...this.state.value.live, [bar.bar]: liveMarksOf(bar.expected.length) },
          verdicts: { ...this.state.value.verdicts, [bar.bar]: { state: 'pending' } }
        });
      }
      if (this.open.has(bar.bar) && songSec >= end + beatSec + latency + SLICE_SETTLE_SEC) {
        this.open.delete(bar.bar);
        this.judgeLater(bar, 0);
      }
    }
  }

  /**
   * The pass is over. A bar played to within a beat of its end is still judged - the last bar of an exercise ends
   * with the score, so no report ever passes its slice - once its slice has been recorded. A bar stopped earlier is not.
   */
  private closeBars(lastSongSec: number): void {
    const latency = this.state.value.calibration?.latencySec ?? 0;
    for (const bar of this.bars) {
      if (!this.open.has(bar.bar)) continue;
      this.open.delete(bar.bar);
      const beatSec = bar.barSec / 4;
      const end = bar.startSec + bar.barSec;
      if (lastSongSec < end - beatSec) {
        this.land(bar, this.pass, { state: 'unavailable', reason: 'Stopped before the bar ended.' });
        continue;
      }
      this.judgeLater(bar, Math.max(0, (end + beatSec - lastSongSec + latency + SLICE_SETTLE_SEC) * 1000));
    }
  }

  /** Cuts the bar out of the mic, a beat either side, after `waitMs` - its range fixed now, while the clock holds. */
  private judgeLater(bar: ListenBar, waitMs: number): void {
    const latency = this.state.value.calibration?.latencySec ?? 0;
    const beatSec = bar.barSec / 4;
    const from = this.songClock.contextTimeOf(bar.startSec - beatSec);
    const to = this.songClock.contextTimeOf(bar.startSec + bar.barSec + beatSec);
    const pass = this.pass;
    if (from === null || to === null) {
      this.land(bar, pass, { state: 'unavailable', reason: "The player's clock was lost." });
      return;
    }
    setTimeout(() => void this.judge(bar, pass, { fromSec: from + latency, toSec: to + latency }), waitMs);
  }

  private async judge(bar: ListenBar, pass: number, range: MicRange): Promise<void> {
    const audio = await this.sliceOf(range);
    // Basic Pitch is given its audio, not lent it - the buffer goes to its worker - so the take keeps a copy.
    const kept = audio?.slice() ?? null;
    const detected = audio && !this.detectorBroken ? await this.detectAudio(audio) : null;
    if (!kept || !detected) {
      const reason = this.worker ? (this.detectorBroken ?? 'The detector could not run.') : 'Listening was turned off.';
      this.land(bar, pass, { state: 'unavailable', reason });
      return;
    }
    // The slice began a beat before the bar.
    const leadSec = bar.barSec / 4;
    const record = pass === this.pass ? this.record : this.closing.get(pass);
    if (record) {
      const latencySec = this.state.value.calibration?.latencySec ?? 0;
      record.heard[bar.bar] = { audio: kept, detected, leadSec, latencySec, backend: this.state.value.backend };
    }
    this.land(bar, pass, { state: 'done', verdict: barVerdictOf(bar, playedNotesOf(detected, leadSec)) });
  }

  /**
   * A verdict for the bar as played in `pass`: kept in that pass's record, and shown unless the bar has been played
   * again since.
   */
  private land(bar: ListenBar, pass: number, verdict: AttemptVerdict): void {
    const record = pass === this.pass ? this.record : this.closing.get(pass);
    if (record) {
      record.verdicts[bar.bar] = verdict;
      this.settle(pass);
    }
    if (this.barPass.get(bar.bar) !== pass) return;
    this.update({ verdicts: { ...this.state.value.verdicts, [bar.bar]: verdict } });
  }

  /** What Basic Pitch hears in a stretch of the mic, onsets from its start; null when it cannot run. */
  private async detectRange(range: MicRange): Promise<DetectedNote[] | null> {
    const audio = await this.sliceOf(range);
    return audio && !this.detectorBroken ? this.detectAudio(audio) : null;
  }

  /** What Basic Pitch hears in a slice of the mic, onsets from its start; null when it cannot run. */
  private async detectAudio(audio: Float32Array): Promise<DetectedNote[] | null> {
    const run = this.detections.then(async () => {
      const started = performance.now();
      const result = await this.detector.detect(audio, DETECTION_SAMPLE_RATE, () => undefined);
      this.update({ detectMs: performance.now() - started, backend: this.detector.lastEnvironment?.backend ?? null });
      return result.notes;
    });
    this.detections = run.catch(() => undefined);
    try {
      return await run;
    } catch (error) {
      this.detectorBroken = errorMessageOf(error);
      return null;
    }
  }

  private sliceOf(range: MicRange): Promise<Float32Array | null> {
    if (!this.worker) return Promise.resolve(null);
    const id = this.nextSliceId++;
    return new Promise(resolve => {
      this.slices.set(id, resolve);
      this.post({ type: 'slice', id, fromSec: range.fromSec, toSec: range.toSec });
    });
  }

  /** Ends the pass being played - it waits on its verdicts, if it reached its first response - and begins the next. */
  private newPass(): void {
    const first = this.record.bars[0];
    if (this.record.startedAt !== null && first && this.record.reachedSec >= first.startSec + first.fromSec) {
      this.closing.set(this.pass, this.record);
      this.settle(this.pass);
    }
    this.pass++;
    this.record = passRecordOf(this.bars);
    this.songClock.reset();
    this.open = new Set();
  }

  /** Reports a pass that is over, once none of its verdicts is pending. */
  private settle(pass: number): void {
    const record = this.closing.get(pass);
    if (!record || Object.values(record.verdicts).some(verdict => verdict.state === 'pending')) return;
    this.closing.delete(pass);
    this.passesSubject.next({
      bars: record.bars,
      startedAt: record.startedAt ?? Date.now(),
      reachedSec: record.reachedSec,
      listened: record.listened ?? false,
      verdicts: { ...record.verdicts },
      heard: { ...record.heard }
    });
  }

  private onReply(reply: ListenReply): void {
    if (reply.type === 'slice') {
      this.slices.get(reply.id)?.(reply.audio);
      this.slices.delete(reply.id);
      return;
    }
    if (this.calibrationPlan) {
      this.calibrationHops.push(...reply.hops);
      this.calibrationNotes.push(...reply.notes);
    } else {
      reply.notes.forEach(note => this.markLive(note));
    }
  }

  /** A tracked note lights the next expected note of the bar whose stretch of time it falls in. */
  private markLive(note: TrackedNote): void {
    const offset = this.songClock.offsetSec;
    const latency = this.state.value.calibration?.latencySec;
    if (offset === null || latency === undefined || this.state.value.status !== 'listening') return;
    const songSec = note.timeSec - offset - latency;
    const bar = this.bars.find(
      candidate => songSec >= candidate.startSec + candidate.fromSec && songSec < candidate.startSec + candidate.toSec
    );
    if (!bar || this.barPass.get(bar.bar) !== this.pass) return;
    const current = this.state.value.live[bar.bar] ?? liveMarksOf(bar.expected.length);
    const next = liveMarksAfter(current, bar.expected, note);
    if (next !== current) this.update({ live: { ...this.state.value.live, [bar.bar]: next } });
  }

  private update(change: Partial<ListenState>): void {
    this.state.next({ ...this.state.value, ...change });
  }
}

function passRecordOf(bars: ListenBar[]): PassRecord {
  return { bars, startedAt: null, reachedSec: 0, listened: null, verdicts: {}, heard: {} };
}

function storedCalibrationsOf(): Record<string, Calibration> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(CALIBRATION_STORAGE_KEY) ?? '{}');
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, Calibration>) : {};
  } catch {
    return {};
  }
}

function errorMessageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
