# Mode Workout W3: the finales — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Exercise 10 of every mode becomes a hand-written finale - four bars of runs that land, one per loop chord,
built from the workout's own ideas - in place of the generated stand-in W1 and W2 shipped.

**Architecture:** Each mode's entry in `mode-workout.data.ts` gains a `finale`: a title and four bars written as short
lines of note values and scale degrees (`6: 1 2 3 5 4 3 | 6: 5 6 7 8 7 6 | 2: 5 3 | 1: 4`). A pure reader,
`finaleBarOf`, turns a line into scale steps and note values and refuses one that does not fill 4/4. The generator
plays the finale as exercise 10 over the shipped loop, places it in the instrument's register and fingers it like any
exercise; over an edited loop, triad pairs in sextuplets stand in, as they did before W3. Every note now carries its own
written value, so a bar can mix sextuplets with a held quarter.

**Tech Stack:** TypeScript 5.9 strict, pure modules, Jasmine/Karma. No new components: the W2 page shows the finale as
it shows any exercise.

**Design:** `docs/plans/2026-12-01-mode-workout-design.md`, Part 1 ("The finale") and Part 5 (W3). W1 and W2 are on
main since 2026-12-01 (2e46673).

**Proven first.** Every task below was run in the worktree before this plan was written, from a clean tree, in order:
each spec failed first, then passed, and was committed. The full suite then passed - **4,782 specs** - the production
build was clean, and exercise 10 was checked in the browser (Task 5 lists what). The code here is that code.

---

## Decisions

Two were the user's (2026-12-01):

| Question | Decision |
|---|---|
| How should a finale bar move? | **Runs with landings.** Each bar mixes sextuplet runs with longer notes, so the phrase breathes and lands - often on the characteristic note, held over its chord. About 12-18 notes a bar. |
| What should a finale draw on? | **The workout's ideas, combined.** Each bar takes something from the exercises before it - a run with an enclosure, a triad-pair run, a descent through the note, an arpeggio with the note on top - and resolves the characteristic note. |

The rest were settled while proving the code:

- **A finale is written as text, in scale degrees.** One line per bar: groups split by `|`, each a value and its
  degrees. Values: `6` sextuplets, `4` sixteenths, `3` triplet eighths, `2` eighths, `1` quarters, `h` halves; a
  group holds whole beats of its value. Degrees count from 1 and **run on through the octaves** - 8 is the tonic an
  octave up, 0 the seventh below - so one line fits any key and both instruments. The reader is strict: a short bar,
  a ragged group or a stray character throws, quoting the bar.
- **The generator chooses the register,** as it does for a family: the octave whose average pitch is nearest the
  instrument's centre (D4 guitar, A2 bass), then an octave down, then up, until every bar fingers in a five-fret
  window. The writer never picks an octave.
- **Every note keeps its own value** (`NoteValue`). Generated bars spell their level out note by note
  (`barValuesOf`); the finale's come from its lines. `callBarOf` writes whatever it is given.
- **`ExerciseKind = WorkoutFamily | 'finale'`** types an exercise's `family` and `replaces`. `'finale'` does not join
  `WorkoutFamily`: `familyCellOf` switches over the families, and a finale has no cell.
- **Over an edited loop the finale stands down** with the notice "The finale has no form here: it is written for the
  shipped loop. Triad pairs stands in, at this exercise's rhythm." - the same notice shape as every stand-in, and the
  list marks it `*`. Triad pairs in sextuplets are tried first (what stood in before W3), then the nearest earlier
  family.
- **Picks alternate, starting down,** through a finale bar; a held note takes the next stroke. No finale bar sweeps.
- **`sameLoopChord` moves to `mode-workout.data.ts`.** The generator needs it to tell the shipped loop from an edited
  one, and the generator must not import the page module.
- **`MODE_WORKOUT_GENERATOR_VERSION` goes to 2**: exercise 10 changes for every input.
- **The rules a finale is held to** (`mode-workout.data.spec.ts`): one bar of 4/4 per loop chord; 12-18 notes a bar;
  the characteristic note in every bar; every held note (quarter or half) a tone of that bar's chord or the
  characteristic note; every bar within nine scale steps, which one bass position reaches. And in
  `mode-workout.spec.ts`: every mode, in all 12 keys, on guitar and bass, plays its finale - no stand-in on the
  shipped loop.
- **The 21 finales were drafted to one shape and then written mode by mode** - bar 1 runs over the tonic and lands on
  the characteristic note or beside it; bar 2 is a triad-pair run over the second chord; bar 3 comes down through the
  note; bar 4 arpeggiates the last chord with the note at or near its top. They pass every rule above. **None has been
  heard yet**: Task 6 is the ear check, and it is the user's.

## Corrections to the design (Task 7 writes them in)

1. Part 1 sketched the finale as "scale degrees, octaves and rhythms". Octaves are written into the degrees (8, 0,
   -1) and the register is the generator's, so no finale carries an octave of its own.
2. An exercise's kind is `ExerciseKind`, the families plus `'finale'`, rather than a tenth family.
3. Every note carries its own value; a rhythm level is no longer the only way a bar is written.

---

## Before you start

- Work in a worktree on a `feature/mode-workout-w3` branch from `origin/main`, and run `npm ci` in `client/` there.
  `npm ci` rewrites `client/yarn.lock`: restore it (`git checkout -- client/yarn.lock`) and never commit it.
- Focused specs: `cd client; npx ng test --watch=false --browsers=ChromeHeadless --include="<spec path>"`.
- Type-check specs: `cd client; npx tsc -p tsconfig.spec.json --noEmit`; the app: `npx tsc -p tsconfig.app.json --noEmit`.
- The repo's conventions apply: pure modules named for what they return, nothing over 1,000 lines, interval arrays
  never edited. `mode-workout.ts` is 631 lines after Task 4.

---

### Task 1: Give every note its own value

A generated bar is one rhythm level all through; a finale bar is not. `NoteValue` is one note's written value, and
`BarRhythm` becomes a `NoteValue` with a count. `barValuesOf` spells a level out note by note - each note with its own
tuplet object, so writing one beat can never move another.

**Files:**
- Modify: `client/src/app/models/mode-workout.model.ts` (`NoteValue`; `BarRhythm` extends it)
- Modify: `client/src/app/services/workout-rhythm.ts`
- Test: `client/src/app/services/workout-rhythm.spec.ts`

**Step 1: Write the failing test**

```diff
diff --git a/client/src/app/services/workout-rhythm.spec.ts b/client/src/app/services/workout-rhythm.spec.ts
index 1dd9110..592043e 100644
--- a/client/src/app/services/workout-rhythm.spec.ts
+++ b/client/src/app/services/workout-rhythm.spec.ts
@@ -1,5 +1,5 @@
 import { RhythmLevel } from '../models/mode-workout.model';
-import { EXERCISE_RHYTHMS, barRhythmOf } from './workout-rhythm';
+import { EXERCISE_RHYTHMS, barRhythmOf, barValuesOf } from './workout-rhythm';
 
 describe('workout-rhythm', () => {
   const levels: readonly RhythmLevel[] = ['quarter', 'eighth', 'triplet', 'sixteenth', 'sextuplet'];
@@ -12,6 +12,14 @@ describe('workout-rhythm', () => {
     });
   }
 
+  it('spells a level out note by note, each note with its own tuplet', () => {
+    const values = barValuesOf('triplet');
+    expect(values.length).toBe(12);
+    expect(values.every(value => value.duration === 8 && value.tuplet?.numerator === 3 && value.tuplet.denominator === 2)).toBeTrue();
+    expect(values[0].tuplet).not.toBe(values[1].tuplet);
+    expect(barValuesOf('quarter')).toEqual([1, 2, 3, 4].map(() => ({ duration: 4, tuplet: null })));
+  });
+
   it('gets busier through the ten exercises and ends on sextuplets', () => {
     expect(EXERCISE_RHYTHMS.length).toBe(10);
     const counts = EXERCISE_RHYTHMS.map(level => barRhythmOf(level).notesPerBar);
```

**Step 2: Run it to see it fail**

```powershell
cd client; npx ng test --watch=false --browsers=ChromeHeadless --include="src/app/services/workout-rhythm.spec.ts"
```

Expected: compile error - `barValuesOf` is not exported.

**Step 3: Implement**

```diff
diff --git a/client/src/app/models/mode-workout.model.ts b/client/src/app/models/mode-workout.model.ts
index d5ccfe9..dfde104 100644
--- a/client/src/app/models/mode-workout.model.ts
+++ b/client/src/app/models/mode-workout.model.ts
@@ -80,13 +80,17 @@ export type WorkoutFamily =
 /** How busy a bar is. The tempo stays put; the rhythm level is what climbs. */
 export type RhythmLevel = 'quarter' | 'eighth' | 'triplet' | 'sixteenth' | 'sextuplet';
 
-/** A rhythm level as a bar of 4/4 writes it: so many notes, each of this value, in this tuplet. */
-export interface BarRhythm {
-  notesPerBar: number;
+/** One note's written value: a duration, in a tuplet or not. */
+export interface NoteValue {
   duration: DurationValue;
   tuplet: Tuplet | null;
 }
 
+/** A rhythm level as a bar of 4/4 writes it: so many notes, each of this value. */
+export interface BarRhythm extends NoteValue {
+  notesPerBar: number;
+}
+
 /** Where a note sits against the chord under it: what colours it (W2). */
 export type NoteRole = 'root' | 'chordTone' | 'modeTone';
 
```

```diff
diff --git a/client/src/app/services/workout-rhythm.ts b/client/src/app/services/workout-rhythm.ts
index e1a20dd..7f79ad1 100644
--- a/client/src/app/services/workout-rhythm.ts
+++ b/client/src/app/services/workout-rhythm.ts
@@ -1,4 +1,4 @@
-import { BarRhythm, RhythmLevel } from '../models/mode-workout.model';
+import { BarRhythm, NoteValue, RhythmLevel } from '../models/mode-workout.model';
 
 /**
  * How busy each exercise's call bars are (design, Part 1): the tempo stays where it is set and the rhythm climbs,
@@ -34,3 +34,9 @@ const BAR_RHYTHMS: Readonly<Record<RhythmLevel, BarRhythm>> = {
 export function barRhythmOf(level: RhythmLevel): BarRhythm {
   return BAR_RHYTHMS[level];
 }
+
+/** A bar of a rhythm level, note by note: what a generated call bar writes. */
+export function barValuesOf(level: RhythmLevel): NoteValue[] {
+  const { notesPerBar, duration, tuplet } = BAR_RHYTHMS[level];
+  return Array.from({ length: notesPerBar }, () => ({ duration, tuplet: tuplet ? { ...tuplet } : null }));
+}
```

