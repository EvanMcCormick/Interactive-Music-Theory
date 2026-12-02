import {
  BarDoc,
  BeatDoc,
  MasterBarDoc,
  ScoreDoc,
  StaffDoc,
  TimeSignature,
  TrackDoc,
  createDefaultBeatEffects,
  createDefaultMasterBar,
  createDefaultNoteEffects,
  createDefaultPlaybackInfo,
  createRestBeat
} from '../models/composer.model';
import {
  ExerciseKind,
  HearIt,
  LoopChord,
  ModeWorkout,
  ModeWorkoutData,
  NoteValue,
  RhythmLevel,
  WorkoutBar,
  WorkoutExercise,
  WorkoutFamily,
  WorkoutInputs,
  WorkoutNote,
  WorkoutScales
} from '../models/mode-workout.model';
import { ChordDegree, ChordSlot, ProgressionDoc, ProgressionKey, createDegreeSlot } from '../models/progression.model';
import { characteristicIntervalsOf, degreeLabelOf, intervalLabelOf, noteLabelOf } from './mode-characteristic';
import { modeWorkoutDataOf, sameLoopChord } from './mode-workout.data';
import { SpelledNote, pitchClassOf } from './note-spelling';
import { generateSlotNotes } from './progression-generate';
import { chordPitchClasses } from './progression-harmony';
import { PROGRESSION_FINEST_DIVISION, progressionToScore } from './progression-score';
import { chordRootSpelling, scaleNoteSpelling } from './progression-spelling';
import {
  FamilyCell,
  WORKOUT_FAMILIES,
  barStepsOf,
  familyCellOf,
  stepIntervalOf,
  substitutePentatonicOf
} from './workout-families';
import { finaleBarOf } from './workout-finale';
import { FingeredBar, exerciseFingeringOf } from './workout-fingering';
import { EXERCISE_RHYTHMS, barRhythmOf, barValuesOf } from './workout-rhythm';

/**
 * A Mode Workout, built (design, Part 1): ten exercises of a mode over its loop, as one composer score with an exercise
 * track and a chords track, plus everything the page needs to say about each note. Pure: the same inputs give a
 * deep-equal workout, which is what lets the history keep only the inputs.
 *
 * ## The score's shape
 *
 * Each exercise is 17 bars: a lead-in bar of rest carrying the exercise's section marker, then four bars per loop
 * chord - one **call** bar the exercise track plays, three **response** bars it rests through while the chords play on.
 * Ten exercises make 170 bars. The page plays one exercise by playing its 17 bars (W2).
 *
 * ## The register
 *
 * The characteristic note is placed in the octave nearest the instrument's centre - D4 on guitar, A2 on bass - and every
 * family builds around it. When an exercise cannot be fingered there, it is tried an octave down, then an octave up.
 *
 * ## Stand-ins
 *
 * When a family has no form in the mode, or cannot be fingered on the tuning, the nearest earlier family stands in at
 * this exercise's rhythm - skipping one whose own exercise is already at this rhythm, which would be the same exercise
 * twice, and one that has already stood in.
 *
 * ## The finale
 *
 * Exercise 10 is the mode's written finale (`ModeWorkoutData.finale`, W3): runs that land, one bar per loop chord, so
 * its bars hold as many notes as the writing gives them and each note keeps its own value. It sits in the octave that
 * puts its average pitch nearest the instrument's centre, then an octave down or up, like a family. It is written
 * against the shipped loop only: over an edited loop, or where no position takes it, triad pairs in sextuplets stand
 * in - or, failing those, the nearest earlier family - and the list says why.
 */

/** Where the characteristic note is centred, by instrument: D4 on guitar, A2 on bass. */
const REGISTER_CENTRES = { guitar: 62, bass: 45 } as const;

/** Octave offsets tried, in order, when an exercise will not finger in its home octave. */
const OCTAVE_OFFSETS: readonly number[] = [0, -1, 1];

/** MIDI of step 0 in octave 0 is 12 + tonic: C0 is MIDI 12. */
const OCTAVE_ZERO_MIDI = 12;

