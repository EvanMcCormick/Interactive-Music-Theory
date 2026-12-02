# Mode Workout W1, the Generator: Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build milestone W1 of [2026-12-01-mode-workout-design.md](2026-12-01-mode-workout-design.md): the data for
21 modes, their characteristic notes, the nine pattern families, fingering for guitar and bass, and the whole workout as
one composer `ScoreDoc` - pure code, with no page yet.

**Architecture:** Six pure modules in `services/`, named for what they return, and one model file. The data module
holds each mode's comparison scale and loop. `mode-characteristic.ts` works out the characteristic note and writes the
labels. `workout-families.ts` builds each family's cell in scale steps, so every note stays in the mode by
construction. `workout-fingering.ts` places the notes in five-fret windows with two dynamic-programming passes.
`mode-workout.ts` puts it together: stand-ins, labels, pick strokes, and a two-track score whose chords come from the
progression page's own `progressionToScore`. Scale intervals are handed in, never looked up, so nothing here needs
Angular.

**Tech Stack:** Angular 21 standalone, TypeScript 5.9 strict, Jasmine/Karma. No new dependencies.

---

## This plan's code has already run

Every file below was written and run in `.worktrees/mode-workout` before this plan was: the 161 new specs pass, and so
does the whole suite (**4,645 specs, 0 failures**, against a baseline of 4,484). The plan is that code laid out in
test-first order. If a step's result differs from what it says here, stop and find out why rather than adjusting the
expectation.

## Where this plan refines the design

Building it settled six things the design left open. Task 9 writes them back into the design doc.

1. **Fingering picks a window per call bar, not one per exercise.** One window has to cover four chords' bars, and a
   sweep over each chord often wants its own position. Each bar gets the cheapest window, and a second pass charges 3
   per fret the hand shifts between bars, so an exercise stays put when it can. In A Lydian on guitar, every exercise
   uses a single window.
2. **The arpeggio keeps a third between its top chord tone and the characteristic note.** With only a step there, a
   sweep needs a six-fret reach. With a third, every mode sweeps in one position except Ultra Locrian, whose tonic is
   a diminished seventh.
3. **The substitute pentatonic tries four shapes:** major, minor, minor 6 and dominant. With only major and minor, every
   melodic minor mode lost the exercise. With four, only the seven harmonic minor modes lack one, because their
   augmented second breaks every pentatonic around the characteristic note.
4. **A stand-in is the nearest earlier family whose own exercise is at a different rhythm, and which hasn't already
   stood in.** "The next family" would give Phrygian Dominant three enclosure exercises in a row, all in sixteenths.
   A family that can't be fingered on the tuning also counts as having no form there.
5. **The diatonic loops are written for how each mode is usually heard** (Mixolydian I - ♭VII - I - v, Phrygian
   i - ♭II - i - ♭vii). The minor-family loops follow the rule in `mode-workout.data.ts`. All 21 are ear-checked in
   Task 8.
6. **A workout is 170 bars:** for each of the ten exercises, one lead-in rest bar carrying its section marker, then 16.

**Stand-ins, as built** (the same in all 12 keys):

| Mode | Instrument | Exercise | Replaced by |
|---|---|---|---|
| Harmonic Minor, Locrian ♮6, Ionian Augmented, Dorian ♯4, Lydian ♯2 | both | 8, substitute pentatonic | seventh arpeggios |
| Phrygian Dominant | both | 7, pentatonic plus | seventh arpeggios |
| | both | 8, substitute pentatonic | arpeggio on top |
| Ultra Locrian | guitar | 5, sweep | triad pairs |
| | both | 7, pentatonic plus | seventh arpeggios |
| | guitar | 8, substitute pentatonic | the triad that holds it |
| | bass | 8, substitute pentatonic | arpeggio on top |

The other 14 modes need none. Exercise 10 is triad pairs in sextuplets everywhere until W3 writes the finales. W3 also
adds the `finale` field that the design's `ModeWorkoutData` sketch shows; W1 has nothing to put in it.

## Before you start

**Worktree.** `.worktrees/mode-workout` on `feature/mode-workout-w1`, from `main` at `6092376` (the design). If it isn't
there yet:

```bash
git worktree add .worktrees/mode-workout -b feature/mode-workout-w1 main
cd .worktrees/mode-workout/client && npm ci
```

`npm ci` matters: the main checkout's `client/node_modules` predates songwriting S1 and has no ProseMirror, so linking to
it fails the type-check. Baseline there: **4,484 specs, 0 failures**.

**Read first:**
- the design's Parts 1 and 5
- `CLAUDE.md`
- for the names used from elsewhere:
  - `models/progression.model.ts` (`ChordDegree`, `ChordSlot`, `ProgressionDoc`, `ProgressionKey`, `createDegreeSlot`)
  - `models/composer.model.ts` (`ScoreDoc` down to `BeatDoc`, and the `create*` factories)
  - `services/progression-score.ts` (`progressionToScore`)
  - `services/progression-spelling.ts` (`scaleNoteSpelling`, `chordRootSpelling`)
  - `services/progression-key-context.ts`

**Running specs** (from `client/`). One file, or several with one `--include` each:

```bash
npx ng test --watch=false --browsers=ChromeHeadless --include=src/app/services/workout-rhythm.spec.ts
```

Everything:

```bash
npx ng test --watch=false --browsers=ChromeHeadless 2>&1 | sed 's/\x1b\[[0-9;]*[mAK]//g' | grep -E "FAILED$|TOTAL" | grep -v Executed
```

Karma pins its port, so run one Karma at a time.

**Type-checking** (from `client/`): `npx tsc -p tsconfig.app.json --noEmit`, then `npx tsc -p tsconfig.spec.json --noEmit`.

**Commits.** Format is `<type>: <description>`, and every message ends with a blank line and
`Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Never commit `client/yarn.lock`; if npm rewrote it, put it
back with `git checkout -- client/yarn.lock`.

**Words used below:**
- **step:** a place on the mode's ladder. Step 0 is the tonic in octave 0, step 7 is the tonic an octave up, and
  step -1 is the seventh degree below.
- **characteristic step:** the step of the mode's characteristic note.
- **cell:** a family's short pattern, in steps.
- **call bar:** the bar the exercise plays.
- **response bar:** a bar where the exercise track rests while you play.

---

### Task 1: The model

**Files:**
- Create: `client/src/app/models/mode-workout.model.ts`

Types only, so there is no spec: the type-check is the test.

**Step 1: Write the model**

```typescript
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
export const MODE_WORKOUT_GENERATOR_VERSION = 1;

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

/** How busy a bar is. The tempo stays put; the rhythm level is what climbs. */
export type RhythmLevel = 'quarter' | 'eighth' | 'triplet' | 'sixteenth' | 'sextuplet';

