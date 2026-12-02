import { ChordDegree } from './progression.model';
import { DurationValue, ScoreDoc, Tuplet } from './composer.model';

/**
 * The Mode Workout's shapes: what a mode ships with, what a workout is built from, and what building it returns.
 *
 * See `docs/plans/2026-12-01-mode-workout-design.md`. A workout is **derived, never stored**: the same
 * `WorkoutInputs` and `WorkoutScales` give the same `ModeWorkout`, deep-equal, so the history (W5) keeps only the
 * inputs and `MODE_WORKOUT_GENERATOR_VERSION`.
 */

/**
 * Bumped whenever a change to the generator would give an existing set of inputs different tab. A stored run whose
 * version differs from this one can no longer have its tab rebuilt exactly (design, Part 4).
 */
export const MODE_WORKOUT_GENERATOR_VERSION = 2;

/**
 * One chord of a workout's loop, as the progression page stores a chord: a scale degree (0-6), a chromatic shift of
 * the root, a shape override, and a height. The shipped loops are plain diatonic triads (`alter: 0`, `quality: null`,
 * `extent: 3`); W2's loop editor can write anything the progression palette offers.
 */
export type LoopChord = Pick<ChordDegree, 'degree' | 'alter' | 'quality' | 'extent'>;

/** What each mode ships with: reference data, like the scale list (`mode-workout.data.ts`). */
export interface ModeWorkoutData {
  /** A scale id from `MusicTheoryService`, from the mode families: `'lydian'`, `'phrygianDominantMode'`. */
  modeId: string;
  /** The familiar scale this mode is heard against. Its characteristic note is the one interval it lacks. */
  compareWith: string;
  /** Four chords; each plays for four bars of an exercise. */
  loop: readonly LoopChord[];
  /** Exercise 10, written by hand against `loop`. */
  finale: WorkoutFinale;
}

/**
 * A mode's written finale (design, Part 1): one bar per loop chord, each a line of groups split by `|`. A group is a
 * note value and its scale degrees - `6: 1 2 3 5 4 3` is one beat of sextuplets. The values are `6` (sextuplets), `4`
 * (sixteenths), `3` (triplet eighths), `2` (eighths), `1` (quarters) and `h` (halves); a group holds whole beats of
 * its value, so `6:` takes six degrees or twelve and `h:` one. Degrees count from 1, the tonic, and run on through the
 * octaves: 8 is the tonic an octave up, 0 the seventh below it. `finaleBarOf` reads a bar and refuses one that does
 * not fill 4/4.
 */
export interface WorkoutFinale {
  /** What the list calls it after "Finale: ". */
  title: string;
  /** Four bars, in loop order. */
  bars: readonly string[];
}

export type WorkoutInstrument = 'guitar' | 'bass';

/** Everything a workout is built from that the user chooses. */
export interface WorkoutInputs {
  modeId: string;
  /** 0-11, C through B. */
  tonic: number;
  loop: readonly LoopChord[];
  instrument: WorkoutInstrument;
  /** Open-string MIDI notes, string 1 (the highest) first: `StaffDoc.tuning`'s order. */
  tuning: readonly number[];
  tuningLabel: string;
  /** BPM. */
  tempo: number;
}

/**
 * What resolving `WorkoutInputs.modeId` and the mode's `compareWith` gives. Handed in rather than looked up, because
 * resolving an id needs `MusicTheoryService` and the generator is pure - the bargain `progressionToScore` strikes.
 */
export interface WorkoutScales {
  /** The mode's display name: `'Lydian'`. */
  modeName: string;
  /** The mode's intervals: seven, ascending from 0. */
  mode: readonly number[];
  /** The comparison scale's intervals. */
  compareWith: readonly number[];
  /** The comparison scale's display name: `'Ionian'`. Hear it names what it plays. */
  compareWithName: string;
  /** How the key spells its notes (`ProgressionKeyContext.spellingFor`). */
  preferSharps: boolean;
}

/** The pattern families, in exercise order (design, Part 1). */
export type WorkoutFamily =
  | 'resolve'
  | 'descend'
  | 'holdingTriad'
  | 'triadPairs'
  | 'arpeggioOnTop'
  | 'seventhArpeggios'
  | 'pentatonicPlus'
  | 'substitutePentatonic'
  | 'enclosure';

/** What an exercise is built from: a pattern family, or the mode's written finale. */
export type ExerciseKind = WorkoutFamily | 'finale';

/** How busy a bar is. The tempo stays put; the rhythm level is what climbs. */
export type RhythmLevel = 'quarter' | 'eighth' | 'triplet' | 'sixteenth' | 'sextuplet';

/** One note's written value: a duration, in a tuplet or not. */
export interface NoteValue {
  duration: DurationValue;
  tuplet: Tuplet | null;
}

/** A rhythm level as a bar of 4/4 writes it: so many notes, each of this value. */
export interface BarRhythm extends NoteValue {
  notesPerBar: number;
}

/** Where a note sits against the chord under it: what colours it (W2). */
export type NoteRole = 'root' | 'chordTone' | 'modeTone';

/** One note of a call bar, and everything the page says about it. */
export interface WorkoutNote {
  midi: number;
  /** 1 is the highest string. */
  string: number;
  fret: number;
  /** Spelled from the mode: `'D♯'`. */
  name: string;
  /** From the chord root: `'R'`, `'3'`, `'♯4'`, `'♭7'`. */
  interval: string;
  role: NoteRole;
  /** `'over'` when this is the characteristic note on a chord that lacks it (◆), `'inside'` when the chord holds it (◇). */
  characteristic: 'over' | 'inside' | null;
  pick: 'down' | 'up' | 'none';
}

export interface WorkoutBar {
  /** Index into the score's bars. */
  barIndex: number;
  /** Which loop chord sounds. */
  chordIndex: number;
  turn: 'call' | 'response';
}

export interface WorkoutExercise {
  /** 1-10. */
  number: number;
  /** What this exercise is built from - a stand-in's own family, when one stands in. */
  family: ExerciseKind;
  /** What belongs in this slot, when a family had to stand in for it; else null. */
  replaces: ExerciseKind | null;
  title: string;
  rhythm: RhythmLevel;
  /** Why this exercise is not the one its slot names, or null. Shown in the list. */
  notice: string | null;
  /** The rest bar before the exercise, which carries its section marker. */
  leadInBar: number;
  /** Sixteen: per chord, one call and three responses. */
  bars: WorkoutBar[];
  /** One list of notes per call bar, in chord order. */
  calls: WorkoutNote[][];
  /** The lowest fret of each call bar's position window. */
  windows: number[];
}

export interface ModeWorkout {
  score: ScoreDoc;
  exercises: WorkoutExercise[];
  /** The mode's characteristic note: its interval from the tonic, and its degree label (`'♯4'`). */
  characteristic: { interval: number; label: string };
}

/**
 * Hear it (design, Part 2): over the mode's tonic triad, the comparison scale up and down, then the mode up and down,
 * one octave in eighths from the tonic nearest the instrument's centre - so the characteristic note is heard as the one
 * that changed. A lead-in bar, then four bars, scored like an exercise.
 */
export interface HearIt {
  score: ScoreDoc;
  /** One list of notes per bar after the lead-in, as an exercise's `calls`. */
  calls: WorkoutNote[][];
  /** The lowest fret of each bar's position window. */
  windows: number[];
  /** What each bar plays: `'Ionian, up'`. */
  labels: string[];
}