const EXERCISE_BARS = 17;
const BARS_PER_CHORD = 4;
const BEATS_PER_BAR = 4;

const FOUR_FOUR: TimeSignature = { numerator: 4, denominator: 4, isCommon: false };

/** General MIDI programs, zero-based: steel-string guitar, fingered electric bass. */
const PROGRAMS = { guitar: 25, bass: 33 } as const;

/** What the list calls a family, or the finale, when it has to explain a stand-in. */
export const FAMILY_NAMES: Readonly<Record<ExerciseKind, string>> = {
  resolve: 'Resolving the characteristic note',
  descend: 'Descending through it',
  holdingTriad: 'The triad that holds it',
  triadPairs: 'Triad pairs',
  arpeggioOnTop: 'The arpeggio with it on top',
  seventhArpeggios: 'Seventh arpeggios',
  pentatonicPlus: 'The pentatonic plus it',
  substitutePentatonic: 'A substitute pentatonic',
  enclosure: 'Enclosing it',
  finale: 'The finale'
};

/** What is tried first when the finale cannot stand: triad pairs, the run the finales lean on most. */
const FINALE_STAND_IN: WorkoutFamily = 'triadPairs';

/** The chord Hear it plays under: the mode's own tonic triad. */
const TONIC_TRIAD: LoopChord = { degree: 0, alter: 0, quality: null, extent: 3 };

/** Hear it's rhythm: an octave up or down is eight notes, so eighths fill a bar. */
const HEAR_IT_RHYTHM: RhythmLevel = 'eighth';

/** A scale's steps in one octave. */
const STEPS_PER_OCTAVE = 7;

/** Marks before a characteristic note's label (design, Part 2): over a chord that lacks it, or inside one that holds it. */
const CHARACTERISTIC_MARKS = { over: '◆ ', inside: '◇ ' } as const;

/** Everything the exercises share: the mode, the key, the loop, the characteristic note. */
interface WorkoutContext {
  inputs: WorkoutInputs;
  scales: WorkoutScales;
  key: ProgressionKey;
  characteristic: number;
  characteristicLabel: string;
  /** The characteristic note's step in its home octave. */
  homeStep: number;
  chords: LoopContext[];
  /** What the mode ships with - its loop and finale - or null for a mode the workout has no entry for. */
  data: ModeWorkoutData | null;
}

interface LoopContext {
  degree: ChordDegree;
  /** Relative to the tonic, 0-11. */
  pitchClasses: number[];
  root: SpelledNote;
}

/** One section of the score: a lead-in bar carrying the marker, then `bars`, as many as the loop's chord bars. */
interface ScoreSection {
  marker: string;
  title: string;
  bars: BarDoc[];
}

/** An exercise's notes before they are written: MIDI per call bar, where each is fingered, and each one's value. */
interface BuiltLines {
  bars: number[][];
  fingering: FingeredBar[];
  values: NoteValue[][];
}

/** The workout for a mode, key, loop and instrument. Throws when the mode does not have exactly one characteristic note. */
export function modeWorkout(inputs: WorkoutInputs, scales: WorkoutScales): ModeWorkout {
  const context = workoutContextOf(inputs, scales);
  const exercises: WorkoutExercise[] = [];
  const exerciseBars: BarDoc[][] = [];
  const standIns = new Set<WorkoutFamily>();

  for (let index = 0; index < EXERCISE_RHYTHMS.length; index++) {
    const rhythm = EXERCISE_RHYTHMS[index];
    const slot: ExerciseKind = index < WORKOUT_FAMILIES.length ? WORKOUT_FAMILIES[index] : 'finale';

    let kind: ExerciseKind = slot;
    let replaces: ExerciseKind | null = null;
    let notice: string | null = null;
    let built = slot === 'finale' ? finaleLinesOf(context) : linesOf(context, slot, rhythm);

    if (typeof built === 'string') {
      const reason = built;
      const standIn = standInFor(context, index, rhythm, standIns);
      kind = standIn.family;
      built = standIn.lines;
      replaces = slot;
      standIns.add(standIn.family);
      notice = `${FAMILY_NAMES[slot]} has no form here: ${reason}. ${FAMILY_NAMES[standIn.family]} stands in, at this exercise's rhythm.`;
    }

    const leadInBar = index * EXERCISE_BARS;
    const calls = callNotesOf(context, built, kind === 'arpeggioOnTop');
    exercises.push({
      number: index + 1,
      family: kind,
      replaces,
      title: titleOf(context, kind),
      rhythm,
      notice,
      leadInBar,
      bars: workoutBarsOf(leadInBar),
      calls,
      windows: built.fingering.map(bar => bar.window)
    });
    exerciseBars.push(exerciseBarsOf(calls, built.values));
  }

  const sections = exercises.map((exercise, index) => ({ marker: `${exercise.number}`, title: exercise.title, bars: exerciseBars[index] }));
  return {
    score: scoreOf(context, `${scales.modeName} workout`, sections),
    exercises,
    characteristic: { interval: context.characteristic, label: context.characteristicLabel }
  };
}