**Step 4: Run it to see it pass** - the same command; 7 specs pass.

**Step 5: Commit**

```powershell
cd client; git add src/app/models/mode-workout.model.ts src/app/services/workout-rhythm.ts src/app/services/workout-rhythm.spec.ts
```

Commit message (never stage `client/yarn.lock`):

```
feat: Give each Mode Workout note its own written value

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

---

### Task 2: Read a finale bar

`finaleBarOf` reads one written bar into scale steps (degree − 1) and note values. The beat-based values reuse
`barRhythmOf`, so a sextuplet in a finale is written exactly as one in exercise 10's stand-in; `h` is the one value no
rhythm level has. It throws - quoting the bar - on anything it cannot read, and on a bar that does not fill 4/4.

**Files:**
- Create: `client/src/app/services/workout-finale.ts`
- Test: `client/src/app/services/workout-finale.spec.ts`

**Step 1: Write the failing test**

```typescript
// src/app/services/workout-finale.spec.ts
import { NoteValue } from '../models/mode-workout.model';
import { finaleBarOf } from './workout-finale';

describe('finaleBarOf', () => {
  const sextuplet: NoteValue = { duration: 16, tuplet: { numerator: 6, denominator: 4 } };

  it('reads each group into a step per degree, at its value', () => {
    const bar = finaleBarOf('6: 1 2 3 5 4 3 | 6: 5 6 7 8 7 6 | 2: 5 3 | 1: 4');
    expect(bar.steps).toEqual([0, 1, 2, 4, 3, 2, 4, 5, 6, 7, 6, 5, 4, 2, 3]);
    expect(bar.values.slice(0, 12)).toEqual(Array.from({ length: 12 }, () => sextuplet));
    expect(bar.values.slice(12, 14)).toEqual([
      { duration: 8, tuplet: null },
      { duration: 8, tuplet: null }
    ]);
    expect(bar.values[14]).toEqual({ duration: 4, tuplet: null });
  });

  it('runs degrees on through the octaves: 8 is the tonic up, 0 the seventh below, -1 the sixth', () => {
    expect(finaleBarOf('4: 8 9 0 -1 | h: 1 | 1: 15').steps).toEqual([7, 8, -1, -2, 0, 14]);
  });

  it('writes triplets and sixteenths, and holds a half note for two beats', () => {
    const bar = finaleBarOf('3: 1 2 3 | 4: 4 5 6 7 | h: 8');
    expect(bar.values[0]).toEqual({ duration: 8, tuplet: { numerator: 3, denominator: 2 } });
    expect(bar.values[3]).toEqual({ duration: 16, tuplet: null });
    expect(bar.values[7]).toEqual({ duration: 2, tuplet: null });
  });

  it('takes two beats of a value in one group', () => {
    expect(finaleBarOf('6: 1 2 3 4 5 6 7 8 9 8 7 6 | h: 5').steps.length).toBe(13);
  });

  it('gives each note its own tuplet, so writing one cannot move another', () => {
    const bar = finaleBarOf('6: 1 2 3 4 5 6 | 6: 7 8 7 6 5 4 | h: 3');
    expect(bar.values[0].tuplet).not.toBe(bar.values[1].tuplet);
  });

  it('refuses a bar that does not fill 4/4', () => {
    expect(() => finaleBarOf('6: 1 2 3 4 5 6 | h: 1')).toThrowError(/fills 3 beats, not 4/);
    expect(() => finaleBarOf('h: 1 | h: 3 | 1: 5')).toThrowError(/fills 5 beats, not 4/);
  });

  it('refuses a group that does not fill whole beats', () => {
    expect(() => finaleBarOf('6: 1 2 3 4 5 | 1: 1 | h: 3')).toThrowError(/does not fill whole beats/);
    expect(() => finaleBarOf('2: | h: 1 | 1: 3 5')).toThrowError(/does not fill whole beats/);
  });

  it('refuses an unknown value, a missing colon and a degree that is not a number', () => {
    expect(() => finaleBarOf('8: 1 2 | h: 1 | h: 3')).toThrowError(/'8' is not a note value/);
    expect(() => finaleBarOf('h 1 | h: 3')).toThrowError(/is not '<value>: <degrees>'/);
    expect(() => finaleBarOf('1: 1 2 ♯4 5')).toThrowError(/'♯4' is not a degree/);
  });
});
```

**Step 2: Run it to see it fail**

```powershell
cd client; npx ng test --watch=false --browsers=ChromeHeadless --include="src/app/services/workout-finale.spec.ts"
```

Expected: compile error - no `workout-finale`.

**Step 3: Implement**

```typescript
// src/app/services/workout-finale.ts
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
```

**Step 4: Run it to see it pass** - 8 specs.

**Step 5: Commit**

```powershell
cd client; git add src/app/services/workout-finale.ts src/app/services/workout-finale.spec.ts
```

Commit message (never stage `client/yarn.lock`):

```
feat: Read the Mode Workout's written finales, bar by bar

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

---

### Task 3: Write the 21 finales

Each entry gains its finale: a title (the list shows `Finale: <title>`) and four bars, one per loop chord. The data
spec holds every finale to the rules under **Decisions**. `sameLoopChord` moves here from `workout-page.ts`, with its
three importers.

| Mode | Loop | Characteristic note | Title |
|---|---|---|---|
| `ionian` | I IV I ii | ♮4 (degree 4) | the 4, leaning on the 3 |
| `dorian` | i IV i ii | ♮6 (degree 6) | the bright 6 |
| `phrygian` | i ♭II i ♭vii | ♭2 (degree 2) | the ♭2 over the tonic |
| `lydian` | I II I vii | ♯4 (degree 4) | the floating ♯4 |
| `mixolydian` | I ♭VII I v | ♭7 (degree 7) | the ♭7 against the tonic |
| `aeolian` | i iv i ♭VI | ♭6 (degree 6) | the ♭6, falling to 5 |
| `locrian` | i° ♭II i° ♭vii | ♭5 (degree 5) | the ♭5 at home |
| `melodicMinorMode1` | i V i ♭III+ | ♮7 (degree 7) | the ♮7 over minor |
| `dorianB2` | i ♭vii i v° | ♭2 (degree 2) | the ♭2 under Dorian |
| `lydianAugmented` | I+ vi I+ III | ♯5 (degree 5) | the ♯5, augmented |
| `lydianDominant` | I II I ♭VII+ | ♯4 (degree 4) | the ♯4 on a dominant |
| `mixolydianB6` | I iv I ii° | ♭6 (degree 6) | the ♭6 in a major key |
| `locrianNat2` | i° ♭VII i° ♭V+ | ♮2 (degree 2) | the ♮2 that lifts Locrian |
| `superLocrian` | i° ♭ii i° ♭vii° | ♭4 (degree 4) | the ♭4, heard as a third |
| `harmonicMinorMode1` | i V i ♭III+ | ♮7 (degree 7) | the leading tone over minor |
| `locrianNat6` | i° IV i° ♭II+ | ♮6 (degree 6) | the ♮6 in the dark |
| `ionianAugmented` | I+ vi I+ III | ♯5 (degree 5) | the ♯5 in major |
| `dorianSharp4` | i II i ♭VII+ | ♯4 (degree 4) | the ♯4 in minor |
| `phrygianDominantMode` | I iv I ♭VI+ | ♮3 (degree 3) | the major third over ♭2 |
| `lydianSharp2` | I VII I V+ | ♯2 (degree 2) | the ♯2 beside the ♯4 |
| `ultraLocrian` | i° ♭v i° ♭iii° | 𝄫7 (degree 7) | the 𝄫7, a diminished seventh |

Reading a line: `6: 1 2 3 5 4 3 | 6: 5 6 7 8 7 6 | 2: 5 3 | 1: 4` (Lydian, bar 1, over I) is a beat of sextuplets up
from the tonic to the 5 and turning back, a beat running up to the octave and down, the enclosure 5-3 in eighths, and the ♯4 held for a
quarter - ◆, over a chord that lacks it.

**Files:**
- Modify: `client/src/app/models/mode-workout.model.ts` (`WorkoutFinale`; `ModeWorkoutData.finale`)
- Modify: `client/src/app/services/mode-workout.data.ts`
- Modify: `client/src/app/services/workout-page.ts`, `client/src/app/services/workout-page.spec.ts`, `client/src/app/services/workout.service.ts`,
  `client/src/app/components/workout/workout.component.ts` (the `sameLoopChord` import)
- Test: `client/src/app/services/mode-workout.data.spec.ts`

**Step 1: Write the failing test**

