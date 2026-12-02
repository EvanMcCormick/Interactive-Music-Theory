import { YIN_DEFAULTS, YinOptions, midiOf, yinPitchOf } from './yin';

/**
 * The live tracker (W4, design Part 3): notes as they are played, for the marks that light while you play. It never
 * decides a score - that is the per-bar verdict's - so it can be quick and approximate.
 *
 * Fed the stream at 22050 Hz in chunks of any size. Every hop it measures the level of the newest hop and, when there
 * is something to hear, the pitch of the newest frame. A note is reported once its pitch has held for `stableHops`
 * hops, stamped with when it began:
 * - **an onset** - the level jumping `onsetRiseDb` over its lowest in the last few hops - starts a note: a pick, even
 *   of the same pitch again;
 * - **a change of pitch** with no onset starts one too: a hammer-on, a pull-off, a slide.
 */

export interface TrackedNote {
  midi: number;
  /** When it began, in stream seconds. */
  timeSec: number;
}

/** One hop, as heard: for the calibration's noise floor and bleed check. */
export interface TrackedHop {
  timeSec: number;
  levelDb: number;
  /** The pitch heard, or null - too quiet, or no clear pitch. */
  midi: number | null;
}

export interface TrackerOptions {
  /** Samples YIN looks at: two periods of the lowest note (`yin.ts`). */
  frame: number;
  /** Samples between looks: 256 at 22050 Hz is 11.6 ms. */
  hop: number;
  /** Below this, a hop is silence. The calibration measures the room and raises it. */
  floorDb: number;
  /** A level this far over its recent low is an onset. */
  onsetRiseDb: number;
  /** Hops the recent low is taken over. */
  onsetLookback: number;
  /**
   * Hops after an onset before its pitch is trusted: the frame still holds mostly what rang before. 3 hops put the
   * new note in the newest half of a 2048-sample frame.
   */
  settleHops: number;
  /** Hops a pitch has to hold to be reported. */
  stableHops: number;
  /** Hops a begun note waits for a steady pitch before it is given up: a muted scrape, a knock. */
  giveUpHops: number;
  yin: YinOptions;
}

export const TRACKER_DEFAULTS: TrackerOptions = {
  frame: 2048,
  hop: 256,
  floorDb: -55,
  onsetRiseDb: 6,
  onsetLookback: 4,
  settleHops: 3,
  stableHops: 2,
  giveUpHops: 24,
  yin: YIN_DEFAULTS
};

/** Pitch is looked for only this far over the floor: a string's tail is too quiet to name reliably. */
const PITCH_MARGIN_DB = 6;

export class PitchTracker {
  private readonly options: TrackerOptions;
  /** The newest `frame` samples. */
  private readonly window: Float32Array;
  /** Samples taken since the last hop. */
  private sinceHop = 0;
  /** Samples taken in all. */
  private taken = 0;
  private readonly recentLevels: number[] = [];
  /** A note begun and not yet reported: when, and its pitch so far. */
  private pending: { timeSec: number; midi: number | null; held: number; settle: number; age: number } | null = null;
  /** The pitch last reported, so a held note is not reported twice. */
  private sounding: number | null = null;

  constructor(
    readonly sampleRate: number,
    /** Stream seconds of the first sample. */
    private readonly startSec = 0,
    options: Partial<TrackerOptions> = {}
  ) {
    this.options = { ...TRACKER_DEFAULTS, ...options };
    this.window = new Float32Array(this.options.frame);
  }

  /** Changes the floor - after calibration measures the room. */
  set floorDb(value: number) {
    this.options.floorDb = value;
  }

  push(samples: Float32Array): { notes: TrackedNote[]; hops: TrackedHop[] } {
    const notes: TrackedNote[] = [];
    const hops: TrackedHop[] = [];
    const { frame, hop } = this.options;
    let offset = 0;
    while (offset < samples.length) {
      const take = Math.min(hop - this.sinceHop, samples.length - offset);
      // Slide the window along and append.
      this.window.copyWithin(0, take);
      this.window.set(samples.subarray(offset, offset + take), frame - take);
      offset += take;
      this.sinceHop += take;
      this.taken += take;
      if (this.sinceHop === hop) {
        this.sinceHop = 0;
        const heard = this.hopHeard();
        hops.push(heard.hop);
        if (heard.note) notes.push(heard.note);
      }
    }
    return { notes, hops };
  }

  private hopHeard(): { hop: TrackedHop; note: TrackedNote | null } {
    const { frame, hop, floorDb, onsetRiseDb, onsetLookback, settleHops, stableHops, giveUpHops } = this.options;
    // The hop's start: an onset is placed where the hop that heard it began.
    const timeSec = this.startSec + (this.taken - hop) / this.sampleRate;
    const levelDb = levelDbOf(this.window.subarray(frame - hop));

    const recentLow = this.recentLevels.length ? Math.min(...this.recentLevels) : -Infinity;
    const onset = levelDb > floorDb && this.recentLevels.length === onsetLookback && levelDb - recentLow >= onsetRiseDb;
    this.recentLevels.push(levelDb);
    if (this.recentLevels.length > onsetLookback) this.recentLevels.shift();

    let midi: number | null = null;
    if (levelDb > floorDb + PITCH_MARGIN_DB && this.taken >= frame) {
      const pitch = yinPitchOf(this.window, this.sampleRate, this.options.yin);
      midi = pitch ? midiOf(pitch.frequency) : null;
    }
    if (levelDb <= floorDb) this.sounding = null;

    if (onset) {
      this.pending = { timeSec, midi: null, held: 0, settle: settleHops, age: 0 };
    } else if (this.pending) {
      this.pending.age++;
      if (this.pending.settle > 0) this.pending.settle--;
      else if (midi !== null && midi === this.pending.midi) this.pending.held++;
      else if (midi !== null) this.pending = { ...this.pending, midi, held: 1 };
      if (this.pending.age > giveUpHops) this.pending = null;
    } else if (midi !== null && midi !== this.sounding) {
      // A new pitch with no onset: a slur.
      this.pending = { timeSec, midi, held: 1, settle: 0, age: 0 };
    }

    let note: TrackedNote | null = null;
    if (this.pending && this.pending.midi !== null && this.pending.held >= stableHops) {
      note = { midi: this.pending.midi, timeSec: this.pending.timeSec };
      this.sounding = this.pending.midi;
      this.pending = null;
    }
    return { hop: { timeSec, levelDb, midi }, note };
  }
}

/** A buffer's RMS level in dBFS; -Infinity for silence. */
export function levelDbOf(samples: Float32Array): number {
  let sum = 0;
  for (const sample of samples) sum += sample * sample;
  return 10 * Math.log10(sum / Math.max(1, samples.length));
}