/**
 * Hear it for a mode, key and instrument (`HearIt`): the comparison scale up and down, then the mode, over the tonic
 * triad. The loop in `inputs` is not used. Throws as `modeWorkout` does, and when no octave of the two scales can be
 * fingered on the tuning.
 */
export function hearIt(inputs: WorkoutInputs, scales: WorkoutScales): HearIt {
  const context = workoutContextOf({ ...inputs, loop: [TONIC_TRIAD] }, scales);
  const tonicStep = homeStepOf(inputs, scales.mode, 0);
  const halves = [
    { scales: { ...scales, mode: scales.compareWith }, name: scales.compareWithName },
    { scales, name: scales.modeName }
  ];
  const up = Array.from({ length: STEPS_PER_OCTAVE + 1 }, (_, index) => tonicStep + index);
  const down = [...up].reverse();

  for (const offset of OCTAVE_OFFSETS) {
    const steps = [up, down].map(ladder => ladder.map(step => step + STEPS_PER_OCTAVE * offset));
    const bars = halves.flatMap(half => steps.map(ladder => ladder.map(step => midiOf(inputs.tonic, half.scales.mode, step))));
    const fingering = exerciseFingeringOf(inputs.tuning, bars, false);
    if (!fingering) continue;

    const calls = halves.flatMap((half, index) => {
      const halfContext: WorkoutContext = { ...context, scales: half.scales, chords: [context.chords[0], context.chords[0]] };
      return callNotesOf(halfContext, { bars: bars.slice(index * 2, index * 2 + 2), fingering: fingering.slice(index * 2, index * 2 + 2) }, false);
    });
    const section: ScoreSection = {
      marker: 'Hear it',
      title: `${scales.compareWithName}, then ${scales.modeName}`,
      bars: calls.map(call => callBarOf(call, barValuesOf(HEAR_IT_RHYTHM)))
    };
    return {
      score: scoreOf(context, `Hear it: ${scales.modeName}`, [section]),
      calls,
      windows: fingering.map(bar => bar.window),
      labels: halves.flatMap(half => [`${half.name}, up`, `${half.name}, down`])
    };
  }
  throw new Error(`${scales.compareWithName} and ${scales.modeName} cannot be fingered in one position on this tuning`);
}

function workoutContextOf(inputs: WorkoutInputs, scales: WorkoutScales): WorkoutContext {
  const characteristics = characteristicIntervalsOf(scales.mode, scales.compareWith);
  if (characteristics.length !== 1) {
    throw new Error(`${scales.modeName} has ${characteristics.length} characteristic notes against its comparison; a workout needs one`);
  }
  const characteristic = characteristics[0];
  const key: ProgressionKey = { tonic: inputs.tonic, scaleId: inputs.modeId, preferSharps: scales.preferSharps };

  const chords = inputs.loop.map(chord => {
    const degree = chordDegreeOf(chord);
    return {
      degree,
      pitchClasses: chordPitchClasses(scales.mode, degree).map(pc => reduceTo(pc, 12)),
      root: chordRootSpelling(key, scales.mode, degree)
    };
  });

  return {
    inputs,
    scales,
    key,
    characteristic,
    characteristicLabel: degreeLabelOf(scales.mode, characteristic),
    homeStep: homeStepOf(inputs, scales.mode, scales.mode.indexOf(characteristic)),
    chords,
    data: modeWorkoutDataOf(inputs.modeId)
  };
}

