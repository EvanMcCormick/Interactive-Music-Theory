import { Stage } from '../workout-stage';

/**
 * What the listener listens for (W4): every YOUR TURN bar of the view, with the call's notes as it should be played
 * back - where each falls in seconds, and how far off it may land and still be right. Pure.
 */

export interface ExpectedNote {
  midi: number;
  /** From the bar's start. */
  onsetSec: number;
  /** How far either side of `onsetSec` a played note is on time: 35% of the gap to the next note (design, Part 3). */
  windowSec: number;
}

export interface ListenBar {
  /** The view bar. */
  bar: number;
  /** Which response to its call: 1-3. */
  attempt: number;
  /** The bar's start in song time. */
  startSec: number;
  barSec: number;
  expected: ExpectedNote[];
  /**
   * The stretch of time the bar's notes are heard in, from its start: every played note belongs to one bar. Between
   * two responses the line falls halfway from one's last note to the next's first; next to a call, which you do not
   * play, half a beat out.
   */
  fromSec: number;
  toSec: number;
}

/** The share of the gap to the next note a played note may be off and still be right. */
export const ON_TIME_SHARE = 0.35;

/**
 * How far either side of its onset a note is on time: `ON_TIME_SHARE` of the gap to the next note's, or to the bar's
 * end. The page's bars and the real-take specs (W6) both take it from here, so tuning it moves both.
 */
export function onTimeWindowSecOf(onsetSec: number, nextOnsetSec: number): number {
  return ON_TIME_SHARE * (nextOnsetSec - onsetSec);
}

const BEATS_PER_BAR = 4;
const SECONDS_PER_MINUTE = 60;

/** Every response bar of `stage`, at `tempo`. Hear it has none. */
export function listenBarsOf(stage: Stage, tempo: number): ListenBar[] {
  const barSec = (BEATS_PER_BAR * SECONDS_PER_MINUTE) / tempo;
  const halfBeat = barSec / BEATS_PER_BAR / 2;
  const responses = new Map<number, { attempt: number; expected: ExpectedNote[] }>();
  stage.turns.forEach((turn, bar) => {
    const shown = stage.bars[bar];
    if (turn?.tone !== 'response' || turn.attempt === null || !shown || shown.notes.length === 0) return;
    const notes = shown.notes;
    responses.set(bar, {
      attempt: turn.attempt,
      expected: notes.map((note, index) => {
        const nextAt = notes[index + 1]?.at ?? 1;
        return { midi: note.midi, onsetSec: note.at * barSec, windowSec: onTimeWindowSecOf(note.at * barSec, nextAt * barSec) };
      })
    });
  });

  return [...responses].map(([bar, { attempt, expected }]) => {
    const first = expected[0].onsetSec;
    const last = expected[expected.length - 1].onsetSec;
    const before = responses.get(bar - 1)?.expected;
    const after = responses.get(bar + 1)?.expected;
    return {
      bar,
      attempt,
      startSec: bar * barSec,
      barSec,
      expected,
      fromSec: before ? (before[before.length - 1].onsetSec - barSec + first) / 2 : first - halfBeat,
      toSec: after ? (last + barSec + after[0].onsetSec) / 2 : barSec + halfBeat
    };
  });
}
