import { ExpectedNote } from './listen-bars';
import { samePitchClass } from './verdict';

/**
 * The live marks (W4, design Part 3): during YOUR TURN the call's notes light again one by one as you play - green for
 * the expected next note, red for a wrong pitch. For feel only; the verdict replaces them. Pure.
 */

export type LiveMark = 'hit' | 'wrong' | null;

export interface LiveMarks {
  marks: LiveMark[];
  /** The expected note the next one played is taken as. */
  next: number;
}

export function liveMarksOf(count: number): LiveMarks {
  return { marks: new Array<LiveMark>(count).fill(null), next: 0 };
}

/** Expected notes looked ahead to: a tracker that missed a note in a fast run catches up on the next. */
const LOOK_AHEAD = 2;

/**
 * The marks after a tracked note heard in the bar. Forgiving, because the tracker is quick and rough - in a sextuplet
 * run its 93 ms frame still holds the note before:
 * - the note just lit, heard again, is that note ringing on, and changes nothing;
 * - a note matching one of the next `LOOK_AHEAD + 1` expected lights that one, and leaves any it skipped unlit;
 * - a note from elsewhere in the call is the frame catching a neighbour, and changes nothing;
 * - only a note the call does not hold at all - a ♮4 for the ♯4 - is wrong, on the next.
 * After the last expected note is marked, nothing changes.
 */
export function liveMarksAfter(marks: LiveMarks, expected: readonly ExpectedNote[], note: { midi: number }): LiveMarks {
  if (marks.next >= expected.length) return marks;
  const previous = marks.next - 1;
  if (previous >= 0 && marks.marks[previous] === 'hit' && samePitchClass(expected[previous].midi, note.midi)) return marks;
  const next = [...marks.marks];
  for (let ahead = 0; ahead <= LOOK_AHEAD && marks.next + ahead < expected.length; ahead++) {
    if (samePitchClass(expected[marks.next + ahead].midi, note.midi)) {
      next[marks.next + ahead] = 'hit';
      return { marks: next, next: marks.next + ahead + 1 };
    }
  }
  if (expected.some(candidate => samePitchClass(candidate.midi, note.midi))) return marks;
  next[marks.next] = 'wrong';
  return { marks: next, next: marks.next + 1 };
}