```diff
diff --git a/client/src/app/services/mode-workout.data.spec.ts b/client/src/app/services/mode-workout.data.spec.ts
index 9f8929b..df23b63 100644
--- a/client/src/app/services/mode-workout.data.spec.ts
+++ b/client/src/app/services/mode-workout.data.spec.ts
@@ -2,6 +2,7 @@ import { MODE_WORKOUTS, modeWorkoutDataOf } from './mode-workout.data';
 import { characteristicIntervalsOf } from './mode-characteristic';
 import { intervalsOf } from './mode-workout.spec-helper';
 import { degreePitchClasses, isHeptatonic } from './progression-harmony';
+import { FinaleBar, finaleBarOf } from './workout-finale';
 
 describe('mode-workout.data', () => {
   it('ships the 21 modes of the three families, once each', () => {
@@ -39,6 +40,48 @@ describe('mode-workout.data', () => {
         expect(holding).toContain(true);
         expect(holding).toContain(false);
       });
+
+      describe('its finale', () => {
+        const barsOf = (): FinaleBar[] => entry.finale.bars.map(finaleBarOf);
+        const degreeOf = (step: number): number => ((step % 7) + 7) % 7;
+        const characteristicDegree = mode.indexOf(characteristics[0]);
+
+        it('writes one bar of 4/4 per loop chord, each of 12 to 18 notes', () => {
+          expect(entry.finale.title.length).toBeGreaterThan(0);
+          expect(() => barsOf()).not.toThrow();
+          const bars = barsOf();
+          expect(bars.length).toBe(entry.loop.length);
+          for (const bar of bars) {
+            expect(bar.steps.length).toBeGreaterThanOrEqual(12);
+            expect(bar.steps.length).toBeLessThanOrEqual(18);
+          }
+        });
+
+        it('plays the characteristic note in every bar', () => {
+          barsOf().forEach((bar, index) => {
+            expect(bar.steps.some(step => degreeOf(step) === characteristicDegree)).withContext(`bar ${index + 1}`).toBeTrue();
+          });
+        });
+
+        it('lands - holds a quarter or a half - only on a tone of the bar\'s chord or the characteristic note', () => {
+          barsOf().forEach((bar, index) => {
+            const chord = [0, 2, 4].map(third => (entry.loop[index].degree + third) % 7);
+            bar.steps.forEach((step, at) => {
+              if (bar.values[at].duration > 4) return;
+              const degree = degreeOf(step);
+              expect(chord.includes(degree) || degree === characteristicDegree)
+                .withContext(`bar ${index + 1}, note ${at + 1}: degree ${step + 1}`)
+                .toBeTrue();
+            });
+          });
+        });
+
+        it('keeps each bar within nine scale steps, which one bass position reaches', () => {
+          barsOf().forEach((bar, index) => {
+            expect(Math.max(...bar.steps) - Math.min(...bar.steps)).withContext(`bar ${index + 1}`).toBeLessThanOrEqual(9);
+          });
+        });
+      });
     });
   }
 });
```

**Step 2: Run it to see it fail**

```powershell
cd client; npx ng test --watch=false --browsers=ChromeHeadless --include="src/app/services/mode-workout.data.spec.ts"
```

Expected: compile error - `ModeWorkoutData` has no `finale`.

**Step 3: Implement**

```diff
diff --git a/client/src/app/models/mode-workout.model.ts b/client/src/app/models/mode-workout.model.ts
index dfde104..d15d5ef 100644
--- a/client/src/app/models/mode-workout.model.ts
+++ b/client/src/app/models/mode-workout.model.ts
@@ -30,6 +30,23 @@ export interface ModeWorkoutData {
   compareWith: string;
   /** Four chords; each plays for four bars of an exercise. */
   loop: readonly LoopChord[];
+  /** Exercise 10, written by hand against `loop`. */
+  finale: WorkoutFinale;
+}
+
+/**
+ * A mode's written finale (design, Part 1): one bar per loop chord, each a line of groups split by `|`. A group is a
+ * note value and its scale degrees - `6: 1 2 3 5 4 3` is one beat of sextuplets. The values are `6` (sextuplets), `4`
+ * (sixteenths), `3` (triplet eighths), `2` (eighths), `1` (quarters) and `h` (halves); a group holds whole beats of
+ * its value, so `6:` takes six degrees or twelve and `h:` one. Degrees count from 1, the tonic, and run on through the
+ * octaves: 8 is the tonic an octave up, 0 the seventh below it. `finaleBarOf` reads a bar and refuses one that does
+ * not fill 4/4.
+ */
+export interface WorkoutFinale {
+  /** What the list calls it after "Finale: ". */
+  title: string;
+  /** Four bars, in loop order. */
+  bars: readonly string[];
 }
 
 export type WorkoutInstrument = 'guitar' | 'bass';
```