/** The characteristic note's step in the octave nearest the instrument's centre; the lower one on a tie. */
function homeStepOf(inputs: WorkoutInputs, mode: readonly number[], degree: number): number {
  const centre = REGISTER_CENTRES[inputs.instrument];
  let best = degree;
  let bestDistance = Infinity;
  for (let octave = -2; octave <= 10; octave++) {
    const step = degree + 7 * octave;
    const distance = Math.abs(midiOf(inputs.tonic, mode, step) - centre);
    if (distance < bestDistance) {
      best = step;
      bestDistance = distance;
    }
  }
  return best;
}

/** A family's four call bars over the loop, fingered - or why it cannot be built or fingered. */
function linesOf(context: WorkoutContext, family: WorkoutFamily, rhythm: RhythmLevel): BuiltLines | string {
  const { notesPerBar } = barRhythmOf(rhythm);
  const sweep = family === 'arpeggioOnTop' && context.inputs.instrument === 'guitar';

  for (const offset of OCTAVE_OFFSETS) {
    const characteristicStep = context.homeStep + 7 * offset;
    const cells: FamilyCell[] = [];
    for (const chord of context.chords) {
      const cell = familyCellOf(family, {
        mode: context.scales.mode,
        characteristic: context.characteristic,
        characteristicStep,
        chordDegree: chord.degree.degree,
        chordPitchClasses: chord.pitchClasses
      });
      // A family that has no form in the mode has none in any octave.
      if (typeof cell === 'string') return cell;
      cells.push(cell);
    }
    const bars = cells.map(cell =>
      barStepsOf(cell, notesPerBar).map(step => midiOf(context.inputs.tonic, context.scales.mode, step))
    );
    const fingering = exerciseFingeringOf(context.inputs.tuning, bars, sweep);
    if (fingering) return { bars, fingering, values: bars.map(() => barValuesOf(rhythm)) };
  }
  return 'it cannot be fingered in one position on this tuning';
}

/**
 * The mode's written finale over the loop, fingered - or why it cannot stand: none is written, the loop has been
 * edited, or no position takes it.
 */
function finaleLinesOf(context: WorkoutContext): BuiltLines | string {
  const { inputs, scales, data } = context;
  if (!data) return 'none is written for this mode';
  const shipped = data.loop;
  if (inputs.loop.length !== shipped.length || !inputs.loop.every((chord, at) => sameLoopChord(chord, shipped[at]))) {
    return 'it is written for the shipped loop';
  }

  const finaleBars = data.finale.bars.map(finaleBarOf);
  const octave = registerOctaveOf(inputs, scales.mode, finaleBars.flatMap(bar => bar.steps));
  for (const offset of OCTAVE_OFFSETS) {
    const shift = STEPS_PER_OCTAVE * (octave + offset);
    const bars = finaleBars.map(bar => bar.steps.map(step => midiOf(inputs.tonic, scales.mode, step + shift)));
    const fingering = exerciseFingeringOf(inputs.tuning, bars, false);
    if (fingering) return { bars, fingering, values: finaleBars.map(bar => bar.values) };
  }
  return 'it cannot be fingered in one position on this tuning';
}

/** The octave that puts a line's average pitch nearest the instrument's centre; the lower one on a tie. */
function registerOctaveOf(inputs: WorkoutInputs, mode: readonly number[], steps: readonly number[]): number {
  const centre = REGISTER_CENTRES[inputs.instrument];
  let best = 0;
  let bestDistance = Infinity;
  for (let octave = -2; octave <= 10; octave++) {
    const total = steps.reduce((sum, step) => sum + midiOf(inputs.tonic, mode, step + STEPS_PER_OCTAVE * octave), 0);
    const distance = Math.abs(total / steps.length - centre);
    if (distance < bestDistance) {
      best = octave;
      bestDistance = distance;
    }
  }
  return best;
}

