import { LoopChord, WorkoutInstrument } from '../models/mode-workout.model';
import { ProgressionKey } from '../models/progression.model';
import { MAX_TEMPO_BPM, MIN_TEMPO_BPM } from './beat-grid-edit';
import { noteLabelOf } from './mode-characteristic';
import { MODE_WORKOUTS } from './mode-workout.data';
import { ChordExtent } from './progression-harmony';
import { ProgressionKeyContext } from './progression-key-context';
import { scaleNoteSpelling } from './progression-spelling';
import { diatonicChordsOf } from './progression-vocabulary';
import { workoutScalesOf } from './workout-scales';

/**
 * The workout page's choices and what it offers for each (design, Part 2). Pure: `WorkoutService` holds the state and
 * asks these for the page.
 */

/** What the page has chosen. Everything the generator needs is here, so the page is rebuilt from it alone. */
export interface WorkoutPageState {
  modeId: string;
  tonic: number;
  instrument: WorkoutInstrument;
  /** A `WorkoutTuning.id`: `'standardGuitar-6'`. */
  tuningId: string;
  tempo: number;
  /** The loop as edited; null plays the mode's shipped loop. */
  loop: LoopChord[] | null;
  /** The exercise on screen, 1-10, or Hear it. */
  selection: number | 'hearIt';
  /** Play the exercise once, loop it, or run on through all ten. */
  playMode: 'once' | 'loop' | 'all';
  metronome: boolean;
}

/** A Lydian in A on standard guitar, the workout the page was designed around, at the tempo ladder's first step. */
export const DEFAULT_WORKOUT_STATE: WorkoutPageState = {
  modeId: 'lydian',
  tonic: 9,
  instrument: 'guitar',
  tuningId: 'standardGuitar-6',
  tempo: 60,
  loop: null,
  selection: 1,
  playMode: 'once',
  metronome: false
};

/** The tempos the page accepts, in BPM: the composer's own range (`MIN_TEMPO_BPM`, `MAX_TEMPO_BPM`). */
export const WORKOUT_TEMPO_RANGE = { min: MIN_TEMPO_BPM, max: MAX_TEMPO_BPM } as const;

/** A tempo typed into the page, made one the page accepts: a whole number of BPM in range. */
export function workoutTempoOf(typed: number): number {
  if (!Number.isFinite(typed)) return DEFAULT_WORKOUT_STATE.tempo;
  return Math.min(WORKOUT_TEMPO_RANGE.max, Math.max(WORKOUT_TEMPO_RANGE.min, Math.round(typed)));
}

export interface WorkoutModeOption {
  id: string;
  name: string;
  /** The `<optgroup>` it is listed under. */
  group: string;
}

/** `MODE_WORKOUTS` in its own order, seven to a family: the diatonic modes, then melodic minor's, then harmonic minor's. */
const MODE_GROUPS: readonly string[] = ['Diatonic', 'Melodic minor', 'Harmonic minor'];
const MODES_PER_GROUP = 7;

/** Every mode with a workout, named as the scale list names it, in the data's order. */
export function workoutModeOptionsOf(keys: ProgressionKeyContext): WorkoutModeOption[] {
  return MODE_WORKOUTS.map((entry, index) => ({
    id: entry.modeId,
    name: keys.findScale(entry.modeId)?.name ?? entry.modeId,
    group: MODE_GROUPS[Math.floor(index / MODES_PER_GROUP)]
  }));
}

/** The twelve keys' names for a mode, each spelt as that key of the mode spells its tonic: `F♯`, not `G♭`, in F♯ Lydian. */
export function tonicNamesOf(keys: ProgressionKeyContext, modeId: string): string[] {
  return Array.from({ length: 12 }, (_, tonic) => {
    const scales = workoutScalesOf(keys, modeId, tonic);
    if (!scales) return `${tonic}`;
    const key: ProgressionKey = { tonic, scaleId: modeId, preferSharps: scales.preferSharps };
    return noteLabelOf(scaleNoteSpelling(key, scales.mode, tonic));
  });
}

/** A chord the loop can hold, as the picker and the loop's chips print it. */
export interface LoopChordOption {
  chord: LoopChord;
  /** `IV`, `ii7`. */
  numeral: string;
  /** `D maj`, `Bm7` - the progression palette's names. */
  name: string;
}

const TRIAD: ChordExtent = 3;
const SEVENTH: ChordExtent = 7;

/** The chords a loop may hold (the page's decision): the mode's own seven triads, then its seven sevenths. */
export function loopOptionsOf(keys: ProgressionKeyContext, modeId: string, tonic: number): LoopChordOption[] {
  const scales = workoutScalesOf(keys, modeId, tonic);
  if (!scales) return [];
  const key: ProgressionKey = { tonic, scaleId: modeId, preferSharps: scales.preferSharps };
  return [TRIAD, SEVENTH].flatMap(extent =>
    diatonicChordsOf(key, scales.mode, extent).map(chord => ({
      chord: { degree: chord.degree.degree, alter: chord.degree.alter, quality: chord.degree.quality, extent: chord.degree.extent },
      numeral: chord.numeral,
      name: chord.name
    }))
  );
}

/** Whether two loop chords are the same chord. */
export function sameLoopChord(a: LoopChord, b: LoopChord): boolean {
  return a.degree === b.degree && a.alter === b.alter && a.quality === b.quality && a.extent === b.extent;
}

/** The loop's chords as options, for its chips. A chord the options lack - none the page can make - shows its degree. */
export function loopChipsOf(options: readonly LoopChordOption[], loop: readonly LoopChord[]): LoopChordOption[] {
  return loop.map(chord => options.find(option => sameLoopChord(option.chord, chord)) ?? { chord, numeral: `${chord.degree + 1}`, name: '?' });
}
