import { SpelledNote, pitchClassOf, reduceToOctave } from './note-spelling';

/**
 * A mode's characteristic note, and the labels the workout writes under its tab (design, Parts 1 and 2). Pure.
 *
 * Every label is spelled by **degree**, not by sound: Super Locrian's characteristic note is a ♭4 although it sounds a
 * major third above the tonic, and Ultra Locrian's is a 𝄫7 although it sounds a major sixth. A degree is a letter, and
 * the letter is what the label counts.
 */

/** The semitones of each degree of the major scale: what a degree is natural against. */
const MAJOR_DEGREES: readonly number[] = [0, 2, 4, 5, 7, 9, 11];

const LETTERS = 'CDEFGAB';

/** Accidental signs by alteration, -2 to +2. */
const SIGNS: ReadonlyMap<number, string> = new Map([
  [-2, '𝄫'],
  [-1, '♭'],
  [0, ''],
  [1, '♯'],
  [2, '𝄪']
]);

/**
 * The intervals `mode` has and `compareWith` lacks: the mode's characteristic notes, ascending. One, for every mode the
 * workout ships, which `mode-workout.data.spec.ts` holds it to.
 */
export function characteristicIntervalsOf(mode: readonly number[], compareWith: readonly number[]): number[] {
  return mode.filter(interval => !compareWith.includes(interval));
}

/**
 * A mode interval as a scale degree against the major scale: `'♯4'` for Lydian's 6, `'♭2'` for Phrygian's 1, and
 * `'♮6'` for Dorian's 9. The natural sign is written, because the label names what makes the degree *different*.
 * Throws when `interval` is not in `mode`: that is a caller asking about a note the mode does not have.
 */
export function degreeLabelOf(mode: readonly number[], interval: number): string {
  const index = mode.indexOf(interval);
  if (index < 0) throw new Error(`Interval ${interval} is not in the mode [${mode.join(', ')}]`);
  const alteration = interval - MAJOR_DEGREES[index];
  return `${alteration === 0 ? '♮' : SIGNS.get(alteration) ?? '?'}${index + 1}`;
}

/**
 * The interval from a chord's root to a note, both spelled: `'R'`, `'3'`, `'♭7'`, `'♯4'`. The number comes from the
 * letters and the sign from the semitones, measured against the major scale on the root - so D♯ over A is a ♯4 and E♭
 * over A would be a ♭5. Unlike `degreeLabelOf`, a natural carries no sign: under the tab, a plain `3` reads faster.
 */
export function intervalLabelOf(root: SpelledNote, note: SpelledNote): string {
  const steps = reduceTo(note.letter - root.letter, 7);
  const semitones = reduceToOctave(pitchClassOf(note) - pitchClassOf(root));
  let alteration = semitones - MAJOR_DEGREES[steps];
  if (alteration > 6) alteration -= 12;
  if (alteration < -6) alteration += 12;
  if (steps === 0 && alteration === 0) return 'R';
  return `${SIGNS.get(alteration) ?? '?'}${steps + 1}`;
}

/** A spelled note as the page shows it: `'D♯'`, `'B♭'`, `'G𝄫'`. */
export function noteLabelOf(note: SpelledNote): string {
  return `${LETTERS[note.letter]}${SIGNS.get(note.accidental) ?? '?'}`;
}

function reduceTo(value: number, size: number): number {
  return ((value % size) + size) % size;
}