/** A rhythm level as a bar of 4/4 writes it: so many notes, each of this value, in this tuplet. */
export interface BarRhythm {
  notesPerBar: number;
  duration: DurationValue;
  tuplet: Tuplet | null;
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
  /** The family this exercise is built from - a stand-in's own, when one stands in. */
  family: WorkoutFamily;
  /** The family that belongs in this slot, when another had to stand in; else null. */
  replaces: WorkoutFamily | null;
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
```

**Step 2: Type-check**

Run: `npx tsc -p tsconfig.app.json --noEmit`
Expected: no output.

**Step 3: Commit**

```bash
git add client/src/app/models/mode-workout.model.ts
git commit -m "feat: Model the Mode Workout - its data, inputs, exercises and notes"
```

---

### Task 2: Characteristic notes, labels, and the shipped data

**Files:**
- Create: `client/src/app/services/mode-characteristic.ts`
- Create: `client/src/app/services/mode-workout.data.ts`
- Create: `client/src/app/services/mode-workout.spec-helper.ts`
- Test: `client/src/app/services/mode-characteristic.spec.ts`
- Test: `client/src/app/services/mode-workout.data.spec.ts`

The characteristic note is the one interval a mode has and its `compareWith` lacks. The specs hold the data to the
design's table of 21, and every loop to the rule that the characteristic note sits inside one chord and over another.
The spec helper resolves scales through `ProgressionKeyContext`, the way W2 will, so no spec carries its own interval
array.

**Step 1: Write the spec helper**

```typescript
import { STANDARD_BASS_TUNING, STANDARD_GUITAR_TUNING } from '../models/composer.model';
import { WorkoutInputs, WorkoutInstrument, WorkoutScales } from '../models/mode-workout.model';
import { modeWorkoutDataOf } from './mode-workout.data';
import { MusicTheoryService } from './music-theory.service';
import { ProgressionKeyContext } from './progression-key-context';

/**
 * Scales and inputs for Mode Workout specs, resolved the way the page will resolve them (W2): through
 * `ProgressionKeyContext` over the real scale list, so a spec never carries its own copy of an interval array.
 */

const keys = new ProgressionKeyContext(new MusicTheoryService());

/** A scale's intervals by id; throws on an id the scale list does not have. */
export function intervalsOf(scaleId: string): readonly number[] {
  const scale = keys.findScale(scaleId);
  if (!scale) throw new Error(`No scale '${scaleId}'`);
  return scale.intervals;
}

/** What W2 will hand `modeWorkout` for a mode in a key. */
export function workoutScalesOf(modeId: string, tonic: number): WorkoutScales {
  const data = modeWorkoutDataOf(modeId);
  const scale = keys.findScale(modeId);
  if (!data || !scale) throw new Error(`No workout for '${modeId}'`);
  return {
    modeName: scale.name,
    mode: scale.intervals,
    compareWith: intervalsOf(data.compareWith),
    preferSharps: keys.spellingFor(tonic, modeId, scale, scale.preferSharps)
  };
}

/** A mode's shipped workout in a key, on standard guitar or bass, at 100 BPM. */
export function workoutInputsOf(modeId: string, tonic: number, instrument: WorkoutInstrument): WorkoutInputs {
  const data = modeWorkoutDataOf(modeId);
  if (!data) throw new Error(`No workout for '${modeId}'`);
  return {
    modeId,
    tonic,
    loop: data.loop,
    instrument,
    tuning: instrument === 'guitar' ? STANDARD_GUITAR_TUNING : STANDARD_BASS_TUNING,
    tuningLabel: 'Standard',
    tempo: 100
  };
}
```

**Step 2: Write the failing specs**

`mode-characteristic.spec.ts`:

```typescript
import { characteristicIntervalsOf, degreeLabelOf, intervalLabelOf, noteLabelOf } from './mode-characteristic';
import { modeWorkoutDataOf } from './mode-workout.data';
import { intervalsOf } from './mode-workout.spec-helper';
import { SpelledNote } from './note-spelling';

/** Letters by index: C D E F G A B. */
const note = (letter: number, accidental = 0): SpelledNote => ({ letter, accidental });
const C = 0;
const D = 1;
const E = 2;
const F = 3;
const G = 4;
const A = 5;
const B = 6;

describe('mode-characteristic', () => {
  describe('the characteristic notes of the 21 modes (the design\'s table)', () => {
    const table: readonly (readonly [string, string])[] = [
      ['ionian', '♮4'],
      ['dorian', '♮6'],
      ['phrygian', '♭2'],
      ['lydian', '♯4'],
      ['mixolydian', '♭7'],
      ['aeolian', '♭6'],
      ['locrian', '♭5'],
      ['melodicMinorMode1', '♮7'],
      ['dorianB2', '♭2'],
      ['lydianAugmented', '♯5'],
      ['lydianDominant', '♯4'],
      ['mixolydianB6', '♭6'],
      ['locrianNat2', '♮2'],
      ['superLocrian', '♭4'],
      ['harmonicMinorMode1', '♮7'],
      ['locrianNat6', '♮6'],
      ['ionianAugmented', '♯5'],
      ['dorianSharp4', '♯4'],
      ['phrygianDominantMode', '♮3'],
      ['lydianSharp2', '♯2'],
      ['ultraLocrian', '𝄫7']
    ];

    for (const [modeId, label] of table) {
      it(`${modeId} differs from its comparison by one note, a ${label}`, () => {
        const data = modeWorkoutDataOf(modeId);
        expect(data).not.toBeNull();
        const mode = intervalsOf(modeId);
        const characteristics = characteristicIntervalsOf(mode, intervalsOf(data?.compareWith ?? ''));
        expect(characteristics.length).toBe(1);
        expect(degreeLabelOf(mode, characteristics[0])).toBe(label);
      });
    }
  });

  describe('degreeLabelOf', () => {
    it('refuses an interval the mode does not have', () => {
      expect(() => degreeLabelOf([0, 2, 4, 5, 7, 9, 11], 6)).toThrowError(/not in the mode/);
    });
  });

  describe('intervalLabelOf', () => {
    it('counts the letters for the number and the semitones for the sign', () => {
      expect(intervalLabelOf(note(A), note(D, 1))).toBe('♯4');
      expect(intervalLabelOf(note(B), note(D, 1))).toBe('3');
      expect(intervalLabelOf(note(G, 1), note(D, 1))).toBe('5');
      expect(intervalLabelOf(note(A), note(G))).toBe('♭7');
      expect(intervalLabelOf(note(C), note(G, -1))).toBe('♭5');
      expect(intervalLabelOf(note(C), note(F, 1))).toBe('♯4');
      expect(intervalLabelOf(note(C), note(E, -2))).toBe('𝄫3');
    });

    it('calls the root R', () => {
      expect(intervalLabelOf(note(A), note(A))).toBe('R');
      expect(intervalLabelOf(note(F, 1), note(F, 1))).toBe('R');
    });
  });

  describe('noteLabelOf', () => {
    it('writes accidentals as signs', () => {
      expect(noteLabelOf(note(D, 1))).toBe('D♯');
      expect(noteLabelOf(note(B, -1))).toBe('B♭');
      expect(noteLabelOf(note(G, -2))).toBe('G𝄫');
      expect(noteLabelOf(note(C))).toBe('C');
    });
  });
});
```

`mode-workout.data.spec.ts`:

```typescript
import { MODE_WORKOUTS, modeWorkoutDataOf } from './mode-workout.data';
import { characteristicIntervalsOf } from './mode-characteristic';
import { intervalsOf } from './mode-workout.spec-helper';
import { degreePitchClasses, isHeptatonic } from './progression-harmony';

describe('mode-workout.data', () => {
  it('ships the 21 modes of the three families, once each', () => {
    const ids = MODE_WORKOUTS.map(entry => entry.modeId);
    expect(ids.length).toBe(21);
    expect(new Set(ids).size).toBe(21);
  });

  it('finds an entry by mode id, and answers null for a mode it does not ship', () => {
    expect(modeWorkoutDataOf('lydian')?.compareWith).toBe('ionian');
    expect(modeWorkoutDataOf('majorPentatonic')).toBeNull();
  });

  for (const entry of MODE_WORKOUTS) {
    describe(entry.modeId, () => {
      const mode = intervalsOf(entry.modeId);
      const characteristics = characteristicIntervalsOf(mode, intervalsOf(entry.compareWith));
      const triadOf = (degree: number): number[] => degreePitchClasses(mode, degree, 3).map(pc => pc % 12);

      it('is a seven-note mode with exactly one note its comparison lacks', () => {
        expect(isHeptatonic(mode)).toBeTrue();
        expect(characteristics.length).toBe(1);
      });

      it('loops four plain triads, starting on the tonic', () => {
        expect(entry.loop.length).toBe(4);
        expect(entry.loop[0].degree).toBe(0);
        for (const chord of entry.loop) {
          expect(chord).toEqual({ degree: chord.degree, alter: 0, quality: null, extent: 3 });
        }
      });

      it('puts the characteristic note inside one chord and over another', () => {
        const holding = entry.loop.map(chord => triadOf(chord.degree).includes(characteristics[0]));
        expect(holding).toContain(true);
        expect(holding).toContain(false);
      });
    });
  }
});
```

**Step 3: Run them to see them fail**

Run: `npx ng test --watch=false --browsers=ChromeHeadless --include=src/app/services/mode-characteristic.spec.ts --include=src/app/services/mode-workout.data.spec.ts`
Expected: a compile error, `Cannot find module './mode-characteristic'` (and `./mode-workout.data`).

**Step 4: Write `mode-characteristic.ts`**

```typescript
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
```

**Step 5: Write `mode-workout.data.ts`**

```typescript
import { LoopChord, ModeWorkoutData } from '../models/mode-workout.model';

/**
 * What each of the Mode Workout's 21 modes ships with (design, Part 1). Reference data, like the scale list: change it
 * deliberately, and bump `MODE_WORKOUT_GENERATOR_VERSION` when a change moves any tab.
 *
 * ## `compareWith`
 *
 * The familiar scale a mode is heard against, chosen so the two differ by **exactly one note**: that note is the
 * mode's characteristic note, derived by `characteristicIntervalsOf` and never typed here. A diatonic mode is compared
 * with its neighbour on the brightness ladder; a melodic or harmonic minor mode with the diatonic mode it alters
 * (Lydian Dominant against Mixolydian gives its ♯4), and Ultra Locrian with Super Locrian (its 𝄫7).
 *
 * ## The loops
 *
 * Four plain triads by scale degree (0-6), each sounding for four bars. Every loop puts the characteristic note
 * **inside** a chord that holds it and **over** a chord that lacks it - the two marks the page shows, ◇ and ◆ - and a
 * spec holds every entry to that. The diatonic loops are written for how the mode is usually heard (Mixolydian's
 * I - ♭VII, Phrygian's i - ♭II); the minor-family loops follow one rule: the tonic, then the triad whose third is the
 * characteristic note, the tonic, and the triad whose fifth is (when the tonic holds the note itself, a chord that
 * lacks it comes second). Each is ear-checked by hand before W1 is called done.
 *
 * Ids are the mode families' own (`melodicMinorMode1`, `phrygianDominantMode`), not the near-duplicates elsewhere in the
 * scale list, so a mode's neighbours are its own family.
 */

/** Plain triads on the given scale degrees. */
function triads(...degrees: number[]): LoopChord[] {
  return degrees.map(degree => ({ degree, alter: 0, quality: null, extent: 3 }));
}

export const MODE_WORKOUTS: readonly ModeWorkoutData[] = [
  // Diatonic
  { modeId: 'ionian', compareWith: 'lydian', loop: triads(0, 3, 0, 1) }, //                   I - IV - I - ii
  { modeId: 'dorian', compareWith: 'aeolian', loop: triads(0, 3, 0, 1) }, //                  i - IV - i - ii
  { modeId: 'phrygian', compareWith: 'aeolian', loop: triads(0, 1, 0, 6) }, //                i - ♭II - i - ♭vii
  { modeId: 'lydian', compareWith: 'ionian', loop: triads(0, 1, 0, 6) }, //                   I - II - I - vii
  { modeId: 'mixolydian', compareWith: 'ionian', loop: triads(0, 6, 0, 4) }, //               I - ♭VII - I - v
  { modeId: 'aeolian', compareWith: 'dorian', loop: triads(0, 3, 0, 5) }, //                  i - iv - i - ♭VI
  { modeId: 'locrian', compareWith: 'phrygian', loop: triads(0, 1, 0, 6) }, //                i° - ♭II - i° - ♭vii
  // Melodic minor
  { modeId: 'melodicMinorMode1', compareWith: 'dorian', loop: triads(0, 4, 0, 2) },
  { modeId: 'dorianB2', compareWith: 'dorian', loop: triads(0, 6, 0, 4) },
  { modeId: 'lydianAugmented', compareWith: 'lydian', loop: triads(0, 5, 0, 2) },
  { modeId: 'lydianDominant', compareWith: 'mixolydian', loop: triads(0, 1, 0, 6) },
  { modeId: 'mixolydianB6', compareWith: 'mixolydian', loop: triads(0, 3, 0, 1) },
  { modeId: 'locrianNat2', compareWith: 'locrian', loop: triads(0, 6, 0, 4) },
  { modeId: 'superLocrian', compareWith: 'locrian', loop: triads(0, 1, 0, 6) },
  // Harmonic minor
  { modeId: 'harmonicMinorMode1', compareWith: 'aeolian', loop: triads(0, 4, 0, 2) },
  { modeId: 'locrianNat6', compareWith: 'locrian', loop: triads(0, 3, 0, 1) },
  { modeId: 'ionianAugmented', compareWith: 'ionian', loop: triads(0, 5, 0, 2) },
  { modeId: 'dorianSharp4', compareWith: 'dorian', loop: triads(0, 1, 0, 6) },
  { modeId: 'phrygianDominantMode', compareWith: 'phrygian', loop: triads(0, 3, 0, 5) },
  { modeId: 'lydianSharp2', compareWith: 'lydian', loop: triads(0, 6, 0, 4) },
  { modeId: 'ultraLocrian', compareWith: 'superLocrian', loop: triads(0, 4, 0, 2) }
];

/** The shipped entry for a mode, or null when the workout has none. */
export function modeWorkoutDataOf(modeId: string): ModeWorkoutData | null {
  return MODE_WORKOUTS.find(entry => entry.modeId === modeId) ?? null;
}
```

**Step 6: Run the specs to see them pass**

Run the command from Step 3.
Expected: `TOTAL: 90 SUCCESS` (25 in `mode-characteristic.spec.ts`, 65 in `mode-workout.data.spec.ts`).

**Step 7: Commit**

```bash
git add client/src/app/services/mode-characteristic.ts client/src/app/services/mode-characteristic.spec.ts client/src/app/services/mode-workout.data.ts client/src/app/services/mode-workout.data.spec.ts client/src/app/services/mode-workout.spec-helper.ts
git commit -m "feat: Ship the Mode Workout's 21 modes, and derive each one's characteristic note"
```

---

### Task 3: Rhythm levels

**Files:**
- Create: `client/src/app/services/workout-rhythm.ts`
- Test: `client/src/app/services/workout-rhythm.spec.ts`

**Step 1: Write the failing spec**

```typescript
import { RhythmLevel } from '../models/mode-workout.model';
import { EXERCISE_RHYTHMS, barRhythmOf } from './workout-rhythm';

describe('workout-rhythm', () => {
  const levels: readonly RhythmLevel[] = ['quarter', 'eighth', 'triplet', 'sixteenth', 'sextuplet'];

  for (const level of levels) {
    it(`fills one bar of 4/4 exactly with ${level}s`, () => {
      const { notesPerBar, duration, tuplet } = barRhythmOf(level);
      const each = (1 / duration) * (tuplet ? tuplet.denominator / tuplet.numerator : 1);
      expect(notesPerBar * each).toBeCloseTo(1, 10);
    });
  }

  it('gets busier through the ten exercises and ends on sextuplets', () => {
    expect(EXERCISE_RHYTHMS.length).toBe(10);
    const counts = EXERCISE_RHYTHMS.map(level => barRhythmOf(level).notesPerBar);
    counts.slice(1).forEach((count, index) => expect(count).toBeGreaterThanOrEqual(counts[index]));
    expect(EXERCISE_RHYTHMS[0]).toBe('quarter');
    expect(EXERCISE_RHYTHMS[9]).toBe('sextuplet');
  });
});
```

**Step 2: Run it to see it fail**

Run: `npx ng test --watch=false --browsers=ChromeHeadless --include=src/app/services/workout-rhythm.spec.ts`
Expected: a compile error, `Cannot find module './workout-rhythm'`.

**Step 3: Write `workout-rhythm.ts`**

```typescript
import { BarRhythm, RhythmLevel } from '../models/mode-workout.model';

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
```

**Step 4: Run it to see it pass**

Expected: `TOTAL: 6 SUCCESS`.

**Step 5: Commit**

```bash
git add client/src/app/services/workout-rhythm.ts client/src/app/services/workout-rhythm.spec.ts
git commit -m "feat: Step the Mode Workout's rhythm up from quarter notes to sextuplets"
```

---

### Task 4: The pattern families

**Files:**
- Create: `client/src/app/services/workout-families.ts`
- Test: `client/src/app/services/workout-families.spec.ts`

The worked examples are all in Lydian with the ♯4 at step 3. In A Lydian, that makes step 0 A, step 1 B, step 2 C♯,
step 3 D♯, step 4 E, step 5 F♯ and step 6 G♯; step -3 is E below, step -5 is C♯ below. Check any example by reading
its steps as notes.

**Step 1: Write the failing spec**

```typescript
import { WorkoutFamily } from '../models/mode-workout.model';
import { MODE_WORKOUTS } from './mode-workout.data';
import { intervalsOf } from './mode-workout.spec-helper';
import {
  FamilyContext,
  barStepsOf,
  familyCellOf,
  pentatonicPlusDegreesOf,
  stepIntervalOf,
  substitutePentatonicOf
} from './workout-families';

describe('workout-families', () => {
  const lydian = intervalsOf('lydian');

  /** Lydian, characteristic ♯4 at step 3, over a chord with these pitch classes on this degree. */
  const lydianOver = (chordDegree: number, chordPitchClasses: number[]): FamilyContext => ({
    mode: lydian,
    characteristic: 6,
    characteristicStep: 3,
    chordDegree,
    chordPitchClasses
  });
  const overI = lydianOver(0, [0, 4, 7]);
  const overII = lydianOver(1, [2, 6, 9]);

  describe('stepIntervalOf', () => {
    it('climbs the mode through every octave', () => {
      expect(stepIntervalOf(lydian, 3)).toBe(6);
      expect(stepIntervalOf(lydian, 7)).toBe(12);
      expect(stepIntervalOf(lydian, 10)).toBe(18);
      expect(stepIntervalOf(lydian, -1)).toBe(-1);
      expect(stepIntervalOf(lydian, -7)).toBe(-12);
    });
  });

  describe('barStepsOf', () => {
    it('repeats the cell and lands the last note on the goal', () => {
      expect(barStepsOf({ cell: [1, 2, 3], goal: 9 }, 4)).toEqual([1, 2, 3, 9]);
      expect(barStepsOf({ cell: [1, 2, 3], goal: 9 }, 8)).toEqual([1, 2, 3, 1, 2, 3, 1, 9]);
    });
  });

  describe('familyCellOf, in Lydian with the ♯4 at step 3', () => {
    const cases: readonly (readonly [WorkoutFamily, FamilyContext, number[], number])[] = [
      ['resolve', overI, [3, 2, 3, 4], 4],
      ['resolve', overII, [3, 2, 3, 5], 5],
      ['descend', overI, [5, 4, 3, 2], 0],
      ['holdingTriad', overI, [1, 3, 5, 3], 3],
      ['triadPairs', overI, [1, 3, 5, 2, 4, 6], 3],
      ['arpeggioOnTop', overI, [-5, -3, 0, 3, 0, -3], -3],
      ['seventhArpeggios', overII, [1, 3, 5, 7, 5, 3], 1],
      ['pentatonicPlus', overI, [0, 1, 2, 3, 2, 1], 3],
      ['substitutePentatonic', overI, [-1, 1, 2, 3, 2, 1], 3],
      ['enclosure', overI, [5, 4, 1, 2, 3, 4], 4]
    ];

    for (const [family, context, cell, goal] of cases) {
      it(`builds ${family} over the chord on degree ${context.chordDegree}`, () => {
        expect(familyCellOf(family, context)).toEqual({ cell, goal });
      });
    }

    it('keeps a third between the arpeggio\'s top chord tone and the characteristic note', () => {
      const built = familyCellOf('arpeggioOnTop', overI);
      if (typeof built === 'string') return fail(built);
      expect(built.cell[3] - built.cell[2]).toBeGreaterThanOrEqual(2);
    });
  });

  describe('pentatonicPlusDegreesOf', () => {
    it('adds the characteristic note to the pentatonic the mode\'s third chooses', () => {
      // A Lydian's major pentatonic, A B C♯ E F♯, plus D♯.
      expect(pentatonicPlusDegreesOf(lydian, 6)).toEqual([0, 1, 2, 3, 4, 5]);
    });

    it('has no form where fewer than four notes remain', () => {
      expect(pentatonicPlusDegreesOf(intervalsOf('phrygianDominantMode'), 4)).toBeNull();
      expect(pentatonicPlusDegreesOf(intervalsOf('ultraLocrian'), 9)).toBeNull();
    });
  });

  describe('substitutePentatonicOf', () => {
    it('finds Lydian\'s major pentatonic a whole step up', () => {
      // In A Lydian: B major pentatonic, B C♯ D♯ F♯ G♯.
      expect(substitutePentatonicOf(lydian, 6)).toEqual({ degree: 1, kind: 'major', degrees: [1, 2, 3, 5, 6] });
    });

    it('looks beyond major and minor in the melodic minor modes', () => {
      expect(substitutePentatonicOf(intervalsOf('melodicMinorMode1'), 11)?.kind).toBe('minor 6');
      expect(substitutePentatonicOf(intervalsOf('lydianDominant'), 6)?.kind).toBe('dominant');
    });

    it('finds none in any harmonic minor mode, and one in every other', () => {
      const harmonic = new Set([
        'harmonicMinorMode1',
        'locrianNat6',
        'ionianAugmented',
        'dorianSharp4',
        'phrygianDominantMode',
        'lydianSharp2',
        'ultraLocrian'
      ]);
      for (const entry of MODE_WORKOUTS) {
        const mode = intervalsOf(entry.modeId);
        const characteristic = mode.find(interval => !intervalsOf(entry.compareWith).includes(interval)) ?? -1;
        const found = substitutePentatonicOf(mode, characteristic);
        expect(found === null).withContext(entry.modeId).toBe(harmonic.has(entry.modeId));
      }
    });
  });

  it('says why a family has no form, rather than building one', () => {
    const harmonicMinor: FamilyContext = {
      mode: intervalsOf('harmonicMinorMode1'),
      characteristic: 11,
      characteristicStep: 6,
      chordDegree: 0,
      chordPitchClasses: [0, 3, 7]
    };
    expect(familyCellOf('substitutePentatonic', harmonicMinor)).toEqual(jasmine.any(String));
  });
});
```

**Step 2: Run it to see it fail**

Run: `npx ng test --watch=false --browsers=ChromeHeadless --include=src/app/services/workout-families.spec.ts`
Expected: a compile error, `Cannot find module './workout-families'`.

**Step 3: Write `workout-families.ts`**

```typescript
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
```

**Step 4: Run it to see it pass**

Expected: `TOTAL: 19 SUCCESS`.

**Step 5: Commit**

```bash
git add client/src/app/services/workout-families.ts client/src/app/services/workout-families.spec.ts
git commit -m "feat: Build the Mode Workout's nine pattern families in scale steps"
```

---

### Task 5: Fingering

**Files:**
- Create: `client/src/app/services/workout-fingering.ts`
- Test: `client/src/app/services/workout-fingering.spec.ts`

**Step 1: Write the failing spec**

```typescript
import { STANDARD_GUITAR_TUNING } from '../models/composer.model';
import { WINDOW_SPAN, exerciseFingeringOf } from './workout-fingering';

describe('workout-fingering', () => {
  const guitar = STANDARD_GUITAR_TUNING;

  it('plays open-position notes in the open position', () => {
    // E4 F4 G4: the top string, frets 0, 1, 3.
    expect(exerciseFingeringOf(guitar, [[64, 65, 67]], false)).toEqual([
      {
        window: 0,
        positions: [
          { string: 1, fret: 0 },
          { string: 1, fret: 1 },
          { string: 1, fret: 3 }
        ]
      }
    ]);
  });

  it('answers null for a note no window reaches', () => {
    expect(exerciseFingeringOf(guitar, [[64 + 25]], false)).toBeNull();
  });

  it('keeps every note of a bar inside one five-fret window', () => {
    const bars = exerciseFingeringOf(guitar, [[57, 60, 62, 64, 67, 69, 72]], false);
    expect(bars).not.toBeNull();
    for (const bar of bars ?? []) {
      for (const position of bar.positions) {
        expect(position.fret).toBeGreaterThanOrEqual(bar.window);
        expect(position.fret).toBeLessThanOrEqual(bar.window + WINDOW_SPAN);
      }
    }
  });

  it('sweeps one note per string: up a string as the pitch climbs, down as it falls', () => {
    // A3 C4 E4 G4 E4 C4: an Am7 shape.
    const midis = [57, 60, 64, 67, 64, 60];
    const bars = exerciseFingeringOf(guitar, [midis], true);
    expect(bars).not.toBeNull();
    const strings = (bars ?? [])[0].positions.map(position => position.string);
    for (let index = 1; index < midis.length; index++) {
      expect(strings[index]).toBe(strings[index - 1] - Math.sign(midis[index] - midis[index - 1]));
    }
  });

  it('stays in one position across bars that fit it', () => {
    const bar = [62, 64, 66, 67];
    const bars = exerciseFingeringOf(guitar, [bar, bar, bar, bar], false) ?? [];
    expect(new Set(bars.map(fingered => fingered.window)).size).toBe(1);
  });

  it('fingers the same notes the same way every time', () => {
    const bars = [[57, 60, 64, 67], [59, 62, 65, 69]];
    expect(exerciseFingeringOf(guitar, bars, false)).toEqual(exerciseFingeringOf(guitar, bars, false));
  });
});
```

**Step 2: Run it to see it fail**

Run: `npx ng test --watch=false --browsers=ChromeHeadless --include=src/app/services/workout-fingering.spec.ts`
Expected: a compile error, `Cannot find module './workout-fingering'`.

**Step 3: Write `workout-fingering.ts`**

```typescript
import { MAX_FRET } from './pitch-on-strings';

/**
 * Where an exercise's notes go on the neck (design, Part 1, "Fingering"): the generator picks a position, the user
 * does not (decision 6).
 *
 * ## Windows
 *
 * Each call bar is played inside one **position window**: five frets, `window` to `window + 4`, a span of four - what
 * a hand covers without stretching. Window 0 takes the open strings. Within a bar, a dynamic-programming pass picks a
 * string and fret for every note so the hand moves as little as it can: each string crossed costs 1 and each fret
 * moved 0.5. Across the exercise's four call bars a second pass picks the windows, charging 3 per fret the hand shifts
 * between bars and 0.25 per fret up the neck, so an exercise stays in one position when it can and sits low when
 * several positions would do.
 *
 * ## Sweeps
 *
 * When `sweep` is set (the `arpeggioOnTop` family on guitar), every note within a bar must be on the string next to
 * the one before: a rising note on the next higher string, a falling one on the next lower, a repeated pitch on the
 * same string. That is what one note per string means, and what lets a sweep be picked in one motion.
 *
 * Ties go to the first candidate considered - lower windows, then lower-numbered strings - so the same notes always
 * finger the same way.
 */

/** The frets a window spans above its lowest: five frets in all. */
export const WINDOW_SPAN = 4;

const STRING_COST = 1;
const FRET_COST = 0.5;
const SHIFT_COST = 3;
const HEIGHT_COST = 0.25;

/** A string (1 is the highest) and a fret. */
export interface FretPosition {
  string: number;
  fret: number;
}

/** One call bar, fingered. */
export interface FingeredBar {
  /** The window's lowest fret. */
  window: number;
  /** One position per note, in order. */
  positions: FretPosition[];
}

/**
 * The fingering of an exercise's call bars (MIDI notes, one list per bar), or null when some bar fits no window on
 * this tuning. `tuning` is open-string MIDI, string 1 first.
 */
export function exerciseFingeringOf(
  tuning: readonly number[],
  bars: readonly (readonly number[])[],
  sweep: boolean
): FingeredBar[] | null {
  const options = bars.map(midis => windowOptionsOf(tuning, midis, sweep));
  if (options.some(barOptions => barOptions.length === 0)) return null;

  interface Route {
    total: number;
    bars: FingeredBar[];
  }
  let routes: Route[] = options[0].map(option => ({
    total: option.cost + HEIGHT_COST * option.bar.window,
    bars: [option.bar]
  }));
  for (const barOptions of options.slice(1)) {
    routes = barOptions.map(option => {
      let best: Route | null = null;
      for (const route of routes) {
        const previous = route.bars[route.bars.length - 1].window;
        const total =
          route.total + option.cost + HEIGHT_COST * option.bar.window + SHIFT_COST * Math.abs(option.bar.window - previous);
        if (best === null || total < best.total) best = { total, bars: [...route.bars, option.bar] };
      }
      // `routes` is never empty here: the first bar's options were checked above.
      return best as Route;
    });
  }
  return routes.reduce((best, route) => (route.total < best.total ? route : best)).bars;
}

interface WindowOption {
  cost: number;
  bar: FingeredBar;
}

/** Every window a bar can be played in, each with its cheapest fingering. */
function windowOptionsOf(tuning: readonly number[], midis: readonly number[], sweep: boolean): WindowOption[] {
  const options: WindowOption[] = [];
  for (let window = 0; window <= MAX_FRET - WINDOW_SPAN; window++) {
    const fingered = barFingeringOf(tuning, midis, sweep, window);
    if (fingered) options.push({ cost: fingered.cost, bar: { window, positions: fingered.positions } });
  }
  return options;
}

interface Path {
  cost: number;
  positions: FretPosition[];
}

/** The cheapest fingering of a bar inside one window, or null when a note has no place there. */
function barFingeringOf(
  tuning: readonly number[],
  midis: readonly number[],
  sweep: boolean,
  window: number
): Path | null {
  const candidates = midis.map(midi =>
    tuning
      .map((open, index) => ({ string: index + 1, fret: midi - open }))
      .filter(position => position.fret >= window && position.fret <= window + WINDOW_SPAN)
  );
  if (candidates.some(list => list.length === 0)) return null;

  let paths: Path[] = candidates[0].map(position => ({ cost: 0, positions: [position] }));
  for (let index = 1; index < midis.length; index++) {
    const direction = Math.sign(midis[index] - midis[index - 1]);
    paths = candidates[index]
      .map(position => {
        let best: Path | null = null;
        for (const path of paths) {
          const last = path.positions[path.positions.length - 1];
          if (sweep && position.string !== last.string - direction) continue;
          const cost = path.cost + STRING_COST * Math.abs(position.string - last.string) + FRET_COST * Math.abs(position.fret - last.fret);
          if (best === null || cost < best.cost) best = { cost, positions: [...path.positions, position] };
        }
        return best;
      })
      .filter((path): path is Path => path !== null);
    if (paths.length === 0) return null;
  }
  return paths.reduce((best, path) => (path.cost < best.cost ? path : best));
}
```

**Step 4: Run it to see it pass**

Expected: `TOTAL: 6 SUCCESS`.

**Step 5: Commit**

```bash
git add client/src/app/services/workout-fingering.ts client/src/app/services/workout-fingering.spec.ts
git commit -m "feat: Finger the Mode Workout in five-fret windows, sweeps one note per string"
```

---

### Task 6: The workout

**Files:**
- Create: `client/src/app/services/mode-workout.ts`
- Test: `client/src/app/services/mode-workout.spec.ts`

The worked example is A Lydian on guitar. The ♯4 is D♯, placed at D♯4 (MIDI 63), the octave nearest the guitar's
centre (D4, 62).
- **Over A** (A C♯ E), the first exercise's cell is D♯ C♯ D♯ and then the nearest chord tone, E: MIDI 63 61 63 64.
- **Over B** (B D♯ F♯), the nearest chord tone that isn't D♯ is F♯: 63 61 63 66.
- **Over G♯m**, the intervals are measured from G♯, so D♯ is its 5th and B its ♭3.

The last `describe` builds all 21 modes × 12 keys × 2 instruments and checks each property the design's testing section
lists. It runs in a few seconds.

**Step 1: Write the failing spec**

```typescript
import { BeatDoc } from '../models/composer.model';
import { ModeWorkout, WorkoutInstrument } from '../models/mode-workout.model';
import { modeWorkout } from './mode-workout';
import { MODE_WORKOUTS } from './mode-workout.data';
import { workoutInputsOf, workoutScalesOf } from './mode-workout.spec-helper';
import { CHARACTERISTIC_FAMILIES } from './workout-families';
import { WINDOW_SPAN } from './workout-fingering';
import { barRhythmOf } from './workout-rhythm';

describe('modeWorkout', () => {
  const A = 9;
  const build = (modeId: string, tonic: number, instrument: WorkoutInstrument): ModeWorkout =>
    modeWorkout(workoutInputsOf(modeId, tonic, instrument), workoutScalesOf(modeId, tonic));

  describe('A Lydian on guitar', () => {
    const workout = build('lydian', A, 'guitar');
    const first = workout.exercises[0];

    it('names the characteristic note', () => {
      expect(workout.characteristic).toEqual({ interval: 6, label: '♯4' });
    });

    it('opens with the ♯4 resolving, in quarter notes', () => {
      expect(first.family).toBe('resolve');
      expect(first.title).toBe('♯4 and where it resolves');
      expect(first.rhythm).toBe('quarter');
      expect(first.replaces).toBeNull();
      expect(first.notice).toBeNull();
    });

    it('plays D♯ over A as a ♯4 that the chord lacks, and resolves it to the fifth', () => {
      const call = first.calls[0];
      expect(call.map(note => note.midi)).toEqual([63, 61, 63, 64]);
      expect(call.map(note => note.name)).toEqual(['D♯', 'C♯', 'D♯', 'E']);
      expect(call.map(note => note.interval)).toEqual(['♯4', '3', '♯4', '5']);
      expect(call.map(note => note.role)).toEqual(['modeTone', 'chordTone', 'modeTone', 'chordTone']);
      expect(call.map(note => note.characteristic)).toEqual(['over', null, 'over', null]);
    });

    it('hears the same D♯ as the third of B, inside the chord', () => {
      const call = first.calls[1];
      expect(call.map(note => note.midi)).toEqual([63, 61, 63, 66]);
      expect(call.map(note => note.interval)).toEqual(['3', '2', '3', '5']);
      expect(call[0].characteristic).toBe('inside');
      expect(call[0].role).toBe('chordTone');
    });

    it('spells G♯ minor\'s notes from its root', () => {
      expect(first.calls[3].map(note => note.interval)).toEqual(['5', '4', '5', '♭3']);
    });

    it('alternates the pick, starting down', () => {
      expect(first.calls[0].map(note => note.pick)).toEqual(['down', 'up', 'down', 'up']);
    });

    it('builds every exercise from its own family: Lydian needs no stand-in', () => {
      expect(workout.exercises.map(exercise => exercise.family)).toEqual([
        'resolve',
        'descend',
        'holdingTriad',
        'triadPairs',
        'arpeggioOnTop',
        'seventhArpeggios',
        'pentatonicPlus',
        'substitutePentatonic',
        'enclosure',
        'triadPairs'
      ]);
      expect(workout.exercises.slice(0, 9).every(exercise => exercise.replaces === null)).toBeTrue();
    });

    it('titles the exercises from the mode\'s own notes', () => {
      expect(workout.exercises[2].title).toBe('The B triad over A');
      expect(workout.exercises[4].title).toBe('Sweep: ♯4 on top');
      expect(workout.exercises[7].title).toBe('B major pentatonic over A');
    });

    it('marks the finale as standing in until it is written', () => {
      const finale = workout.exercises[9];
      expect(finale.title).toBe('Finale: triad pairs in sextuplets');
      expect(finale.rhythm).toBe('sextuplet');
      expect(finale.notice).toContain('still to come');
    });
  });

  describe('the score', () => {
    const workout = build('lydian', A, 'guitar');
    const [exerciseTrack, chordsTrack] = workout.score.tracks;
    const exerciseBars = exerciseTrack.staves[0].bars;
    const beatsOf = (barIndex: number): BeatDoc[] => exerciseBars[barIndex].voices[0].beats;

    it('is 170 bars of 4/4: ten exercises of a lead-in and sixteen', () => {
      expect(workout.score.masterBars.length).toBe(170);
      expect(workout.score.masterBars[0].timeSignature).toEqual({ numerator: 4, denominator: 4, isCommon: false });
      expect(exerciseBars.length).toBe(170);
      expect(chordsTrack.staves[0].bars.length).toBe(170);
      expect(workout.score.tempo).toBe(100);
    });

    it('marks each exercise\'s lead-in with its number and title', () => {
      workout.exercises.forEach((exercise, index) => {
        expect(exercise.leadInBar).toBe(index * 17);
        expect(workout.score.masterBars[exercise.leadInBar].section).toEqual({
          marker: `${exercise.number}`,
          text: exercise.title
        });
      });
    });

    it('rests on the lead-in and every response, and plays on every call', () => {
      for (const exercise of workout.exercises) {
        expect(beatsOf(exercise.leadInBar).every(beat => beat.isRest)).toBeTrue();
        expect(chordsTrack.staves[0].bars[exercise.leadInBar].voices[0].beats.every(beat => beat.isRest)).toBeTrue();
        for (const bar of exercise.bars) {
          const beats = beatsOf(bar.barIndex);
          if (bar.turn === 'response') expect(beats.every(beat => beat.isRest)).toBeTrue();
          else expect(beats.every(beat => !beat.isRest)).toBeTrue();
        }
      }
    });

    it('writes each call note as tab, with its name and interval under it and its pick stroke', () => {
      const exercise = workout.exercises[0];
      const beats = beatsOf(exercise.bars[0].barIndex);
      expect(beats.map(beat => beat.lyrics)).toEqual(['D♯ ♯4', 'C♯ 3', 'D♯ ♯4', 'E 5']);
      expect(beats.map(beat => beat.notes[0].pitch)).toEqual(
        exercise.calls[0].map(note => ({ kind: 'fretted', string: note.string, fret: note.fret }))
      );
      expect(beats.map(beat => beat.effects.pickStroke)).toEqual(['down', 'up', 'down', 'up']);
    });

    it('is tab on the tuning it was given', () => {
      const staff = exerciseTrack.staves[0];
      expect(staff.tuning).toEqual([64, 59, 55, 50, 45, 40]);
      expect(staff.showTablature).toBeTrue();
      expect(exerciseTrack.id).toBe('workout-exercise');
      expect(chordsTrack.id).toBe('workout-chords');
    });
  });

  describe('on bass', () => {
    const workout = build('lydian', A, 'bass');

    it('writes in the bass clef, on the bass\'s strings, without pick strokes', () => {
      const staff = workout.score.tracks[0].staves[0];
      expect(staff.tuning).toEqual([43, 38, 33, 28]);
      expect(staff.bars[0].clef).toBe('f4');
      expect(workout.exercises.every(exercise => exercise.calls.flat().every(note => note.pick === 'none'))).toBeTrue();
    });

    it('calls the arpeggio an arpeggio, not a sweep', () => {
      expect(workout.exercises[4].title).toBe('Arpeggio: ♯4 on top');
    });
  });

  describe('stand-ins', () => {
    it('replaces the substitute pentatonic in harmonic minor with the nearest family at another rhythm', () => {
      const eighth = build('harmonicMinorMode1', A, 'guitar').exercises[7];
      expect(eighth.replaces).toBe('substitutePentatonic');
      expect(eighth.family).toBe('seventhArpeggios');
      expect(eighth.rhythm).toBe('sixteenth');
      expect(eighth.notice).toContain('no pentatonic inside the mode holds the characteristic note');
    });

    it('never puts the same family in at the same rhythm twice', () => {
      for (const entry of MODE_WORKOUTS) {
        for (const instrument of ['guitar', 'bass'] as const) {
          const exercises = build(entry.modeId, A, instrument).exercises;
          const pairs = exercises.map(exercise => `${exercise.family}@${exercise.rhythm}`);
          expect(new Set(pairs).size).withContext(`${entry.modeId} on ${instrument}`).toBe(pairs.length);
        }
      }
    });
  });

  it('builds the same workout from the same inputs', () => {
    expect(build('dorian', 2, 'guitar')).toEqual(build('dorian', 2, 'guitar'));
  });

  describe('every mode, key and instrument', () => {
    for (const entry of MODE_WORKOUTS) {
      it(`${entry.modeId}: stays in the mode, holds the characteristic note, and fits the hand`, () => {
        for (let tonic = 0; tonic < 12; tonic++) {
          for (const instrument of ['guitar', 'bass'] as const) {
            const where = `${entry.modeId} on ${tonic}, ${instrument}`;
            const inputs = workoutInputsOf(entry.modeId, tonic, instrument);
            const scales = workoutScalesOf(entry.modeId, tonic);
            const workout = modeWorkout(inputs, scales);

            expect(workout.exercises.length).withContext(where).toBe(10);
            for (const exercise of workout.exercises) {
              const context = `${where}, exercise ${exercise.number} (${exercise.family})`;
              const { notesPerBar } = barRhythmOf(exercise.rhythm);
              const sweep = exercise.family === 'arpeggioOnTop' && instrument === 'guitar';
              if (exercise.replaces !== null) expect(exercise.notice).withContext(context).not.toBeNull();
              expect(exercise.bars.length).withContext(context).toBe(16);
              expect(exercise.calls.length).withContext(context).toBe(4);

              exercise.calls.forEach((call, chordIndex) => {
                expect(call.length).withContext(context).toBe(notesPerBar);
                // In the mode.
                for (const note of call) {
                  expect(scales.mode).withContext(context).toContain((((note.midi - tonic) % 12) + 12) % 12);
                  expect(inputs.tuning[note.string - 1] + note.fret).withContext(context).toBe(note.midi);
                }
                // The characteristic note, where the family promises it.
                if (CHARACTERISTIC_FAMILIES.has(exercise.family)) {
                  expect(call.some(note => note.characteristic !== null)).withContext(context).toBeTrue();
                }
                // One position: every fret inside the bar's window.
                const window = exercise.windows[chordIndex];
                for (const note of call) {
                  expect(note.fret).withContext(context).toBeGreaterThanOrEqual(window);
                  expect(note.fret).withContext(context).toBeLessThanOrEqual(window + WINDOW_SPAN);
                }
                // A sweep is one note per string.
                if (sweep) {
                  for (let index = 1; index < call.length; index++) {
                    const step = Math.sign(call[index].midi - call[index - 1].midi);
                    expect(call[index].string).withContext(context).toBe(call[index - 1].string - step);
                  }
                }
              });
            }
          }
        }
      });
    }
  });
});
```

**Step 2: Run it to see it fail**

Run: `npx ng test --watch=false --browsers=ChromeHeadless --include=src/app/services/mode-workout.spec.ts`
Expected: a compile error, `Cannot find module './mode-workout'`.

**Step 3: Write `mode-workout.ts`**

```typescript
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
  LoopChord,
  ModeWorkout,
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
import { FingeredBar, exerciseFingeringOf } from './workout-fingering';
import { EXERCISE_RHYTHMS, barRhythmOf } from './workout-rhythm';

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
 * twice, and one that has already stood in. Exercise 10's written finale arrives in W3; until then triad pairs in
 * sextuplets stand in for it.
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

/** What the list calls a family when it has to explain a stand-in. */
export const FAMILY_NAMES: Readonly<Record<WorkoutFamily, string>> = {
  resolve: 'Resolving the characteristic note',
  descend: 'Descending through it',
  holdingTriad: 'The triad that holds it',
  triadPairs: 'Triad pairs',
  arpeggioOnTop: 'The arpeggio with it on top',
  seventhArpeggios: 'Seventh arpeggios',
  pentatonicPlus: 'The pentatonic plus it',
  substitutePentatonic: 'A substitute pentatonic',
  enclosure: 'Enclosing it'
};

/** What stands in for exercise 10 until the mode's written finale lands (W3). */
const FINALE_STAND_IN: WorkoutFamily = 'triadPairs';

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
}

