import { NoteValue, RhythmLevel } from '../models/mode-workout.model';
import { barRhythmOf } from './workout-rhythm';

/**
 * A written finale's bars, read (design, Part 1; the notation is `WorkoutFinale`'s). The finales are typed by hand in
 * `mode-workout.data.ts`, so this is strict: a bar that does not fill 4/4 exactly, or a group that does not fill whole
 * beats, is refused with the bar quoted rather than written short.
 */

/** One bar of a finale: a scale step per note (0 is the tonic, 7 its octave, -1 the seventh below) and its value. */
export interface FinaleBar {
  steps: number[];
  values: NoteValue[];
}

/** A finale value: what it writes, and how many of its notes fill how many beats. */
interface FinaleValue {
  value: NoteValue;
  notes: number;
  beats: number;
}

const BEATS_PER_BAR = 4;

/** The values a group can name, each a beat at a rhythm level - and `h`, the half note a held landing takes. */
const LEVELS: Readonly<Record<string, RhythmLevel>> = { '6': 'sextuplet', '4': 'sixteenth', '3': 'triplet', '2': 'eighth', '1': 'quarter' };
const HALF: FinaleValue = { value: { duration: 2, tuplet: null }, notes: 1, beats: 2 };

/** A finale bar read into steps and values. Throws, quoting the bar, when it is malformed or does not fill 4/4. */
export function finaleBarOf(text: string): FinaleBar {
  const steps: number[] = [];
  const values: NoteValue[] = [];
  let beats = 0;

  for (const group of text.split('|')) {
    const match = /^\s*(\S+)\s*:(.*)$/.exec(group);
    if (!match) throw new Error(`Finale bar '${text}': '${group.trim()}' is not '<value>: <degrees>'`);
    const finaleValue = finaleValueOf(match[1]);
    if (!finaleValue) throw new Error(`Finale bar '${text}': '${match[1]}' is not a note value`);

    const degrees = match[2].trim().split(/\s+/).filter(degree => degree !== '');
    if (degrees.length === 0 || degrees.length % finaleValue.notes !== 0) {
      throw new Error(`Finale bar '${text}': '${group.trim()}' does not fill whole beats`);
    }
    for (const degree of degrees) {
      if (!/^-?\d+$/.test(degree)) throw new Error(`Finale bar '${text}': '${degree}' is not a degree`);
      steps.push(Number(degree) - 1);
      values.push({ ...finaleValue.value, tuplet: finaleValue.value.tuplet ? { ...finaleValue.value.tuplet } : null });
    }
    beats += (degrees.length / finaleValue.notes) * finaleValue.beats;
  }

  if (beats !== BEATS_PER_BAR) throw new Error(`Finale bar '${text}': fills ${beats} beats, not ${BEATS_PER_BAR}`);
  return { steps, values };
}

function finaleValueOf(symbol: string): FinaleValue | null {
  if (symbol === 'h') return HALF;
  const level = LEVELS[symbol];
  if (!level) return null;
  const { duration, tuplet, notesPerBar } = barRhythmOf(level);
  return { value: { duration, tuplet }, notes: notesPerBar / BEATS_PER_BAR, beats: 1 };
}
