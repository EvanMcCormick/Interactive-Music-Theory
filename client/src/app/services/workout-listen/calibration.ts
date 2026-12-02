import { medianOf } from './listen-clock';
import { TrackedHop, TrackedNote } from './pitch-tracker';

/**
 * Calibration, once per device (W4, design Part 3). Three short takes, all through the workout's own player so its
 * buffering is measured with everything else:
 * 1. **Quiet** - nothing plays, you play nothing: the room's level sets the noise floor.
 * 2. **Chord** - a chord plays, you play nothing: if the mic hears it, the chord track would be heard through
 *    YOUR TURN, so headphones are suggested.
 * 3. **Clicks** - eight clicks play, you play one note with each: the median of how late your notes land is the round
 *    trip, alphaTab's buffer to your ear to your hand to the mic.
 * Pure: the takes in, the calibration out.
 */

export interface Calibration {
  /** How much later than alphaTab's song time a note played along with it is heard. */
  latencySec: number;
  /** Hops quieter than this are silence. */
  floorDb: number;
  /** The mic heard the chord: use headphones. */
  bleed: boolean;
}

export interface CalibrationTakes {
  quiet: readonly TrackedHop[];
  chord: readonly TrackedHop[];
  /** When each click was played, mapped into the mic's time. */
  clickTimes: readonly number[];
  /** What was heard during the clicks, in the mic's time. */
  played: readonly TrackedNote[];
}

export type CalibrationResult = { calibration: Calibration } | { problem: string };

/** Clicks that have to be answered: six of eight. */
export const CLICKS_NEEDED = 6;
/** A note is taken as answering a click from 150 ms before it to 450 ms after. */
const ANSWER_WINDOW = { before: 0.15, after: 0.45 } as const;
/** Answers wider apart than this, around their median, were not played with the clicks. */
const MAX_SPREAD_SEC = 0.06;
/** The floor sits this far over the quiet room's loud end, so the room is never heard as a note. */
const FLOOR_MARGIN_DB = 6;
/** The floor is never set lower than this: a perfectly quiet input would otherwise hear its own dither. */
const LOWEST_FLOOR_DB = -70;
/** The chord bleeds when a pitch is heard over the floor in this share of its hops. */
const BLEED_SHARE = 0.25;

export function calibrationOf(takes: CalibrationTakes): CalibrationResult {
  const quietLevels = takes.quiet.map(hop => hop.levelDb).filter(Number.isFinite);
  const floorDb = Math.max(LOWEST_FLOOR_DB, (quietLevels.length ? percentileOf(quietLevels, 0.9) : LOWEST_FLOOR_DB) + FLOOR_MARGIN_DB);

  const heard = takes.chord.filter(hop => hop.midi !== null && hop.levelDb > floorDb).length;
  const bleed = takes.chord.length > 0 && heard / takes.chord.length >= BLEED_SHARE;

  const answers: number[] = [];
  for (const click of takes.clickTimes) {
    const answer = takes.played
      .map(note => note.timeSec - click)
      .filter(delay => delay >= -ANSWER_WINDOW.before && delay <= ANSWER_WINDOW.after)
      .sort((a, b) => Math.abs(a) - Math.abs(b))[0];
    if (answer !== undefined) answers.push(answer);
  }
  if (answers.length < CLICKS_NEEDED) {
    return { problem: `Heard ${answers.length} of ${takes.clickTimes.length} clicks answered - play one note on each click.` };
  }
  const latencySec = medianOf(answers);
  const spread = medianOf(answers.map(answer => Math.abs(answer - latencySec)));
  if (spread > MAX_SPREAD_SEC) {
    return { problem: 'Your notes and the clicks did not line up - play one note on each click, as it sounds.' };
  }
  return { calibration: { latencySec, floorDb, bleed } };
}

/** The value `share` of the way up `values`. */
export function percentileOf(values: readonly number[], share: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))];
}