```diff
diff --git a/client/src/app/services/mode-workout.data.ts b/client/src/app/services/mode-workout.data.ts
index b2bd95c..1464366 100644
--- a/client/src/app/services/mode-workout.data.ts
+++ b/client/src/app/services/mode-workout.data.ts
@@ -1,4 +1,4 @@
-import { LoopChord, ModeWorkoutData } from '../models/mode-workout.model';
+import { LoopChord, ModeWorkoutData, WorkoutFinale } from '../models/mode-workout.model';
 
 /**
  * What each of the Mode Workout's 21 modes ships with (design, Part 1). Reference data, like the scale list: change it
@@ -20,6 +20,15 @@ import { LoopChord, ModeWorkoutData } from '../models/mode-workout.model';
  * characteristic note, the tonic, and the triad whose fifth is (when the tonic holds the note itself, a chord that
  * lacks it comes second). Each is ear-checked by hand before W1 is called done.
  *
+ * ## The finales
+ *
+ * Exercise 10 is written by hand, one bar per loop chord, in `WorkoutFinale`'s notation (design, Part 1; W3). Each bar
+ * mixes sextuplet runs with a landing - a quarter or a half note - so the phrase breathes, and draws on the workout's
+ * own ideas: bar 1 runs over the tonic and lands on the characteristic note or beside it, bar 2 is a triad-pair run
+ * over the second chord, bar 3 comes down through the note, and bar 4 arpeggiates the last chord with the note at or
+ * near its top. A spec holds every bar to 4/4, to the characteristic note, to a landing on a chord tone or the note itself, and
+ * to a span a bass hand can reach; whether each one sounds right is checked by ear, mode by mode.
+ *
  * Ids are the mode families' own (`melodicMinorMode1`, `phrygianDominantMode`), not the near-duplicates elsewhere in the
  * scale list, so a mode's neighbours are its own family.
  */
@@ -29,34 +38,253 @@ function triads(...degrees: number[]): LoopChord[] {
   return degrees.map(degree => ({ degree, alter: 0, quality: null, extent: 3 }));
 }
 
+function finale(title: string, bars: string[]): WorkoutFinale {
+  return { title, bars };
+}
+
 export const MODE_WORKOUTS: readonly ModeWorkoutData[] = [
   // Diatonic
-  { modeId: 'ionian', compareWith: 'lydian', loop: triads(0, 3, 0, 1) }, //                   I - IV - I - ii
-  { modeId: 'dorian', compareWith: 'aeolian', loop: triads(0, 3, 0, 1) }, //                  i - IV - i - ii
-  { modeId: 'phrygian', compareWith: 'aeolian', loop: triads(0, 1, 0, 6) }, //                i - ♭II - i - ♭vii
-  { modeId: 'lydian', compareWith: 'ionian', loop: triads(0, 1, 0, 6) }, //                   I - II - I - vii
-  { modeId: 'mixolydian', compareWith: 'ionian', loop: triads(0, 6, 0, 4) }, //               I - ♭VII - I - v
-  { modeId: 'aeolian', compareWith: 'dorian', loop: triads(0, 3, 0, 5) }, //                  i - iv - i - ♭VI
-  { modeId: 'locrian', compareWith: 'phrygian', loop: triads(0, 1, 0, 6) }, //                i° - ♭II - i° - ♭vii
+  {
+    modeId: 'ionian',
+    compareWith: 'lydian',
+    loop: triads(0, 3, 0, 1), // I - IV - I - ii
+    finale: finale('the 4, leaning on the 3', [
+      '6: 1 2 3 5 4 3 | 6: 2 3 4 5 6 7 | 3: 8 6 4 | 1: 3',
+      '6: 4 6 8 5 7 9 | 6: 8 6 4 7 5 2 | 2: 3 5 | 1: 4',
+      '6: 8 7 6 5 4 3 | 6: 4 5 4 3 2 1 | 2: 2 4 | 1: 3',
+      '6: 2 4 6 9 11 9 | 6: 6 4 2 4 6 8 | h: 6'
+    ])
+  },
+  {
+    modeId: 'dorian',
+    compareWith: 'aeolian',
+    loop: triads(0, 3, 0, 1), // i - IV - i - ii
+    finale: finale('the bright 6', [
+      '6: 1 2 3 4 5 6 | 6: 5 3 4 5 7 8 | 3: 7 5 7 | 1: 6',
+      '6: 4 6 8 5 7 9 | 6: 10 9 7 8 6 4 | h: 6',
+      '6: 8 7 6 5 4 3 | 6: 2 1 2 3 4 5 | 4: 6 5 4 3 | 1: 1',
+      '6: 2 4 6 9 6 4 | 6: 2 4 6 9 8 7 | 2: 8 7 | 1: 6'
+    ])
+  },
+  {
+    modeId: 'phrygian',
+    compareWith: 'aeolian',
+    loop: triads(0, 1, 0, 6), // i - ♭II - i - ♭vii
+    finale: finale('the ♭2 over the tonic', [
+      '6: 5 4 3 2 1 2 | 6: 3 4 5 3 1 0 | 2: 1 3 | 1: 2',
+      '6: 2 4 6 1 3 5 | 6: 6 4 2 5 3 1 | 4: 2 4 6 8 | 1: 6',
+      '6: 8 7 6 5 4 3 | 6: 4 3 2 1 0 1 | h: 1',
+      '6: 0 2 4 7 9 7 | 6: 4 2 0 2 4 7 | h: 9'
+    ])
+  },
+  {
+    modeId: 'lydian',
+    compareWith: 'ionian',
+    loop: triads(0, 1, 0, 6), // I - II - I - vii
+    finale: finale('the floating ♯4', [
+      '6: 1 2 3 5 4 3 | 6: 5 6 7 8 7 6 | 2: 5 3 | 1: 4',
+      '6: 2 4 6 3 5 7 | 6: 9 7 5 6 4 2 | 2: 3 5 | 1: 4',
+      '6: 8 7 6 5 4 3 | 6: 5 4 3 2 1 2 | h: 3',
+      '6: 0 2 4 7 9 7 | 6: 4 2 0 2 4 5 | h: 4'
+    ])
+  },
+  {
+    modeId: 'mixolydian',
+    compareWith: 'ionian',
+    loop: triads(0, 6, 0, 4), // I - ♭VII - I - v
+    finale: finale('the ♭7 against the tonic', [
+      '6: 1 2 3 4 5 6 | 6: 5 6 7 8 9 10 | 2: 8 6 | 1: 7',
+      '6: 7 9 11 8 10 12 | 6: 11 9 7 10 8 5 | 2: 7 9 | 1: 7',
+      '6: 10 9 8 7 6 5 | 6: 4 3 2 1 2 3 | h: 5',
+      '6: 5 7 9 12 14 12 | 6: 9 7 5 7 9 12 | h: 14'
+    ])
+  },
+  {
+    modeId: 'aeolian',
+    compareWith: 'dorian',
+    loop: triads(0, 3, 0, 5), // i - iv - i - ♭VI
+    finale: finale('the ♭6, falling to 5', [
+      '6: 1 2 3 1 3 5 | 6: 6 5 4 5 6 7 | 2: 8 5 | 1: 6',
+      '6: 4 6 8 5 7 9 | 6: 8 6 4 7 5 3 | 4: 4 6 8 6 | 1: 8',
+      '6: 8 7 6 5 4 3 | 6: 2 3 4 5 6 5 | h: 5',
+      '6: 6 8 10 13 10 8 | 6: 6 8 10 8 6 5 | h: 6'
+    ])
+  },
+  {
+    modeId: 'locrian',
+    compareWith: 'phrygian',
+    loop: triads(0, 1, 0, 6), // i° - ♭II - i° - ♭vii
+    finale: finale('the ♭5 at home', [
+      '6: 1 2 3 4 5 6 | 6: 7 8 7 6 4 3 | 2: 4 6 | 1: 5',
+      '6: 3 5 7 4 6 8 | 6: 7 5 3 6 4 2 | 2: 4 6 | 1: 4',
+      '6: 8 7 6 5 4 3 | 6: 2 1 2 3 4 5 | 2: 4 2 | 1: 1',
+      '6: 4 7 9 11 12 11 | 6: 9 7 4 7 9 11 | h: 9'
+    ])
+  },
   // Melodic minor
-  { modeId: 'melodicMinorMode1', compareWith: 'dorian', loop: triads(0, 4, 0, 2) },
-  { modeId: 'dorianB2', compareWith: 'dorian', loop: triads(0, 6, 0, 4) },
-  { modeId: 'lydianAugmented', compareWith: 'lydian', loop: triads(0, 5, 0, 2) },
-  { modeId: 'lydianDominant', compareWith: 'mixolydian', loop: triads(0, 1, 0, 6) },
-  { modeId: 'mixolydianB6', compareWith: 'mixolydian', loop: triads(0, 3, 0, 1) },
-  { modeId: 'locrianNat2', compareWith: 'locrian', loop: triads(0, 6, 0, 4) },
-  { modeId: 'superLocrian', compareWith: 'locrian', loop: triads(0, 1, 0, 6) },
+  {
+    modeId: 'melodicMinorMode1',
+    compareWith: 'dorian',
+    loop: triads(0, 4, 0, 2),
+    finale: finale('the ♮7 over minor', [
+      '6: 1 2 3 4 5 6 | 6: 5 3 5 6 8 9 | 2: 8 6 | 1: 7',
+      '6: 5 7 9 6 8 10 | 6: 9 7 5 8 6 4 | 4: 5 7 9 7 | 1: 5',
+      '6: 9 8 7 6 5 4 | 6: 3 4 5 6 7 8 | h: 8',
+      '6: 5 7 10 12 14 12 | 6: 10 7 5 7 10 12 | h: 14'
+    ])
+  },
+  {
+    modeId: 'dorianB2',
+    compareWith: 'dorian',
+    loop: triads(0, 6, 0, 4),
+    finale: finale('the ♭2 under Dorian', [
+      '6: 5 4 3 2 1 0 | 6: -1 0 1 3 5 3 | 2: 1 3 | 1: 2',
+      '6: 7 9 11 8 10 12 | 6: 11 9 7 10 8 6 | 4: 7 9 11 9 | 1: 9',
+      '6: 8 7 6 5 4 3 | 6: 2 3 2 1 0 -1 | h: 1',
+      '6: 0 2 5 7 9 7 | 6: 5 2 0 2 5 7 | h: 9'
+    ])
+  },
+  {
+    modeId: 'lydianAugmented',
+    compareWith: 'lydian',
+    loop: triads(0, 5, 0, 2),
+    finale: finale('the ♯5, augmented', [
+      '6: 1 2 3 4 5 6 | 6: 7 8 7 6 4 6 | h: 5',
+      '6: 3 5 7 6 8 10 | 6: 8 6 3 7 5 3 | 2: 5 6 | 1: 8',
+      '6: 8 7 6 5 4 3 | 6: 2 1 2 3 4 5 | h: 3',
+      '6: 3 5 7 10 12 10 | 6: 7 5 3 5 7 10 | h: 12'
+    ])
+  },
+  {
+    modeId: 'lydianDominant',
+    compareWith: 'mixolydian',
+    loop: triads(0, 1, 0, 6),
+    finale: finale('the ♯4 on a dominant', [
+      '6: 1 3 5 7 8 7 | 6: 6 5 4 3 2 3 | 2: 5 3 | 1: 4',
+      '6: 2 4 6 3 5 7 | 6: 9 6 4 7 5 3 | 2: 2 4 | 1: 6',
+      '6: 8 7 6 5 4 3 | 6: 2 3 4 3 2 1 | h: 3',
+      '6: 2 4 7 9 11 9 | 6: 7 4 2 4 7 9 | h: 11'
+    ])
+  },
+  {
+    modeId: 'mixolydianB6',
+    compareWith: 'mixolydian',
+    loop: triads(0, 3, 0, 1),
+    finale: finale('the ♭6 in a major key', [
+      '6: 1 2 3 4 5 4 | 6: 3 5 7 8 7 5 | 2: 7 5 | 1: 6',
+      '6: 8 6 4 9 7 5 | 6: 4 6 8 5 7 9 | 4: 8 7 6 5 | 1: 4',
+      '6: 8 7 6 5 4 3 | 6: 5 6 5 4 3 2 | h: 1',
+      '6: -1 2 4 6 4 2 | 6: -1 2 4 6 8 7 | h: 6'
+    ])
+  },
+  {
+    modeId: 'locrianNat2',
+    compareWith: 'locrian',
+    loop: triads(0, 6, 0, 4),
+    finale: finale('the ♮2 that lifts Locrian', [
+      '6: 5 4 3 2 1 0 | 6: 1 3 5 8 5 3 | 2: 3 1 | 1: 2',
+      '6: 6 8 10 7 9 11 | 6: 10 8 6 9 7 4 | 4: 7 9 11 9 | 1: 9',
+      '6: 6 5 4 3 2 1 | 6: 0 1 2 3 4 5 | h: 3',
+      '6: 5 7 9 5 7 9 | 6: 12 9 7 5 7 9 | 2: 8 10 | 1: 9'
+    ])
+  },
+  {
+    modeId: 'superLocrian',
+    compareWith: 'locrian',
+    loop: triads(0, 1, 0, 6),
+    finale: finale('the ♭4, heard as a third', [
+      '6: 1 2 3 4 5 6 | 6: 7 8 7 6 5 3 | 2: 5 3 | 1: 4',
+      '6: 2 4 6 3 5 7 | 6: 6 4 2 7 5 3 | 4: 4 6 9 6 | 1: 4',
+      '6: 8 7 6 5 4 3 | 6: 2 1 0 1 3 5 | h: 3',
+      '6: 0 2 4 7 4 2 | 6: 0 2 4 7 9 7 | h: 4'
+    ])
+  },
   // Harmonic minor
-  { modeId: 'harmonicMinorMode1', compareWith: 'aeolian', loop: triads(0, 4, 0, 2) },
-  { modeId: 'locrianNat6', compareWith: 'locrian', loop: triads(0, 3, 0, 1) },
-  { modeId: 'ionianAugmented', compareWith: 'ionian', loop: triads(0, 5, 0, 2) },
-  { modeId: 'dorianSharp4', compareWith: 'dorian', loop: triads(0, 1, 0, 6) },
-  { modeId: 'phrygianDominantMode', compareWith: 'phrygian', loop: triads(0, 3, 0, 5) },
-  { modeId: 'lydianSharp2', compareWith: 'lydian', loop: triads(0, 6, 0, 4) },
-  { modeId: 'ultraLocrian', compareWith: 'superLocrian', loop: triads(0, 4, 0, 2) }
+  {
+    modeId: 'harmonicMinorMode1',
+    compareWith: 'aeolian',
+    loop: triads(0, 4, 0, 2),
+    finale: finale('the leading tone over minor', [
+      '6: 1 3 5 6 7 8 | 6: 7 6 5 3 4 5 | 2: 6 8 | 1: 7',
+      '6: 5 7 9 6 8 10 | 6: 9 7 5 8 6 3 | 2: 5 7 | 1: 7',
+      '6: 10 9 8 7 6 5 | 6: 4 3 2 1 2 3 | h: 1',
+      '6: 3 5 7 10 7 5 | 6: 3 5 7 10 12 10 | h: 7'
+    ])
+  },
+  {
+    modeId: 'locrianNat6',
+    compareWith: 'locrian',
+    loop: triads(0, 3, 0, 1),
+    finale: finale('the ♮6 in the dark', [
+      '6: 1 3 5 3 4 5 | 6: 7 8 9 8 7 5 | 3: 4 5 7 | 1: 6',
+      '6: 4 6 8 5 7 9 | 6: 8 6 4 7 5 2 | 4: 4 6 8 6 | 1: 6',
+      '6: 9 8 7 6 5 4 | 6: 3 2 1 2 3 4 | 2: 5 3 | 1: 1',
+      '6: 4 6 9 11 13 11 | 6: 9 6 4 6 9 11 | h: 13'
+    ])
+  },
+  {
+    modeId: 'ionianAugmented',
+    compareWith: 'ionian',
+    loop: triads(0, 5, 0, 2),
+    finale: finale('the ♯5 in major', [
+      '6: 1 2 3 4 5 6 | 6: 7 8 7 6 5 4 | 2: 3 4 | 1: 5',
+      '6: 4 6 8 3 5 7 | 6: 8 6 4 7 5 3 | 4: 6 8 10 8 | 1: 6',
+      '6: 8 7 6 5 4 3 | 6: 4 5 6 5 4 3 | h: 1',
+      '6: 7 5 3 5 7 10 | 6: 12 10 7 5 7 10 | 2: 11 10 | 1: 12'
+    ])
+  },
+  {
+    modeId: 'dorianSharp4',
+    compareWith: 'dorian',
+    loop: triads(0, 1, 0, 6),
+    finale: finale('the ♯4 in minor', [
+      '6: 1 2 3 4 5 6 | 6: 5 4 3 2 1 2 | 2: 3 5 | 1: 4',
+      '6: 3 5 7 2 4 6 | 6: 9 7 5 6 4 2 | 4: 3 5 7 5 | 1: 4',
+      '6: 8 7 6 5 4 3 | 6: 2 1 0 1 2 3 | 2: 4 3 | 1: 1',
+      '6: 7 9 11 9 7 4 | 6: 2 4 7 9 11 9 | 2: 8 9 | 1: 11'
+    ])
+  },
+  {
+    modeId: 'phrygianDominantMode',
+    compareWith: 'phrygian',
+    loop: triads(0, 3, 0, 5),
+    finale: finale('the major third over ♭2', [
+      '6: 8 7 6 5 4 3 | 6: 2 1 2 3 4 5 | 2: 4 2 | 1: 3',
+      '6: 1 3 5 2 4 6 | 6: 8 6 4 5 3 1 | 4: 2 4 6 4 | 1: 4',
+      '6: 6 5 4 3 4 5 | 6: 6 5 4 3 2 1 | h: 1',
+      '6: 1 3 6 8 10 8 | 6: 6 3 1 3 6 8 | h: 10'
+    ])
+  },
+  {
+    modeId: 'lydianSharp2',
+    compareWith: 'lydian',
+    loop: triads(0, 6, 0, 4),
+    finale: finale('the ♯2 beside the ♯4', [
+      '6: 5 4 3 2 3 4 | 6: 5 6 7 8 7 5 | 2: 3 1 | 1: 2',
+      '6: 7 9 11 8 10 12 | 6: 11 9 7 10 8 5 | 2: 7 11 | 1: 9',
+      '6: 8 7 6 5 4 3 | 6: 2 3 2 1 0 1 | h: 1',
+      '6: 5 7 9 12 9 7 | 6: 5 7 9 12 14 12 | h: 9'
+    ])
+  },
+  {
+    modeId: 'ultraLocrian',
+    compareWith: 'superLocrian',
+    loop: triads(0, 4, 0, 2),
+    finale: finale('the 𝄫7, a diminished seventh', [
+      '6: 1 2 3 4 5 6 | 6: 7 8 7 5 3 5 | 2: 8 6 | 1: 7',
+      '6: 9 7 5 10 8 6 | 6: 5 7 9 7 5 4 | 2: 3 5 | 1: 7',
+      '6: 7 6 5 4 3 2 | 6: 1 0 1 3 5 7 | h: 5',
+      '6: 3 5 7 5 3 5 | 6: 7 10 12 10 7 5 | h: 7'
+    ])
+  }
 ];
 
 /** The shipped entry for a mode, or null when the workout has none. */
 export function modeWorkoutDataOf(modeId: string): ModeWorkoutData | null {
   return MODE_WORKOUTS.find(entry => entry.modeId === modeId) ?? null;
 }
+
+/** Whether two loop chords are the same chord. */
+export function sameLoopChord(a: LoopChord, b: LoopChord): boolean {
+  return a.degree === b.degree && a.alter === b.alter && a.quality === b.quality && a.extent === b.extent;
+}
```

