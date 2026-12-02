import { WorkoutFamily } from '../models/mode-workout.model';

/**
 * The Mode Workout's pattern families (design, Part 1): each one a pure function from a mode, its characteristic note
 * and the chord sounding to a short melodic cell, which `barStepsOf` repeats to fill a bar.
 *
 * ## Steps, not semitones
 *
 * A cell is written in **scale steps** on a ladder that runs through every octave of the mode: step 0 is the tonic in
 * octave 0, step 7 the tonic an octave up, step -1 the seventh degree below. `stepIntervalOf` turns a step into
 * semitones above the tonic. Working in steps is what makes every family stay in the mode by construction - no cell
 * can name a note the mode lacks - and what lets one cell serve all 21 modes.
 *
 * ## A family that cannot be built says why
 *
 * `familyCellOf` returns a reason string rather than a cell when a family has no form in a mode - the harmonic minor
 * modes hold no pentatonic that contains their characteristic note - and `modeWorkout` puts a stand-in in its place
 * (design: "A family that cannot be built in a mode is replaced, never forced").
 */

/** The families in exercise order: exercise n is built from `WORKOUT_FAMILIES[n - 1]` (exercise 10 is the finale). */
export const WORKOUT_FAMILIES: readonly WorkoutFamily[] = [
  'resolve',
  'descend',
  'holdingTriad',
  'triadPairs',
  'arpeggioOnTop',
  'seventhArpeggios',
  'pentatonicPlus',
  'substitutePentatonic',
  'enclosure'
];

/** The families whose cells always contain the characteristic note. `seventhArpeggios` is the one that does not. */
export const CHARACTERISTIC_FAMILIES: ReadonlySet<WorkoutFamily> = new Set<WorkoutFamily>(
  WORKOUT_FAMILIES.filter(family => family !== 'seventhArpeggios')
);

export type PentatonicKind = 'major' | 'minor' | 'minor 6' | 'dominant';

/** The pentatonics a substitute is looked for among, in the order they are tried. */
const PENTATONICS: readonly (readonly [PentatonicKind, readonly number[]])[] = [
  ['major', [0, 2, 4, 7, 9]],
  ['minor', [0, 3, 5, 7, 10]],
  ['minor 6', [0, 3, 5, 7, 9]],
  ['dominant', [0, 2, 4, 7, 10]]
];

/** Fewer notes than this a pentatonic run cannot climb three steps and turn. */
const MIN_RUN_NOTES = 4;

/** How far a search for a chord tone looks before it gives up: two octaves of steps. */
const SEARCH_STEPS = 14;

/** What a family is built from, for one chord of the loop. */
export interface FamilyContext {
  /** The mode's intervals, seven. */
  mode: readonly number[];
  /** The characteristic note's interval from the tonic, 0-11. */
  characteristic: number;
  /** The characteristic note's step on the ladder, already placed in the register the exercise sits in. */
  characteristicStep: number;
  /** The scale degree (0-6) the chord is built on. */
  chordDegree: number;
  /** The chord's pitch classes relative to the tonic, reduced to 0-11. */
  chordPitchClasses: readonly number[];
}

/** A family's cell for one chord: steps on the ladder, and the step a bar of it ends on. */
export interface FamilyCell {
  cell: readonly number[];
  goal: number;
}

/** Semitones above the tonic (octave 0) of a step on the ladder. */
export function stepIntervalOf(mode: readonly number[], step: number): number {
  return mode[reduceTo(step, 7)] + 12 * Math.floor(step / 7);
}

/**
 * A bar of `notesPerBar` notes from a cell: the cell repeated, and the last note replaced by the goal, so every bar
 * lands where the family means it to.
 */
export function barStepsOf(cell: FamilyCell, notesPerBar: number): number[] {
  const steps = Array.from({ length: notesPerBar }, (_, index) => cell.cell[index % cell.cell.length]);
  steps[notesPerBar - 1] = cell.goal;
  return steps;
}

/**
 * The mode's "pentatonic plus" set (family 7): the major pentatonic's notes when the mode's third is major, the minor
 * pentatonic's when it is minor, as far as the mode holds them - plus the characteristic note. Returned as degrees,
 * 0-6. Null when that leaves fewer than four notes, as in Phrygian Dominant and Ultra Locrian.
 */
export function pentatonicPlusDegreesOf(mode: readonly number[], characteristic: number): number[] | null {
  const pentatonic = mode[2] === 4 ? PENTATONICS[0][1] : PENTATONICS[1][1];
  const degrees = [0, 1, 2, 3, 4, 5, 6].filter(degree => pentatonic.includes(mode[degree]) || mode[degree] === characteristic);
  return degrees.length >= MIN_RUN_NOTES ? degrees : null;
}

/** A pentatonic built on another degree of the mode that lies wholly inside it and holds the characteristic note. */
export interface SubstitutePentatonic {
  /** The degree it is built on, 1-6. */
  degree: number;
  kind: PentatonicKind;
  /** Its notes as degrees of the mode, 0-6. */
  degrees: number[];
}

/**
 * The first substitute pentatonic (family 8), trying degrees 1-6 and, on each, major, minor, minor 6 and dominant. Null
 * when there is none - which is the case in all seven harmonic minor modes, whose augmented second leaves no
 * pentatonic whole around the characteristic note.
 */