/**
 * The nearest earlier family that builds at this rhythm, is not already at this rhythm, and has not stood in. For the
 * finale, `FINALE_STAND_IN` is tried first.
 */
function standInFor(
  context: WorkoutContext,
  index: number,
  rhythm: RhythmLevel,
  standIns: ReadonlySet<WorkoutFamily>
): { family: WorkoutFamily; lines: BuiltLines } {
  const earliest = Math.min(index, WORKOUT_FAMILIES.length);
  const nearest = Array.from({ length: earliest }, (_, at) => earliest - 1 - at);
  const finaleFirst = WORKOUT_FAMILIES.indexOf(FINALE_STAND_IN);
  const order = index >= WORKOUT_FAMILIES.length ? [finaleFirst, ...nearest.filter(at => at !== finaleFirst)] : nearest;
  for (const earlier of order) {
    const family = WORKOUT_FAMILIES[earlier];
    if (EXERCISE_RHYTHMS[earlier] === rhythm || standIns.has(family)) continue;
    const lines = linesOf(context, family, rhythm);
    if (typeof lines !== 'string') return { family, lines };
  }
  throw new Error(`No family can stand in for exercise ${index + 1} of ${context.scales.modeName}`);
}

/** Every call note, labelled, fingered and picked. */
function callNotesOf(context: WorkoutContext, built: Pick<BuiltLines, 'bars' | 'fingering'>, sweep: boolean): WorkoutNote[][] {
  const { inputs, scales, key, characteristic } = context;
  return built.bars.map((midis, chordIndex) => {
    const chord = context.chords[chordIndex];
    const rootPitchClass = pitchClassOf(chord.root);
    const holdsCharacteristic = chord.pitchClasses.includes(characteristic);
    const picks = picksOf(midis, inputs.instrument === 'guitar', sweep && inputs.instrument === 'guitar');

    return midis.map((midi, noteIndex) => {
      const spelled = scaleNoteSpelling(key, scales.mode, reduceTo(midi, 12));
      const relative = reduceTo(midi - inputs.tonic, 12);
      const pitchClass = reduceTo(midi, 12);
      const position = built.fingering[chordIndex].positions[noteIndex];
      return {
        midi,
        string: position.string,
        fret: position.fret,
        name: noteLabelOf(spelled),
        interval: intervalLabelOf(chord.root, spelled),
        role: pitchClass === rootPitchClass ? 'root' : chord.pitchClasses.includes(relative) ? 'chordTone' : 'modeTone',
        characteristic: relative === characteristic ? (holdsCharacteristic ? 'inside' : 'over') : null,
        pick: picks[noteIndex]
      };
    });
  });
}

/**
 * Pick strokes for a bar. Guitar alternates, down on the first note; a sweep goes down while it climbs and up while it
 * falls, and a repeated note turns the stroke round. Bass is marked with none.
 */
function picksOf(midis: readonly number[], picked: boolean, sweep: boolean): WorkoutNote['pick'][] {
  if (!picked) return midis.map(() => 'none');
  if (!sweep) return midis.map((_, index) => (index % 2 === 0 ? 'down' : 'up'));
  const picks: WorkoutNote['pick'][] = [];
  midis.forEach((midi, index) => {
    if (index === 0) picks.push('down');
    else if (midi > midis[index - 1]) picks.push('down');
    else if (midi < midis[index - 1]) picks.push('up');
    else picks.push(picks[index - 1] === 'down' ? 'up' : 'down');
  });
  return picks;
}