```diff
diff --git a/client/src/app/services/workout-page.ts b/client/src/app/services/workout-page.ts
index 2174a97..1dc8209 100644
--- a/client/src/app/services/workout-page.ts
+++ b/client/src/app/services/workout-page.ts
@@ -2,7 +2,7 @@ import { LoopChord, WorkoutInstrument } from '../models/mode-workout.model';
 import { ProgressionKey } from '../models/progression.model';
 import { MAX_TEMPO_BPM, MIN_TEMPO_BPM } from './beat-grid-edit';
 import { noteLabelOf } from './mode-characteristic';
-import { MODE_WORKOUTS } from './mode-workout.data';
+import { MODE_WORKOUTS, sameLoopChord } from './mode-workout.data';
 import { ChordExtent } from './progression-harmony';
 import { ProgressionKeyContext } from './progression-key-context';
 import { scaleNoteSpelling } from './progression-spelling';
@@ -109,11 +109,6 @@ export function loopOptionsOf(keys: ProgressionKeyContext, modeId: string, tonic
   );
 }
 
-/** Whether two loop chords are the same chord. */
-export function sameLoopChord(a: LoopChord, b: LoopChord): boolean {
-  return a.degree === b.degree && a.alter === b.alter && a.quality === b.quality && a.extent === b.extent;
-}
-
 /** The loop's chords as options, for its chips. A chord the options lack - none the page can make - shows its degree. */
 export function loopChipsOf(options: readonly LoopChordOption[], loop: readonly LoopChord[]): LoopChordOption[] {
   return loop.map(chord => options.find(option => sameLoopChord(option.chord, chord)) ?? { chord, numeral: `${chord.degree + 1}`, name: '?' });
```

```diff
diff --git a/client/src/app/services/workout-page.spec.ts b/client/src/app/services/workout-page.spec.ts
index 50c666c..b63c171 100644
--- a/client/src/app/services/workout-page.spec.ts
+++ b/client/src/app/services/workout-page.spec.ts
@@ -1,11 +1,10 @@
-import { MODE_WORKOUTS } from './mode-workout.data';
+import { MODE_WORKOUTS, sameLoopChord } from './mode-workout.data';
 import { MusicTheoryService } from './music-theory.service';
 import { ProgressionKeyContext } from './progression-key-context';
 import {
   WORKOUT_TEMPO_RANGE,
   loopChipsOf,
   loopOptionsOf,
-  sameLoopChord,
   tonicNamesOf,
   workoutModeOptionsOf,
   workoutTempoOf
```

```diff
diff --git a/client/src/app/services/workout.service.ts b/client/src/app/services/workout.service.ts
index 2e92c03..44e5ec4 100644
--- a/client/src/app/services/workout.service.ts
+++ b/client/src/app/services/workout.service.ts
@@ -2,7 +2,7 @@ import { Injectable, inject } from '@angular/core';
 import { BehaviorSubject, Observable } from 'rxjs';
 import { HearIt, LoopChord, ModeWorkout, WorkoutExercise, WorkoutInputs, WorkoutInstrument, WorkoutScales } from '../models/mode-workout.model';
 import { hearIt, modeWorkout } from './mode-workout';
-import { modeWorkoutDataOf } from './mode-workout.data';
+import { modeWorkoutDataOf, sameLoopChord } from './mode-workout.data';
 import { MusicTheoryService } from './music-theory.service';
 import { ProgressionKeyContext } from './progression-key-context';
 import {
@@ -12,7 +12,6 @@ import {
   WorkoutPageState,
   loopChipsOf,
   loopOptionsOf,
-  sameLoopChord,
   tonicNamesOf,
   workoutModeOptionsOf,
   workoutTempoOf
```

```diff
diff --git a/client/src/app/components/workout/workout.component.ts b/client/src/app/components/workout/workout.component.ts
index 2856b1e..d2e91a5 100644
--- a/client/src/app/components/workout/workout.component.ts
+++ b/client/src/app/components/workout/workout.component.ts
@@ -3,7 +3,8 @@ import { Router } from '@angular/router';
 import { Subject, takeUntil } from 'rxjs';
 import { LoopChord, WorkoutInstrument } from '../../models/mode-workout.model';
 import { ComposerService } from '../../services/composer.service';
-import { WORKOUT_TEMPO_RANGE, WorkoutPageState, sameLoopChord } from '../../services/workout-page';
+import { sameLoopChord } from '../../services/mode-workout.data';
+import { WORKOUT_TEMPO_RANGE, WorkoutPageState } from '../../services/workout-page';
 import { NeckDot, neckDotsOf } from '../../services/workout-views';
 import { WorkoutPage, WorkoutService } from '../../services/workout.service';
 import { WorkoutNeckComponent } from './workout-neck/workout-neck.component';
```