interface LoopContext {
  degree: ChordDegree;
  /** Relative to the tonic, 0-11. */
  pitchClasses: number[];
  root: SpelledNote;
}

/** An exercise's notes before they are written: MIDI per call bar, and where each is fingered. */
interface BuiltLines {
  bars: number[][];
  fingering: FingeredBar[];
}

/** The workout for a mode, key, loop and instrument. Throws when the mode does not have exactly one characteristic note. */
export function modeWorkout(inputs: WorkoutInputs, scales: WorkoutScales): ModeWorkout {
  const context = workoutContextOf(inputs, scales);
  const exercises: WorkoutExercise[] = [];
  const exerciseBars: BarDoc[][] = [];
  const standIns = new Set<WorkoutFamily>();

  for (let index = 0; index < EXERCISE_RHYTHMS.length; index++) {
    const rhythm = EXERCISE_RHYTHMS[index];
    const isFinale = index === WORKOUT_FAMILIES.length;
    const slotFamily = isFinale ? FINALE_STAND_IN : WORKOUT_FAMILIES[index];

    let family = slotFamily;
    let replaces: WorkoutFamily | null = null;
    let notice: string | null = isFinale
      ? `The written finale for ${scales.modeName} is still to come; triad pairs in sextuplets stand in.`
      : null;
    let built = linesOf(context, family, rhythm);

    if (typeof built === 'string') {
      const reason = built;
      const standIn = standInFor(context, index, rhythm, standIns);
      family = standIn.family;
      built = standIn.lines;
      replaces = slotFamily;
      standIns.add(family);
      notice = `${FAMILY_NAMES[slotFamily]} has no form here: ${reason}. ${FAMILY_NAMES[family]} stands in, at this exercise's rhythm.`;
    }

    const leadInBar = index * EXERCISE_BARS;
    const calls = callNotesOf(context, built, family === 'arpeggioOnTop');
    exercises.push({
      number: index + 1,
      family,
      replaces,
      title: isFinale && replaces === null ? 'Finale: triad pairs in sextuplets' : titleOf(context, family),
      rhythm,
      notice,
      leadInBar,
      bars: workoutBarsOf(leadInBar),
      calls,
      windows: built.fingering.map(bar => bar.window)
    });
    exerciseBars.push(exerciseBarsOf(calls, rhythm));
  }

  return {
    score: scoreOf(context, exercises, exerciseBars),
    exercises,
    characteristic: { interval: context.characteristic, label: context.characteristicLabel }
  };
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
    chords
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
    if (fingering) return { bars, fingering };
  }
  return 'it cannot be fingered in one position on this tuning';
}

