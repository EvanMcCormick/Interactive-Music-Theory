import { BarRhythm, NoteValue, RhythmLevel } from '../models/mode-workout.model';

/**
 * How busy each exercise's call bars are (design, Part 1): the tempo stays where it is set and the rhythm climbs,
 * from quarter notes to sextuplets in the finale. Every level fills one bar of 4/4 exactly, which
 * `workout-rhythm.spec.ts` checks by adding the written values up.
 */

/** The rhythm level of exercises 1-10, in order. */
export const EXERCISE_RHYTHMS: readonly RhythmLevel[] = [
  'quarter',
  'eighth',
  'eighth',
  'eighth',
  'triplet',
  'triplet',
  'sixteenth',
  'sixteenth',
  'sixteenth',
  'sextuplet'
];

const BAR_RHYTHMS: Readonly<Record<RhythmLevel, BarRhythm>> = {
  quarter: { notesPerBar: 4, duration: 4, tuplet: null },
  eighth: { notesPerBar: 8, duration: 8, tuplet: null },
  // Three eighths in the time of two.
  triplet: { notesPerBar: 12, duration: 8, tuplet: { numerator: 3, denominator: 2 } },
  sixteenth: { notesPerBar: 16, duration: 16, tuplet: null },
  // Six sixteenths in the time of four.
  sextuplet: { notesPerBar: 24, duration: 16, tuplet: { numerator: 6, denominator: 4 } }
};

/** A rhythm level as a bar of 4/4 writes it. */
export function barRhythmOf(level: RhythmLevel): BarRhythm {
  return BAR_RHYTHMS[level];
}

/** A bar of a rhythm level, note by note: what a generated call bar writes. */
export function barValuesOf(level: RhythmLevel): NoteValue[] {
  const { notesPerBar, duration, tuplet } = BAR_RHYTHMS[level];
  return Array.from({ length: notesPerBar }, () => ({ duration, tuplet: tuplet ? { ...tuplet } : null }));
}