function titleOf(context: WorkoutContext, family: ExerciseKind): string {
  const { scales, key, characteristicLabel: label } = context;
  const nameAt = (interval: number): string => noteLabelOf(scaleNoteSpelling(key, scales.mode, reduceTo(key.tonic + interval, 12)));
  const degreeOfCharacteristic = scales.mode.indexOf(context.characteristic);
  const tonic = nameAt(0);
  switch (family) {
    case 'resolve':
      return `${label} and where it resolves`;
    case 'descend':
      return `Down through ${label}`;
    case 'holdingTriad':
      return `The ${nameAt(stepIntervalOf(scales.mode, degreeOfCharacteristic - 2))} triad over ${tonic}`;
    case 'triadPairs':
      return `Triad pairs: ${nameAt(stepIntervalOf(scales.mode, degreeOfCharacteristic - 2))} and ${nameAt(stepIntervalOf(scales.mode, degreeOfCharacteristic - 1))}`;
    case 'arpeggioOnTop':
      return context.inputs.instrument === 'guitar' ? `Sweep: ${label} on top` : `Arpeggio: ${label} on top`;
    case 'seventhArpeggios':
      return 'Seventh arpeggios of the loop';
    case 'pentatonicPlus':
      return `${tonic} ${scales.mode[2] === 4 ? 'major' : 'minor'} pentatonic plus ${label}`;
    case 'substitutePentatonic': {
      const substitute = substitutePentatonicOf(scales.mode, context.characteristic);
      return substitute ? `${nameAt(scales.mode[substitute.degree])} ${substitute.kind} pentatonic over ${tonic}` : 'A substitute pentatonic';
    }
    case 'enclosure':
      return `Enclosing ${label}`;
    case 'finale':
      return context.data ? `Finale: ${context.data.finale.title}` : 'Finale';
  }
}

/** An exercise's 16 bars after its lead-in: per chord, one call and three responses. */
function workoutBarsOf(leadInBar: number): WorkoutBar[] {
  const bars: WorkoutBar[] = [];
  for (let chordIndex = 0; chordIndex < 4; chordIndex++) {
    for (let within = 0; within < BARS_PER_CHORD; within++) {
      bars.push({
        barIndex: leadInBar + 1 + chordIndex * BARS_PER_CHORD + within,
        chordIndex,
        turn: within === 0 ? 'call' : 'response'
      });
    }
  }
  return bars;
}

/** The exercise track's 16 bars after the lead-in. Clef and key signature are filled in by `scoreOf`. */
function exerciseBarsOf(calls: readonly WorkoutNote[][], values: readonly (readonly NoteValue[])[]): BarDoc[] {
  const bars: BarDoc[] = [];
  for (const [chordIndex, call] of calls.entries()) {
    bars.push(callBarOf(call, values[chordIndex]));
    for (let response = 1; response < BARS_PER_CHORD; response++) bars.push(restBarOf());
  }
  return bars;
}

/** One bar of notes as tab, each at its value with its label under it - `◆ D♯ ♯4` - and its pick stroke. */
function callBarOf(call: readonly WorkoutNote[], values: readonly NoteValue[]): BarDoc {
  return barOf(
    call.map((note, index) => ({
      duration: values[index].duration,
      dots: 0,
      tuplet: values[index].tuplet ? { ...values[index].tuplet } : null,
      isRest: false,
      notes: [
        {
          pitch: { kind: 'fretted', string: note.string, fret: note.fret },
          isTied: false,
          accidental: 'auto',
          effects: createDefaultNoteEffects()
        }
      ],
      // Stated on every beat: a null dynamic engraves forte (see `BeatDoc.dynamics`).
      dynamics: 'mf',
      lyrics: `${note.characteristic ? CHARACTERISTIC_MARKS[note.characteristic] : ''}${note.name} ${note.interval}`,
      text: null,
      effects: { ...createDefaultBeatEffects(), pickStroke: note.pick }
    }))
  );
}

