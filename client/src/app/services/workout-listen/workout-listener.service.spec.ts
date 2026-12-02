import { TestBed } from '@angular/core/testing';
import { Subject, firstValueFrom } from 'rxjs';
import { DetectedNote } from '../../models/transcription.model';
import { PlaybackClock } from '../workout-stage';
import { Calibration } from './calibration';
import { ListenBar } from './listen-bars';
import { CALIBRATION_STORAGE_KEY, ListenedPass, WorkoutListenerService } from './workout-listener.service';

/**
 * The listener's own decisions: what it says when the mic is refused, whether it asks for calibration, and when a bar
 * is pending or cannot be judged. The mic is a silent stand-in stream and the audio context is never resumed, so no
 * verdict is ever reached here - Basic Pitch's side is proven by its own specs and in the browser (the plan's last
 * task).
 */
describe('WorkoutListenerService', () => {
  let listener: WorkoutListenerService;
  let standIn: AudioContext;

  // 100 BPM: bar 2 of the view, a response of four quarters.
  const bar: ListenBar = {
    bar: 2,
    attempt: 1,
    startSec: 4.8,
    barSec: 2.4,
    expected: [63, 61, 63, 64].map((midi, index) => ({ midi, onsetSec: index * 0.6, windowSec: 0.21 })),
    fromSec: -0.3,
    toSec: 2.7
  };
  const at = (timeMs: number, playing = true): PlaybackClock => ({ timeMs, playing, stampMs: performance.now() });
  const calibration: Calibration = { latencySec: 0.1, floorDb: -60, bleed: false };

  beforeEach(() => {
    localStorage.removeItem(CALIBRATION_STORAGE_KEY);
    TestBed.configureTestingModule({ providers: [WorkoutListenerService] });
    listener = TestBed.inject(WorkoutListenerService);
    standIn = new AudioContext();
    // A context nobody has clicked for stays suspended, and resume() would wait for a click that never comes.
    spyOn(AudioContext.prototype, 'resume').and.resolveTo();
  });

  afterEach(() => {
    listener.ngOnDestroy();
    void standIn.close();
    localStorage.removeItem(CALIBRATION_STORAGE_KEY);
  });

  /** The stand-in mic. Returns its device id: calibrations are kept by it. */
  const micGives = (): string => {
    const stream = standIn.createMediaStreamDestination().stream;
    spyOn(navigator.mediaDevices, 'getUserMedia').and.resolveTo(stream);
    return stream.getAudioTracks()[0]?.getSettings().deviceId || 'default';
  };
  const keep = (deviceId: string): void => localStorage.setItem(CALIBRATION_STORAGE_KEY, JSON.stringify({ [deviceId]: calibration }));

  it('says listening is off, and the workout plays on, when the mic is refused', async () => {
    spyOn(navigator.mediaDevices, 'getUserMedia').and.rejectWith(new DOMException('no', 'NotAllowedError'));
    await listener.start();
    expect(listener.snapshot.status).toBe('denied');
    expect(listener.snapshot.message).toContain('not allowed');
  });

  it('says why when there is no mic to open', async () => {
    spyOn(navigator.mediaDevices, 'getUserMedia').and.rejectWith(new DOMException('none', 'NotFoundError'));
    await listener.start();
    expect(listener.snapshot.status).toBe('failed');
    expect(listener.snapshot.message).toContain('No microphone could be opened');
  });

  it('asks for calibration on a mic it has none for, and asks for the mic with the processing off', async () => {
    micGives();
    await listener.start();
    expect(listener.snapshot.status).toBe('needsCalibration');
    const constraints = (navigator.mediaDevices.getUserMedia as jasmine.Spy).calls.mostRecent().args[0] as MediaStreamConstraints;
    expect(constraints.audio).toEqual(jasmine.objectContaining({ echoCancellation: false, noiseSuppression: false, autoGainControl: false }));
  });

  it("listens at once on a mic it kept a calibration for, and lets go of it on stop", async () => {
    keep(micGives());
    await listener.start();
    expect(listener.snapshot.status).toBe('listening');
    expect(listener.snapshot.calibration).toEqual(calibration);
    listener.stop();
    expect(listener.snapshot.status).toBe('off');
  });

  describe('following the player', () => {
    let clock$: Subject<PlaybackClock>;

    beforeEach(async () => {
      keep(micGives());
      await listener.start();
      clock$ = new Subject<PlaybackClock>();
      listener.follow(clock$);
      listener.listenTo([bar]);
    });

    it('marks a response pending, with its live marks cleared, as it begins', () => {
      clock$.next(at(4000));
      expect(listener.snapshot.verdicts[2]).toBeUndefined();
      clock$.next(at(4600));
      expect(listener.snapshot.verdicts[2]).toEqual({ state: 'pending' });
      expect(listener.snapshot.live[2].marks).toEqual([null, null, null, null]);
    });

    it('calls a bar stopped part way through unavailable, not wrong', () => {
      clock$.next(at(4600));
      clock$.next(at(5500));
      clock$.next(at(5500, false));
      expect(listener.snapshot.verdicts[2]).toEqual({ state: 'unavailable', reason: 'Stopped before the bar ended.' });
    });

    it('takes a pause and resume as one pass, and the loop coming round as another', () => {
      clock$.next(at(4600));
      clock$.next(at(5000, false));
      // Paused before the bar's last beat: no verdict for it.
      expect(listener.snapshot.verdicts[2].state).toBe('unavailable');
      clock$.next(at(5000));
      expect(listener.snapshot.verdicts[2].state).toBe('unavailable');
      // The loop comes round and the bar begins again: a new attempt.
      clock$.next(at(500));
      clock$.next(at(4600));
      expect(listener.snapshot.verdicts[2]).toEqual({ state: 'pending' });
    });

    it('clears the marks when the bars change', () => {
      clock$.next(at(4600));
      listener.listenTo([bar]);
      expect(listener.snapshot.verdicts).toEqual({});
      expect(listener.snapshot.live).toEqual({});
    });

    describe('reporting each pass (W5)', () => {
      let bars: ListenBar[];
      let passes: ListenedPass[];

      beforeEach(() => {
        bars = [bar];
        listener.listenTo(bars);
        passes = [];
        listener.passes$.subscribe(pass => passes.push(pass));
      });

      /** Stop: the player puts itself back at the start, then says it has stopped. */
      const stop = (): void => {
        clock$.next(at(0));
        clock$.next(at(0, false));
      };

      it('reports a pass once it is over, with the bars it was given, how far it played and what was heard', () => {
        clock$.next(at(0));
        clock$.next(at(4600));
        clock$.next(at(5500));
        expect(passes).toEqual([]);
        stop();
        expect(passes.length).toBe(1);
        expect(passes[0].bars).toBe(bars);
        expect(passes[0].reachedSec).toBeCloseTo(5.5, 6);
        expect(passes[0].listened).toBeTrue();
        expect(passes[0].verdicts).toEqual({ 2: { state: 'unavailable', reason: 'Stopped before the bar ended.' } });
        expect(passes[0].heard).toEqual({});
      });

      it('does not report a pass that never reached its first response', () => {
        clock$.next(at(0));
        clock$.next(at(3000));
        stop();
        expect(passes).toEqual([]);
      });

      it('takes a pause and a resume as one pass', () => {
        clock$.next(at(0));
        clock$.next(at(4600));
        clock$.next(at(5000, false));
        clock$.next(at(5000));
        clock$.next(at(6000));
        expect(passes).toEqual([]);
        stop();
        expect(passes.length).toBe(1);
      });

      it('reports a pass played with listening off as not listened, with nothing heard', () => {
        listener.stop();
        clock$.next(at(0));
        clock$.next(at(4600));
        clock$.next(at(7000));
        stop();
        expect(passes.length).toBe(1);
        expect(passes[0].listened).toBeFalse();
        expect(passes[0].verdicts).toEqual({});
      });

      it('ends the pass of the bars before when the bars change', () => {
        clock$.next(at(0));
        clock$.next(at(4600));
        clock$.next(at(5000));
        listener.listenTo([{ ...bar }]);
        expect(passes.length).toBe(1);
        expect(passes[0].bars).toBe(bars);
      });

      it('waits for a verdict still to come, and leaves it unavailable when the page is left first', () => {
        clock$.next(at(0));
        clock$.next(at(4600));
        // Within a beat of the bar's end: it is judged, once its slice has been recorded.
        clock$.next(at(7000));
        stop();
        expect(passes).toEqual([]);
        listener.flushPasses();
        expect(passes.length).toBe(1);
        expect(passes[0].verdicts[2]).toEqual({ state: 'unavailable', reason: 'The page was left before its verdict came back.' });
      });

      it('keeps what was heard in each bar judged - the audio, what Basic Pitch reported, the lead and the latency (W6)', async () => {
        const audio = new Float32Array([0.1, -0.2, 0.3]);
        // Basic Pitch heard the call's four notes, the slice beginning a beat (0.6 s) before the bar.
        const detected: DetectedNote[] = [63, 61, 63, 64].map((pitch, index) => ({
          id: `n${index}`,
          pitch,
          onsetSec: 0.6 + index * 0.6,
          offsetSec: 0.9 + index * 0.6,
          confidence: 0.8,
          bendCents: []
        }));
        const seams = listener as unknown as {
          sliceOf(): Promise<Float32Array>;
          detectAudio(given: Float32Array): Promise<DetectedNote[]>;
        };
        spyOn(seams, 'sliceOf').and.callFake(() => Promise.resolve(audio.slice()));
        // As `WorkerDetector` does: the audio is given away to its worker, its buffer transferred and left empty.
        spyOn(seams, 'detectAudio').and.callFake(given => {
          structuredClone(given, { transfer: [given.buffer] });
          return Promise.resolve(detected);
        });
        jasmine.clock().install();
        try {
          const reported = firstValueFrom(listener.passes$);
          clock$.next(at(0));
          clock$.next(at(4600));
          clock$.next(at(7000));
          stop();
          jasmine.clock().tick(2000);
          const pass = await reported;
          expect(pass.verdicts[2]).toEqual(jasmine.objectContaining({ state: 'done' }));
          expect(pass.heard[2]).toEqual({ audio: jasmine.any(Float32Array) as never, detected, leadSec: 0.6, latencySec: 0.1, backend: null });
          expect(Array.from(pass.heard[2].audio)).toEqual(Array.from(audio));
        } finally {
          jasmine.clock().uninstall();
        }
      });

      it('leaves a response being played unavailable when listening is turned off', () => {
        clock$.next(at(0));
        clock$.next(at(4600));
        listener.stop();
        clock$.next(at(7500));
        stop();
        expect(passes.length).toBe(1);
        expect(passes[0].verdicts[2]).toEqual({ state: 'unavailable', reason: 'Listening was turned off.' });
      });
    });
  });
});