/** The nearest earlier family that builds at this rhythm, is not already at this rhythm, and has not stood in. */
function standInFor(
  context: WorkoutContext,
  index: number,
  rhythm: RhythmLevel,
  standIns: ReadonlySet<WorkoutFamily>
): { family: WorkoutFamily; lines: BuiltLines } {
  for (let earlier = Math.min(index, WORKOUT_FAMILIES.length) - 1; earlier >= 0; earlier--) {
    const family = WORKOUT_FAMILIES[earlier];
    if (EXERCISE_RHYTHMS[earlier] === rhythm || standIns.has(family)) continue;
    const lines = linesOf(context, family, rhythm);
    if (typeof lines !== 'string') return { family, lines };
  }
  throw new Error(`No family can stand in for exercise ${index + 1} of ${context.scales.modeName}`);
}

/** Every call note, labelled, fingered and picked. */
function callNotesOf(context: WorkoutContext, built: BuiltLines, sweep: boolean): WorkoutNote[][] {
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

function titleOf(context: WorkoutContext, family: WorkoutFamily): string {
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
function exerciseBarsOf(calls: readonly WorkoutNote[][], rhythm: RhythmLevel): BarDoc[] {
  const { duration, tuplet } = barRhythmOf(rhythm);
  const bars: BarDoc[] = [];
  for (const call of calls) {
    const beats: BeatDoc[] = call.map(note => ({
      duration,
      dots: 0,
      tuplet: tuplet ? { ...tuplet } : null,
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
      lyrics: `${note.name} ${note.interval}`,
      text: null,
      effects: { ...createDefaultBeatEffects(), pickStroke: note.pick }
    }));
    bars.push(barOf(beats));
    for (let response = 1; response < BARS_PER_CHORD; response++) bars.push(restBarOf());
  }
  return bars;
}

function scoreOf(context: WorkoutContext, exercises: readonly WorkoutExercise[], exerciseBars: readonly BarDoc[][]): ScoreDoc {
  const { inputs, scales } = context;
  const projection = progressionToScore(loopProgressionOf(context), PROGRESSION_FINEST_DIVISION, scales.mode).doc;
  const chordTrack = projection.tracks[0];
  const chordStaff = chordTrack.staves[0];
  const keySignature = chordStaff.bars[0].keySignature;
  const exerciseClef = inputs.instrument === 'guitar' ? 'g2' : 'f4';

  const exerciseStaffBars: BarDoc[] = [];
  const chordStaffBars: BarDoc[] = [];
  const masterBars: MasterBarDoc[] = [];
  exercises.forEach((exercise, index) => {
    exerciseStaffBars.push(restBarOf(), ...exerciseBars[index]);
    chordStaffBars.push(restBarOf(), ...structuredClone(chordStaff.bars));
    for (let bar = 0; bar < EXERCISE_BARS; bar++) {
      masterBars.push({
        ...createDefaultMasterBar(),
        timeSignature: masterBars.length === 0 ? { ...FOUR_FOUR } : null,
        section: bar === 0 ? { marker: `${exercise.number}`, text: exercise.title } : null
      });
    }
  });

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
    title: `${scales.modeName} workout`,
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
```

**Step 4: Run it to see it pass**

Expected: `TOTAL: 40 SUCCESS`.

If a property in the last `describe` fails, the `withContext` names the mode, key, instrument and exercise. Rebuild that
case on its own before changing anything.

**Step 5: Commit**

```bash
git add client/src/app/services/mode-workout.ts client/src/app/services/mode-workout.spec.ts
git commit -m "feat: Build a Mode Workout - ten exercises as one score, with stand-ins, labels and pick strokes"
```

---

### Task 7: The whole suite and the type-checks

**Step 1:** `npx tsc -p tsconfig.app.json --noEmit`, then `npx tsc -p tsconfig.spec.json --noEmit`. Expected: no output
from either.

**Step 2:** Run every spec. Expected: `TOTAL: 4645 SUCCESS`, the baseline's 4,484 plus this plan's 161.

**Step 3:** `npx ng build --configuration development`. Expected: it builds. Nothing imports the new modules yet, so
this only confirms the build is untouched.

Nothing to commit unless a step found something.

---

### Task 8: Hand check - hear every loop

The specs prove the loops' theory, not how they sound. Each one needs a listen before W1 is called done (design,
Part 5). There is no workout page until W2, so use the progression page.

**Step 1:** `npm start` from `client/`, then open the Progression page.

**Step 2:** For each of the 21 modes, set the key to A in that mode, place its four chords as degrees from
`mode-workout.data.ts` (degree 0 is I, so `triads(0, 1, 0, 6)` is I - II - I - vii), and play the loop.

**Step 3:** Note any loop that doesn't make the mode's colour obvious, or sounds wrong rather than strange. A Locrian
or Ultra Locrian loop is supposed to sound unstable; a Mixolydian one shouldn't.

**Step 4:** If a loop changes, edit `mode-workout.data.ts`, rerun `mode-workout.data.spec.ts` and `mode-workout.spec.ts`
(the stand-in table above can move), bump `MODE_WORKOUT_GENERATOR_VERSION` only if this branch has already reached
`main`, and commit as `fix: Revoice the <mode> workout's loop`.

**Step 5:** Record the result in Task 9: each loop heard and kept, or changed and why. A check that wasn't performed is
recorded as not performed, never as passed.

---

### Task 9: Record W1 in the design, and land it

**Files:**
- Modify: `docs/plans/2026-12-01-mode-workout-design.md`

**Step 1:** Set the design's **Status** line to: W1 implemented to this plan, and on `main` since the date it lands; W2-W5
designed, not planned.

**Step 2:** Add a section at the end, `## What building W1 corrected`, containing:
- this plan's six refinements, each in a sentence
- the stand-in table
- Task 8's ear-check result

Also correct Part 1's fingering paragraph, which says one window per exercise: it is one window per call bar, with a
shift penalty.

**Step 3:** Commit:

```bash
git add docs/plans/2026-12-01-mode-workout-design.md
git commit -m "docs: Record Mode Workout W1 - what shipped and what building it corrected"
```

**Step 4:** Land it the way this project does: rebase onto `origin/main` if it has moved, rerun the whole suite, then
`git push origin HEAD:main`. No pull request.