/** The score: per section a lead-in bar and its bars on the exercise track, over the loop on the chords track. */
function scoreOf(context: WorkoutContext, title: string, sections: readonly ScoreSection[]): ScoreDoc {
  const { inputs, scales } = context;
  const projection = progressionToScore(loopProgressionOf(context), PROGRESSION_FINEST_DIVISION, scales.mode).doc;
  const chordTrack = projection.tracks[0];
  const chordStaff = chordTrack.staves[0];
  const keySignature = chordStaff.bars[0].keySignature;
  const exerciseClef = inputs.instrument === 'guitar' ? 'g2' : 'f4';

  const exerciseStaffBars: BarDoc[] = [];
  const chordStaffBars: BarDoc[] = [];
  const masterBars: MasterBarDoc[] = [];
  for (const section of sections) {
    exerciseStaffBars.push(restBarOf(), ...section.bars);
    chordStaffBars.push(restBarOf(), ...structuredClone(chordStaff.bars));
    for (let bar = 0; bar <= section.bars.length; bar++) {
      masterBars.push({
        ...createDefaultMasterBar(),
        timeSignature: masterBars.length === 0 ? { ...FOUR_FOUR } : null,
        section: bar === 0 ? { marker: section.marker, text: section.title } : null
      });
    }
  }

  const exerciseStaff: StaffDoc = {
    tuning: [...inputs.tuning],
    tuningLabel: inputs.tuningLabel,
    capo: 0,
    transpose: 0,
    displayTranspose: 0,
    showStandardNotation: false,
    showTablature: true,
    showSlash: false,
    showNumbered: false,
    isPercussion: false,
    lineCount: inputs.tuning.length,
    bars: exerciseStaffBars.map(bar => ({ ...bar, clef: exerciseClef, keySignature: { ...keySignature } }))
  };
  const exerciseTrack: TrackDoc = {
    id: 'workout-exercise',
    name: inputs.instrument === 'guitar' ? 'Guitar' : 'Bass',
    shortName: inputs.instrument === 'guitar' ? 'Gtr' : 'Bass',
    color: '#c0392b',
    playback: createDefaultPlaybackInfo(PROGRAMS[inputs.instrument]),
    staves: [exerciseStaff],
    generated: null,
    percussionArticulations: []
  };
  const chordsTrack: TrackDoc = {
    ...chordTrack,
    id: 'workout-chords',
    name: 'Chords',
    shortName: 'Chd',
    staves: [
      {
        ...chordStaff,
        bars: chordStaffBars.map(bar => ({ ...bar, clef: chordStaff.bars[0].clef, keySignature: { ...keySignature } }))
      }
    ]
  };

  return {
    title,
    subTitle: '',
    artist: '',
    album: '',
    tempo: inputs.tempo,
    masterBars,
    tracks: [exerciseTrack, chordsTrack]
  };
}

/** The loop as a progression: each chord sixteen beats, four bars, in the mode. */
function loopProgressionOf(context: WorkoutContext): ProgressionDoc {
  const lengthBeats = BARS_PER_CHORD * BEATS_PER_BAR;
  const slots: ChordSlot[] = context.chords.map((chord, index) => {
    const slot: ChordSlot = {
      ...createDegreeSlot(chord.degree.degree, index * lengthBeats),
      lengthBeats,
      harmony: { kind: 'degree', degree: chord.degree }
    };
    return { ...slot, notes: [...generateSlotNotes(slot, context.key, context.scales.mode)] };
  });
  return {
    id: 'mode-workout-loop',
    revision: 0,
    name: 'Chords',
    key: context.key,
    tempo: context.inputs.tempo,
    timeSignature: { ...FOUR_FOUR },
    slots
  };
}

/** A loop chord as the progression model's full degree: root position, no suspension, extensions as the key gives. */
function chordDegreeOf(chord: LoopChord): ChordDegree {
  const slot = createDegreeSlot(chord.degree, 0);
  if (slot.harmony.kind !== 'degree') throw new Error('createDegreeSlot always makes a degree slot');
  return { ...slot.harmony.degree, alter: chord.alter, quality: chord.quality, extent: chord.extent };
}

function barOf(beats: BeatDoc[]): BarDoc {
  return { clef: 'g2', clefOttava: 'regular', keySignature: { fifths: 0, mode: 'major' }, voices: [{ beats }] };
}

function restBarOf(): BarDoc {
  return barOf([createRestBeat(1)]);
}

function midiOf(tonic: number, mode: readonly number[], step: number): number {
  return OCTAVE_ZERO_MIDI + tonic + stepIntervalOf(mode, step);
}

function reduceTo(value: number, size: number): number {
  return ((value % size) + size) % size;
}