export function substitutePentatonicOf(mode: readonly number[], characteristic: number): SubstitutePentatonic | null {
  for (let degree = 1; degree < 7; degree++) {
    for (const [kind, shape] of PENTATONICS) {
      const pitchClasses = shape.map(interval => reduceTo(mode[degree] + interval, 12));
      if (!pitchClasses.every(pc => mode.includes(pc)) || !pitchClasses.includes(characteristic)) continue;
      return { degree, kind, degrees: [0, 1, 2, 3, 4, 5, 6].filter(d => pitchClasses.includes(mode[d])) };
    }
  }
  return null;
}

/**
 * A family's cell over one chord, or why the family has no form here. With `c` the characteristic step:
 *
 * | Family | Cell | Ends on |
 * |---|---|---|
 * | resolve | c, c-1, c, r | r: the nearest chord tone that is not c |
 * | descend | c+2, c+1, c, c-1 | the first chord tone at or below c-2 |
 * | holdingTriad | the triad whose third is c: c-2, c, c+2, c | c |
 * | triadPairs | that triad, then the one a step above | c |
 * | arpeggioOnTop | three chord tones a third or more below c, then c, then back down | the middle tone |
 * | seventhArpeggios | the chord's diatonic seventh, up and back | its root |
 * | pentatonicPlus | three notes of the set below c, c, and back | c |
 * | substitutePentatonic | the same, in the substitute | c |
 * | enclosure | c+2, c+1, c-2, c-1, c, r | r |
 *
 * `arpeggioOnTop` keeps a third between its top chord tone and c so a sweep can play it one note per string inside
 * one position; a step there would need a six-fret reach.
 */
export function familyCellOf(family: WorkoutFamily, context: FamilyContext): FamilyCell | string {
  const c = context.characteristicStep;
  switch (family) {
    case 'resolve': {
      const r = resolutionOf(context);
      return { cell: [c, c - 1, c, r], goal: r };
    }
    case 'descend': {
      const goal = chordToneFrom(context, c - 2, -1);
      if (goal === null) return 'the chord has too few notes in the mode';
      return { cell: [c + 2, c + 1, c, c - 1], goal };
    }
    case 'holdingTriad':
      return { cell: [c - 2, c, c + 2, c], goal: c };
    case 'triadPairs':
      return { cell: [c - 2, c, c + 2, c - 1, c + 1, c + 3], goal: c };
    case 'arpeggioOnTop': {
      const tones: number[] = [];
      for (let step = c - 2; tones.length < 3 && step > c - 2 - SEARCH_STEPS; step--) {
        if (isChordTone(context, step)) tones.unshift(step);
      }
      if (tones.length < 3) return 'the chord has too few notes in the mode';
      const [low, middle, high] = tones;
      return { cell: [low, middle, high, c, high, middle], goal: middle };
    }
    case 'seventhArpeggios': {
      let root = c;
      while (reduceTo(root, 7) !== context.chordDegree) root--;
      return { cell: [root, root + 2, root + 4, root + 6, root + 4, root + 2], goal: root };
    }
    case 'pentatonicPlus': {
      const degrees = pentatonicPlusDegreesOf(context.mode, context.characteristic);
      if (degrees === null) return 'the mode keeps too few pentatonic notes';
      return runCell(c, degrees);
    }
    case 'substitutePentatonic': {
      const substitute = substitutePentatonicOf(context.mode, context.characteristic);
      if (substitute === null) return 'no pentatonic inside the mode holds the characteristic note';
      return runCell(c, substitute.degrees);
    }
    case 'enclosure': {
      const r = resolutionOf(context);
      return { cell: [c + 2, c + 1, c - 2, c - 1, c, r], goal: r };
    }
  }
}

/** Three notes of a set below c, c, and two back down: a run that turns on the characteristic note. */
function runCell(c: number, degrees: readonly number[]): FamilyCell {
  const at = (count: number): number => {
    let step = c;
    for (let found = 0; found < count; ) {
      step--;
      if (degrees.includes(reduceTo(step, 7))) found++;
    }
    return step;
  };
  return { cell: [at(3), at(2), at(1), c, at(1), at(2)], goal: c };
}

/** The chord tone nearest c, looking a step up, a step down, then two, then three; c itself when there is none. */
function resolutionOf(context: FamilyContext): number {
  const c = context.characteristicStep;
  for (const offset of [1, -1, 2, -2, 3, -3]) {
    const step = c + offset;
    if (isChordTone(context, step) && reduceTo(stepIntervalOf(context.mode, step), 12) !== context.characteristic) return step;
  }
  return c;
}

/** The first chord tone from `start` in `direction`, within the search limit. */
function chordToneFrom(context: FamilyContext, start: number, direction: 1 | -1): number | null {
  for (let step = start, looked = 0; looked < SEARCH_STEPS; step += direction, looked++) {
    if (isChordTone(context, step)) return step;
  }
  return null;
}

function isChordTone(context: FamilyContext, step: number): boolean {
  return context.chordPitchClasses.includes(reduceTo(stepIntervalOf(context.mode, step), 12));
}

function reduceTo(value: number, size: number): number {
  return ((value % size) + size) % size;
}