**Step 4: Run it to see it pass** - 149 specs (every mode's finale, seven rules each). Then type-check the app and the
specs (both commands under **Before you start**): no output.

**Step 5: Commit**

```powershell
cd client; git add src/app/models/mode-workout.model.ts src/app/services/mode-workout.data.ts src/app/services/mode-workout.data.spec.ts src/app/services/workout-page.ts src/app/services/workout-page.spec.ts src/app/services/workout.service.ts src/app/components/workout/workout.component.ts
```

Commit message (never stage `client/yarn.lock`):

```
feat: Write a finale for each of the Mode Workout's 21 modes

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

---

### Task 4: Play the finale as exercise 10

Exercise 10's slot is now `'finale'`. `finaleLinesOf` checks the loop is the shipped one, reads the four bars, places
them (`registerOctaveOf`) and fingers them; a string back means it cannot stand, and `standInFor` - which tries
`FINALE_STAND_IN` first for this slot - fills it. `BuiltLines` carries each note's value through to `callBarOf`. The
generator version goes to 2.

**Files:**
- Modify: `client/src/app/models/mode-workout.model.ts` (`ExerciseKind`; `WorkoutExercise.family` and `replaces`; the version)
- Modify: `client/src/app/services/mode-workout.ts`
- Test: `client/src/app/services/mode-workout.spec.ts`

**Step 1: Write the failing test.** The sweep over every mode, key and instrument now expects the finale in slot 10
and counts a finale bar's notes from its line; Lydian's finale is checked note by note and value by value; an edited
loop gets the stand-in.

```diff
diff --git a/client/src/app/services/mode-workout.spec.ts b/client/src/app/services/mode-workout.spec.ts
index d105fd4..f723bf8 100644
--- a/client/src/app/services/mode-workout.spec.ts
+++ b/client/src/app/services/mode-workout.spec.ts
@@ -1,9 +1,10 @@
 import { BeatDoc } from '../models/composer.model';
-import { ModeWorkout, WorkoutInstrument } from '../models/mode-workout.model';
+import { LoopChord, ModeWorkout, WorkoutInputs, WorkoutInstrument } from '../models/mode-workout.model';
 import { hearIt, modeWorkout } from './mode-workout';
 import { MODE_WORKOUTS } from './mode-workout.data';
 import { workoutInputsOf, workoutScalesOf } from './mode-workout.spec-helper';
 import { CHARACTERISTIC_FAMILIES } from './workout-families';
+import { finaleBarOf } from './workout-finale';
 import { WINDOW_SPAN } from './workout-fingering';
 import { barRhythmOf } from './workout-rhythm';
 
@@ -72,9 +73,9 @@ describe('modeWorkout', () => {
         'pentatonicPlus',
         'substitutePentatonic',
         'enclosure',
-        'triadPairs'
+        'finale'
       ]);
-      expect(workout.exercises.slice(0, 9).every(exercise => exercise.replaces === null)).toBeTrue();
+      expect(workout.exercises.every(exercise => exercise.replaces === null)).toBeTrue();
     });
 
     it('titles the exercises from the mode\'s own notes', () => {
@@ -83,11 +84,35 @@ describe('modeWorkout', () => {
       expect(workout.exercises[7].title).toBe('B major pentatonic over A');
     });
 
-    it('marks the finale as standing in until it is written', () => {
+    it('ends on the written finale, titled from the data', () => {
       const finale = workout.exercises[9];
-      expect(finale.title).toBe('Finale: triad pairs in sextuplets');
+      expect(finale.title).toBe('Finale: the floating ♯4');
       expect(finale.rhythm).toBe('sextuplet');
-      expect(finale.notice).toContain('still to come');
+      expect(finale.notice).toBeNull();
+    });
+
+    it('plays the finale\'s first bar as written: a run up, an enclosure, and the ♯4 held over A', () => {
+      const call = workout.exercises[9].calls[0];
+      expect(call.map(note => note.midi)).toEqual([57, 59, 61, 64, 63, 61, 64, 66, 68, 69, 68, 66, 64, 61, 63]);
+      expect(call[call.length - 1].name).toBe('D♯');
+      expect(call[call.length - 1].characteristic).toBe('over');
+      expect(call.map(note => note.pick).slice(0, 4)).toEqual(['down', 'up', 'down', 'up']);
+    });
+  });
+
+  describe('the finale over an edited loop', () => {
+    const inputs = workoutInputsOf('lydian', A, 'guitar');
+    const fifth: LoopChord = { degree: 4, alter: 0, quality: null, extent: 3 };
+    const edited: WorkoutInputs = { ...inputs, loop: [inputs.loop[0], fifth, inputs.loop[2], inputs.loop[3]] };
+    const finale = modeWorkout(edited, workoutScalesOf('lydian', A)).exercises[9];
+
+    it('stands triad pairs in, in sextuplets, and says the finale is written for the shipped loop', () => {
+      expect(finale.family).toBe('triadPairs');
+      expect(finale.replaces).toBe('finale');
+      expect(finale.rhythm).toBe('sextuplet');
+      expect(finale.title).toBe('Triad pairs: B and C♯');
+      expect(finale.notice).toBe('The finale has no form here: it is written for the shipped loop. Triad pairs stands in, at this exercise\'s rhythm.');
+      expect(finale.calls.every(call => call.length === 24)).toBeTrue();
     });
   });
 
@@ -137,6 +162,18 @@ describe('modeWorkout', () => {
       expect(beats.map(beat => beat.effects.pickStroke)).toEqual(['down', 'up', 'down', 'up']);
     });
 
+    it('writes each finale note at its own value: sextuplet runs, eighths, and a quarter to land on', () => {
+      const beats = beatsOf(workout.exercises[9].bars[0].barIndex);
+      expect(beats.length).toBe(15);
+      expect(beats.slice(0, 12).every(beat => beat.duration === 16 && beat.tuplet?.numerator === 6)).toBeTrue();
+      expect(beats.slice(12).map(beat => [beat.duration, beat.tuplet])).toEqual([
+        [8, null],
+        [8, null],
+        [4, null]
+      ]);
+      expect(beats[14].lyrics).toBe('◆ D♯ ♯4');
+    });
+
     it('is tab on the tuning it was given', () => {
       const staff = exerciseTrack.staves[0];
       expect(staff.tuning).toEqual([64, 59, 55, 50, 45, 40]);
@@ -196,23 +233,28 @@ describe('modeWorkout', () => {
             const workout = modeWorkout(inputs, scales);
 
             expect(workout.exercises.length).withContext(where).toBe(10);
+            // The written finale, not a stand-in, on the shipped loop in every key and on both instruments.
+            expect(workout.exercises[9].family).withContext(where).toBe('finale');
             for (const exercise of workout.exercises) {
               const context = `${where}, exercise ${exercise.number} (${exercise.family})`;
-              const { notesPerBar } = barRhythmOf(exercise.rhythm);
+              const notesPerBar = (chordIndex: number): number =>
+                exercise.family === 'finale'
+                  ? finaleBarOf(entry.finale.bars[chordIndex]).steps.length
+                  : barRhythmOf(exercise.rhythm).notesPerBar;
               const sweep = exercise.family === 'arpeggioOnTop' && instrument === 'guitar';
               if (exercise.replaces !== null) expect(exercise.notice).withContext(context).not.toBeNull();
               expect(exercise.bars.length).withContext(context).toBe(16);
               expect(exercise.calls.length).withContext(context).toBe(4);
 
               exercise.calls.forEach((call, chordIndex) => {
-                expect(call.length).withContext(context).toBe(notesPerBar);
+                expect(call.length).withContext(context).toBe(notesPerBar(chordIndex));
                 // In the mode.
                 for (const note of call) {
                   expect(scales.mode).withContext(context).toContain((((note.midi - tonic) % 12) + 12) % 12);
                   expect(inputs.tuning[note.string - 1] + note.fret).withContext(context).toBe(note.midi);
                 }
                 // The characteristic note, where the family promises it.
-                if (CHARACTERISTIC_FAMILIES.has(exercise.family)) {
+                if (exercise.family === 'finale' || CHARACTERISTIC_FAMILIES.has(exercise.family)) {
                   expect(call.some(note => note.characteristic !== null)).withContext(context).toBeTrue();
                 }
                 // One position: every fret inside the bar's window.
```

**Step 2: Run it to see it fail**

```powershell
cd client; npx ng test --watch=false --browsers=ChromeHeadless --include="src/app/services/mode-workout.spec.ts"
```

Expected: compile errors - `'finale'` is not a `WorkoutFamily`.

**Step 3: Implement**

```diff
diff --git a/client/src/app/models/mode-workout.model.ts b/client/src/app/models/mode-workout.model.ts
index d15d5ef..317dc4b 100644
--- a/client/src/app/models/mode-workout.model.ts
+++ b/client/src/app/models/mode-workout.model.ts
@@ -13,7 +13,7 @@ import { DurationValue, ScoreDoc, Tuplet } from './composer.model';
  * Bumped whenever a change to the generator would give an existing set of inputs different tab. A stored run whose
  * version differs from this one can no longer have its tab rebuilt exactly (design, Part 4).
  */
-export const MODE_WORKOUT_GENERATOR_VERSION = 1;
+export const MODE_WORKOUT_GENERATOR_VERSION = 2;
 
 /**
  * One chord of a workout's loop, as the progression page stores a chord: a scale degree (0-6), a chromatic shift of
@@ -94,6 +94,9 @@ export type WorkoutFamily =
   | 'substitutePentatonic'
   | 'enclosure';
 
+/** What an exercise is built from: a pattern family, or the mode's written finale. */
+export type ExerciseKind = WorkoutFamily | 'finale';
+
 /** How busy a bar is. The tempo stays put; the rhythm level is what climbs. */
 export type RhythmLevel = 'quarter' | 'eighth' | 'triplet' | 'sixteenth' | 'sextuplet';
 
@@ -138,10 +141,10 @@ export interface WorkoutBar {
 export interface WorkoutExercise {
   /** 1-10. */
   number: number;
-  /** The family this exercise is built from - a stand-in's own, when one stands in. */
-  family: WorkoutFamily;
-  /** The family that belongs in this slot, when another had to stand in; else null. */
-  replaces: WorkoutFamily | null;
+  /** What this exercise is built from - a stand-in's own family, when one stands in. */
+  family: ExerciseKind;
+  /** What belongs in this slot, when a family had to stand in for it; else null. */
+  replaces: ExerciseKind | null;
   title: string;
   rhythm: RhythmLevel;
   /** Why this exercise is not the one its slot names, or null. Shown in the list. */
```

```diff
diff --git a/client/src/app/services/mode-workout.ts b/client/src/app/services/mode-workout.ts
index c01b499..388ad7c 100644
--- a/client/src/app/services/mode-workout.ts
+++ b/client/src/app/services/mode-workout.ts
@@ -13,9 +13,12 @@ import {
   createRestBeat
 } from '../models/composer.model';
 import {
+  ExerciseKind,
   HearIt,
   LoopChord,
   ModeWorkout,
+  ModeWorkoutData,
+  NoteValue,
   RhythmLevel,
   WorkoutBar,
   WorkoutExercise,
@@ -26,6 +29,7 @@ import {
 } from '../models/mode-workout.model';
 import { ChordDegree, ChordSlot, ProgressionDoc, ProgressionKey, createDegreeSlot } from '../models/progression.model';
 import { characteristicIntervalsOf, degreeLabelOf, intervalLabelOf, noteLabelOf } from './mode-characteristic';
+import { modeWorkoutDataOf, sameLoopChord } from './mode-workout.data';
 import { SpelledNote, pitchClassOf } from './note-spelling';
 import { generateSlotNotes } from './progression-generate';
 import { chordPitchClasses } from './progression-harmony';
@@ -39,8 +43,9 @@ import {
   stepIntervalOf,
   substitutePentatonicOf
 } from './workout-families';
+import { finaleBarOf } from './workout-finale';
 import { FingeredBar, exerciseFingeringOf } from './workout-fingering';
-import { EXERCISE_RHYTHMS, barRhythmOf } from './workout-rhythm';
+import { EXERCISE_RHYTHMS, barRhythmOf, barValuesOf } from './workout-rhythm';
 
 /**
  * A Mode Workout, built (design, Part 1): ten exercises of a mode over its loop, as one composer score with an exercise
@@ -62,8 +67,15 @@ import { EXERCISE_RHYTHMS, barRhythmOf } from './workout-rhythm';
  *
  * When a family has no form in the mode, or cannot be fingered on the tuning, the nearest earlier family stands in at
  * this exercise's rhythm - skipping one whose own exercise is already at this rhythm, which would be the same exercise
- * twice, and one that has already stood in. Exercise 10's written finale arrives in W3; until then triad pairs in
- * sextuplets stand in for it.
+ * twice, and one that has already stood in.
+ *
+ * ## The finale
+ *
+ * Exercise 10 is the mode's written finale (`ModeWorkoutData.finale`, W3): runs that land, one bar per loop chord, so
+ * its bars hold as many notes as the writing gives them and each note keeps its own value. It sits in the octave that
+ * puts its average pitch nearest the instrument's centre, then an octave down or up, like a family. It is written
+ * against the shipped loop only: over an edited loop, or where no position takes it, triad pairs in sextuplets stand
+ * in - or, failing those, the nearest earlier family - and the list says why.
  */
 
 /** Where the characteristic note is centred, by instrument: D4 on guitar, A2 on bass. */
@@ -84,8 +96,8 @@ const FOUR_FOUR: TimeSignature = { numerator: 4, denominator: 4, isCommon: false
 /** General MIDI programs, zero-based: steel-string guitar, fingered electric bass. */
 const PROGRAMS = { guitar: 25, bass: 33 } as const;
 
-/** What the list calls a family when it has to explain a stand-in. */
-export const FAMILY_NAMES: Readonly<Record<WorkoutFamily, string>> = {
+/** What the list calls a family, or the finale, when it has to explain a stand-in. */
+export const FAMILY_NAMES: Readonly<Record<ExerciseKind, string>> = {
   resolve: 'Resolving the characteristic note',
   descend: 'Descending through it',
   holdingTriad: 'The triad that holds it',
@@ -94,10 +106,11 @@ export const FAMILY_NAMES: Readonly<Record<WorkoutFamily, string>> = {
   seventhArpeggios: 'Seventh arpeggios',
   pentatonicPlus: 'The pentatonic plus it',
   substitutePentatonic: 'A substitute pentatonic',
-  enclosure: 'Enclosing it'
+  enclosure: 'Enclosing it',
+  finale: 'The finale'
 };
 
-/** What stands in for exercise 10 until the mode's written finale lands (W3). */
+/** What is tried first when the finale cannot stand: triad pairs, the run the finales lean on most. */
 const FINALE_STAND_IN: WorkoutFamily = 'triadPairs';
 
 /** The chord Hear it plays under: the mode's own tonic triad. */
@@ -122,6 +135,8 @@ interface WorkoutContext {
   /** The characteristic note's step in its home octave. */
   homeStep: number;
   chords: LoopContext[];
+  /** What the mode ships with - its loop and finale - or null for a mode the workout has no entry for. */
+  data: ModeWorkoutData | null;
 }
 
 interface LoopContext {
@@ -138,10 +153,11 @@ interface ScoreSection {
   bars: BarDoc[];
 }
 
-/** An exercise's notes before they are written: MIDI per call bar, and where each is fingered. */
+/** An exercise's notes before they are written: MIDI per call bar, where each is fingered, and each one's value. */
 interface BuiltLines {
   bars: number[][];
   fingering: FingeredBar[];
+  values: NoteValue[][];
 }
 
 /** The workout for a mode, key, loop and instrument. Throws when the mode does not have exactly one characteristic note. */
@@ -153,33 +169,30 @@ export function modeWorkout(inputs: WorkoutInputs, scales: WorkoutScales): ModeW
 
   for (let index = 0; index < EXERCISE_RHYTHMS.length; index++) {
     const rhythm = EXERCISE_RHYTHMS[index];
-    const isFinale = index === WORKOUT_FAMILIES.length;
-    const slotFamily = isFinale ? FINALE_STAND_IN : WORKOUT_FAMILIES[index];
+    const slot: ExerciseKind = index < WORKOUT_FAMILIES.length ? WORKOUT_FAMILIES[index] : 'finale';
 
-    let family = slotFamily;
-    let replaces: WorkoutFamily | null = null;
-    let notice: string | null = isFinale
-      ? `The written finale for ${scales.modeName} is still to come; triad pairs in sextuplets stand in.`
-      : null;
-    let built = linesOf(context, family, rhythm);
+    let kind: ExerciseKind = slot;
+    let replaces: ExerciseKind | null = null;
+    let notice: string | null = null;
+    let built = slot === 'finale' ? finaleLinesOf(context) : linesOf(context, slot, rhythm);
 
     if (typeof built === 'string') {
       const reason = built;
       const standIn = standInFor(context, index, rhythm, standIns);
-      family = standIn.family;
+      kind = standIn.family;
       built = standIn.lines;
-      replaces = slotFamily;
-      standIns.add(family);
-      notice = `${FAMILY_NAMES[slotFamily]} has no form here: ${reason}. ${FAMILY_NAMES[family]} stands in, at this exercise's rhythm.`;
+      replaces = slot;
+      standIns.add(standIn.family);
+      notice = `${FAMILY_NAMES[slot]} has no form here: ${reason}. ${FAMILY_NAMES[standIn.family]} stands in, at this exercise's rhythm.`;
     }
 
     const leadInBar = index * EXERCISE_BARS;
-    const calls = callNotesOf(context, built, family === 'arpeggioOnTop');
+    const calls = callNotesOf(context, built, kind === 'arpeggioOnTop');
     exercises.push({
       number: index + 1,
-      family,
+      family: kind,
       replaces,
-      title: isFinale && replaces === null ? 'Finale: triad pairs in sextuplets' : titleOf(context, family),
+      title: titleOf(context, kind),
       rhythm,
       notice,
       leadInBar,
@@ -187,7 +200,7 @@ export function modeWorkout(inputs: WorkoutInputs, scales: WorkoutScales): ModeW
       calls,
       windows: built.fingering.map(bar => bar.window)
     });
-    exerciseBars.push(exerciseBarsOf(calls, rhythm));
+    exerciseBars.push(exerciseBarsOf(calls, built.values));
   }
 
   const sections = exercises.map((exercise, index) => ({ marker: `${exercise.number}`, title: exercise.title, bars: exerciseBars[index] }));
@@ -226,7 +239,7 @@ export function hearIt(inputs: WorkoutInputs, scales: WorkoutScales): HearIt {
     const section: ScoreSection = {
       marker: 'Hear it',
       title: `${scales.compareWithName}, then ${scales.modeName}`,
-      bars: calls.map(call => callBarOf(call, HEAR_IT_RHYTHM))
+      bars: calls.map(call => callBarOf(call, barValuesOf(HEAR_IT_RHYTHM)))
     };
     return {
       score: scoreOf(context, `Hear it: ${scales.modeName}`, [section]),
@@ -262,7 +275,8 @@ function workoutContextOf(inputs: WorkoutInputs, scales: WorkoutScales): Workout
     characteristic,
     characteristicLabel: degreeLabelOf(scales.mode, characteristic),
     homeStep: homeStepOf(inputs, scales.mode, scales.mode.indexOf(characteristic)),
-    chords
+    chords,
+    data: modeWorkoutDataOf(inputs.modeId)
   };
 }
 
@@ -306,19 +320,65 @@ function linesOf(context: WorkoutContext, family: WorkoutFamily, rhythm: RhythmL
       barStepsOf(cell, notesPerBar).map(step => midiOf(context.inputs.tonic, context.scales.mode, step))
     );
     const fingering = exerciseFingeringOf(context.inputs.tuning, bars, sweep);
-    if (fingering) return { bars, fingering };
+    if (fingering) return { bars, fingering, values: bars.map(() => barValuesOf(rhythm)) };
+  }
+  return 'it cannot be fingered in one position on this tuning';
+}
+
+/**
+ * The mode's written finale over the loop, fingered - or why it cannot stand: none is written, the loop has been
+ * edited, or no position takes it.
+ */
+function finaleLinesOf(context: WorkoutContext): BuiltLines | string {
+  const { inputs, scales, data } = context;
+  if (!data) return 'none is written for this mode';
+  const shipped = data.loop;
+  if (inputs.loop.length !== shipped.length || !inputs.loop.every((chord, at) => sameLoopChord(chord, shipped[at]))) {
+    return 'it is written for the shipped loop';
+  }
+
+  const finaleBars = data.finale.bars.map(finaleBarOf);
+  const octave = registerOctaveOf(inputs, scales.mode, finaleBars.flatMap(bar => bar.steps));
+  for (const offset of OCTAVE_OFFSETS) {
+    const shift = STEPS_PER_OCTAVE * (octave + offset);
+    const bars = finaleBars.map(bar => bar.steps.map(step => midiOf(inputs.tonic, scales.mode, step + shift)));
+    const fingering = exerciseFingeringOf(inputs.tuning, bars, false);
+    if (fingering) return { bars, fingering, values: finaleBars.map(bar => bar.values) };
   }
   return 'it cannot be fingered in one position on this tuning';
 }
 
-/** The nearest earlier family that builds at this rhythm, is not already at this rhythm, and has not stood in. */
+/** The octave that puts a line's average pitch nearest the instrument's centre; the lower one on a tie. */
+function registerOctaveOf(inputs: WorkoutInputs, mode: readonly number[], steps: readonly number[]): number {
+  const centre = REGISTER_CENTRES[inputs.instrument];
+  let best = 0;
+  let bestDistance = Infinity;
+  for (let octave = -2; octave <= 10; octave++) {
+    const total = steps.reduce((sum, step) => sum + midiOf(inputs.tonic, mode, step + STEPS_PER_OCTAVE * octave), 0);
+    const distance = Math.abs(total / steps.length - centre);
+    if (distance < bestDistance) {
+      best = octave;
+      bestDistance = distance;
+    }
+  }
+  return best;
+}
+
+/**
+ * The nearest earlier family that builds at this rhythm, is not already at this rhythm, and has not stood in. For the
+ * finale, `FINALE_STAND_IN` is tried first.
+ */
 function standInFor(
   context: WorkoutContext,
   index: number,
   rhythm: RhythmLevel,
   standIns: ReadonlySet<WorkoutFamily>
 ): { family: WorkoutFamily; lines: BuiltLines } {
-  for (let earlier = Math.min(index, WORKOUT_FAMILIES.length) - 1; earlier >= 0; earlier--) {
+  const earliest = Math.min(index, WORKOUT_FAMILIES.length);
+  const nearest = Array.from({ length: earliest }, (_, at) => earliest - 1 - at);
+  const finaleFirst = WORKOUT_FAMILIES.indexOf(FINALE_STAND_IN);
+  const order = index >= WORKOUT_FAMILIES.length ? [finaleFirst, ...nearest.filter(at => at !== finaleFirst)] : nearest;
+  for (const earlier of order) {
     const family = WORKOUT_FAMILIES[earlier];
     if (EXERCISE_RHYTHMS[earlier] === rhythm || standIns.has(family)) continue;
     const lines = linesOf(context, family, rhythm);
@@ -328,7 +388,7 @@ function standInFor(
 }
 
 /** Every call note, labelled, fingered and picked. */
-function callNotesOf(context: WorkoutContext, built: BuiltLines, sweep: boolean): WorkoutNote[][] {
+function callNotesOf(context: WorkoutContext, built: Pick<BuiltLines, 'bars' | 'fingering'>, sweep: boolean): WorkoutNote[][] {
   const { inputs, scales, key, characteristic } = context;
   return built.bars.map((midis, chordIndex) => {
     const chord = context.chords[chordIndex];
@@ -372,7 +432,7 @@ function picksOf(midis: readonly number[], picked: boolean, sweep: boolean): Wor
   return picks;
 }
 
-function titleOf(context: WorkoutContext, family: WorkoutFamily): string {
+function titleOf(context: WorkoutContext, family: ExerciseKind): string {
   const { scales, key, characteristicLabel: label } = context;
   const nameAt = (interval: number): string => noteLabelOf(scaleNoteSpelling(key, scales.mode, reduceTo(key.tonic + interval, 12)));
   const degreeOfCharacteristic = scales.mode.indexOf(context.characteristic);
@@ -398,6 +458,8 @@ function titleOf(context: WorkoutContext, family: WorkoutFamily): string {
     }
     case 'enclosure':
       return `Enclosing ${label}`;
+    case 'finale':
+      return context.data ? `Finale: ${context.data.finale.title}` : 'Finale';
   }
 }
 
@@ -417,23 +479,22 @@ function workoutBarsOf(leadInBar: number): WorkoutBar[] {
 }
 
 /** The exercise track's 16 bars after the lead-in. Clef and key signature are filled in by `scoreOf`. */
-function exerciseBarsOf(calls: readonly WorkoutNote[][], rhythm: RhythmLevel): BarDoc[] {
+function exerciseBarsOf(calls: readonly WorkoutNote[][], values: readonly (readonly NoteValue[])[]): BarDoc[] {
   const bars: BarDoc[] = [];
-  for (const call of calls) {
-    bars.push(callBarOf(call, rhythm));
+  for (const [chordIndex, call] of calls.entries()) {
+    bars.push(callBarOf(call, values[chordIndex]));
     for (let response = 1; response < BARS_PER_CHORD; response++) bars.push(restBarOf());
   }
   return bars;
 }
 
-/** One bar of notes as tab, each with its label under it - `◆ D♯ ♯4` - and its pick stroke. */
-function callBarOf(call: readonly WorkoutNote[], rhythm: RhythmLevel): BarDoc {
-  const { duration, tuplet } = barRhythmOf(rhythm);
+/** One bar of notes as tab, each at its value with its label under it - `◆ D♯ ♯4` - and its pick stroke. */
+function callBarOf(call: readonly WorkoutNote[], values: readonly NoteValue[]): BarDoc {
   return barOf(
-    call.map(note => ({
-      duration,
+    call.map((note, index) => ({
+      duration: values[index].duration,
       dots: 0,
-      tuplet: tuplet ? { ...tuplet } : null,
+      tuplet: values[index].tuplet ? { ...values[index].tuplet } : null,
       isRest: false,
       notes: [
         {
```

**Step 4: Run it to see it pass** - 48 specs. The every-mode spec builds 21 × 12 × 2 workouts; it takes a few seconds.

**Step 5: Commit**

```powershell
cd client; git add src/app/models/mode-workout.model.ts src/app/services/mode-workout.ts src/app/services/mode-workout.spec.ts
```

Commit message (never stage `client/yarn.lock`):

```
feat: Play each mode's written finale as exercise 10

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

---

### Task 5: Verify the whole

**Step 1: Full suite and build**

```powershell
cd client; npx ng test --watch=false --browsers=ChromeHeadless
```

Expected: every spec passes - 4,782 when this was planned (W2 left 4,686; W3 adds 96).

```powershell
cd client; npx ng build
```

Expected: no errors; the `/workout` chunk grows to about 52 kB (the finales are data).

**Step 2: In the browser** (`npm start`, then `/workout`). These were each checked while proving the plan:

1. A Lydian, guitar: the list's last line is **10 Finale: the floating ♯4**, with no `*`.
2. Select it. The first call bar (score bar 2) shows two beats of sextuplets (two `6` brackets), two eighths and a quarter; the quarter's label
   is `◆ D♯ ♯4`. The four call bars differ in length - 15, 15, 13 and 13 notes.
3. Change any loop chord: exercise 10 becomes **Triad pairs: B and C♯** with `*`, and the notice reads "The finale has
   no form here: it is written for the shipped loop. Triad pairs stands in, at this exercise's rhythm." Reset loop
   brings the finale back.
4. Bass: the finale is drawn on four strings, low in the neck, the ♯4 amber.

Labels crowd in a sextuplet run, as they did in W2's sextuplet stand-in; they stay legible at the page's width but
touch. Not a W3 change.

---

### Task 6: The ear check - the user's, by hand

The design asks for every finale to be **checked by ear**. Nobody has heard these yet; the specs only prove they obey
the rules. Hand this table to the user and record what they say. A check not done is recorded as not done, never as
passed.

**How:** on `/workout`, pick the mode (any key; A is fine), guitar, select exercise 10, Once, Metronome off, Play. Listen
to the four call bars over the loop. For each finale: does it sound like the mode, does each landing settle on its
chord, and is there a bar that trips?

| # | Mode | Loop | Finale | Heard? Notes |
|---|---|---|---|---|
| 1 | `ionian` | I IV I ii | the 4, leaning on the 3 | |
| 2 | `dorian` | i IV i ii | the bright 6 | |
| 3 | `phrygian` | i ♭II i ♭vii | the ♭2 over the tonic | |
| 4 | `lydian` | I II I vii | the floating ♯4 | |
| 5 | `mixolydian` | I ♭VII I v | the ♭7 against the tonic | |
| 6 | `aeolian` | i iv i ♭VI | the ♭6, falling to 5 | |
| 7 | `locrian` | i° ♭II i° ♭vii | the ♭5 at home | |
| 8 | `melodicMinorMode1` | i V i ♭III+ | the ♮7 over minor | |
| 9 | `dorianB2` | i ♭vii i v° | the ♭2 under Dorian | |
| 10 | `lydianAugmented` | I+ vi I+ III | the ♯5, augmented | |
| 11 | `lydianDominant` | I II I ♭VII+ | the ♯4 on a dominant | |
| 12 | `mixolydianB6` | I iv I ii° | the ♭6 in a major key | |
| 13 | `locrianNat2` | i° ♭VII i° ♭V+ | the ♮2 that lifts Locrian | |
| 14 | `superLocrian` | i° ♭ii i° ♭vii° | the ♭4, heard as a third | |
| 15 | `harmonicMinorMode1` | i V i ♭III+ | the leading tone over minor | |
| 16 | `locrianNat6` | i° IV i° ♭II+ | the ♮6 in the dark | |
| 17 | `ionianAugmented` | I+ vi I+ III | the ♯5 in major | |
| 18 | `dorianSharp4` | i II i ♭VII+ | the ♯4 in minor | |
| 19 | `phrygianDominantMode` | I iv I ♭VI+ | the major third over ♭2 | |
| 20 | `lydianSharp2` | I VII I V+ | the ♯2 beside the ♯4 | |
| 21 | `ultraLocrian` | i° ♭v i° ♭iii° | the 𝄫7, a diminished seventh | |

**Fixing a bar:** edit its line in `client/src/app/services/mode-workout.data.ts` and run `mode-workout.data.spec.ts` and
`mode-workout.spec.ts`; they say at once if the new line breaks a rule or will not finger. While W3 is unreleased the
generator version stays 2; once it is on main, a change to any finale bumps `MODE_WORKOUT_GENERATOR_VERSION`.
Commit fixes as `fix: Rewrite the <mode> finale's bar <n> after hearing it`.

---

### Task 7: Record W3 in the design

**Files:**
- Modify: `docs/plans/2026-12-01-mode-workout-design.md`

**Step 1:** Change the status line to say W3 is implemented and on main, with its date, linking this plan.

**Step 2:** Append `## What building W3 corrected`: the three corrections under "Corrections to the design" above,
anything the build itself turned up, and the ear check from Task 6 - which finales were heard, which were rewritten, and
which are still owed.

**Step 3: Commit and push to main** (no PR)

```powershell
git add docs/plans/2026-12-01-mode-workout-design.md
```

Commit message:

```
docs: Record Mode Workout W3 - what shipped and what building it corrected

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

Then merge the branch to main and push.
