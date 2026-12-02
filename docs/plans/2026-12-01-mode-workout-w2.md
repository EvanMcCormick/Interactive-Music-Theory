# Mode Workout W2: the page — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** A `/workout` page that plays the W1 generator's exercises call and response over the loop - tab coloured and
labelled, a turn frame over the bar being played, the neck lighting each note - with Hear it, loop editing from the
mode's own chords, and Open in Composer.

**Architecture:** `WorkoutService` (root) holds what the page has chosen and derives the page from it through pure
modules: `workout-tunings`, `workout-scales`, `workout-page`, `workout-views`, and the generator, which gains Hear it and
the ◆/◇ marks. The page renders one exercise at a time - a 17-bar slice - in `WorkoutScoreComponent`, which owns its
own alphaTab instance through a component-level `AlphaTabService`. `WorkoutNeckComponent` is a small presentational SVG.

**Tech Stack:** Angular 21 standalone components (OnPush), TypeScript 5.9 strict, RxJS `BehaviorSubject`, alphaTab 1.8
(`NoteStyle`, `playedBeatChanged`, `playerFinished`, `midiLoaded`, the bounds lookup), Jasmine/Karma.

**Design:** `docs/plans/2026-12-01-mode-workout-design.md`, Part 2. W1 (the generator) is on main since 2026-12-01.

**Proven first.** Every file below was written and run in the worktree before this plan: all 4,686 specs green, the
production build clean, and the page driven in a browser (Task 11 lists what was checked). The code here is that code.

---

## Decisions

Two were the user's (2026-12-01):

| Question | Decision |
|---|---|
| Which chords can a loop hold? | **The mode's own chords**: its seven triads and its seven sevenths (`diatonicChordsOf` at 3 and 7). Not the palette's whole vocabulary. |
| What does Open in Composer send? | **The exercise on screen**: its 17 bars, both tracks, as a new composition. Not all 170 bars. |

The rest were settled while proving the code:

- **One exercise is drawn at a time** (`exerciseViewOf`, a 17-bar slice of the workout's score). The player plays
  exactly what is on screen, so there is no playback range to keep in step, and alphaTab lays out 17 bars, not 170.
- **No hidden shared player.** The design had the page mount the composer's player hidden, shared with songwriting S2.
  A component-level `providers: [AlphaTabService]` - the transcription review's precedent - gives the page an alphaTab
  instance of its own, visible, with count-in, metronome, loop and the guitar sound for free. S2 can take the pattern.
- **Only the exercise track is drawn.** The chords track still sounds: alphaTab builds its MIDI from every track of the
  score, not the rendered ones (checked: note-ons on channels 0 and 2 with only track 0 drawn). The frame names the
  chord instead: `MY TURN · B Maj`.
- **Labels sit above the tab,** where alphaTab draws a beat's lyrics. The design said under; above reads as well.
- **The neck is a new component,** `WorkoutNeckComponent`, not the fretboard page's `FretboardComponent`, which draws
  the whole instrument the fretboard page has selected and would have to learn a window, a tuning and a lit note. It is
  drawn **above** the score: 17 bars run to four systems, and below them the neck is out of sight while it plays.
- **The score scrolls in its own box** (`max-height: 60vh`), and alphaTab's cursor-follow scrolls that box
  (`player.scrollElement`), never the page.
- **The metronome is a toggle, and there is no separate count-in.** Every exercise opens with a bar of rest; with the
  metronome on, that bar is the count-in.
- **Play once, loop, or run all ten.** `playerFinished` fires at **every pass while looping** (alphaTab raises it before
  jumping back), so the page ignores it while looping. Run-all puts the next exercise on screen and plays it once its
  MIDI has loaded (`onMidiLoaded`) - a `play()` straight after `renderScore` would play the old score.
- **Space plays and pauses** - except on a field, a select or a button, where Space already does something.
- **Hear it plays both scales over the mode's tonic triad.** For Locrian, Phrygian's ♮5 clashes with the diminished
  chord; that is the point of hearing it.
- **Bass tunings are an octave down from the tuning table.** `MusicTheoryService`'s bass table is written an octave
  above sounding (its low E is E2); the workout plays sounding pitch, as `STANDARD_BASS_TUNING` does.
- **Section markers are hidden in the render** (they collide with the labels above the first call); the score's title
  names the exercise. The `ScoreDoc` keeps them, so the composer shows them.
- **Tempo** opens at 60, the tempo ladder's first step (Part 4), and accepts the composer's 20-400.
- **Page state lives in a root service:** leaving for the composer and coming back finds the same workout. It is not
  persisted across reloads; W4 keeps history.
- **Names come from the scale list:** `Ionian (Major), up`, `B Maj`, `iv°` (the app's numerals are the mode's own).
- **Exercise 10 is still the generated stand-in** until W3, and a loop change regenerates it with the rest.

## Corrections to the design (Task 12 writes them in)

1. The page draws one exercise at a time, in its own alphaTab instance; no hidden shared player.
2. Labels are above the tab.
3. A new neck component, above the score, replaces `FretboardComponent`.
4. The metronome toggle doubles as the count-in; the lead-in bar is the count.
5. Only the exercise track is drawn; the frame names the chord.

---

## Before you start

- Work in a worktree on a `feature/mode-workout-w2` branch from `origin/main`, and run `npm ci` in `client/` there.
  `npm ci` rewrites `client/yarn.lock`: restore it (`git checkout -- client/yarn.lock`) and never commit it.
- Focused specs: `cd client; npx ng test --watch=false --browsers=ChromeHeadless --include="<spec path>"`.
- Type-check specs: `cd client; npx tsc -p tsconfig.spec.json --noEmit`; the app: `npx tsc -p tsconfig.app.json --noEmit`.
- The repo's conventions apply: standalone components, OnPush, pure modules named for what they return, `takeUntil`
  for subscriptions, nothing over 1,000 lines, interval arrays never edited.

---

### Task 1: The workout's tunings

The workout offers every tuning the app's tables define, for the string counts each instrument supports, as open-string
MIDI. `MusicTheoryService` keeps its tables private and `getTunings()` returns only the fretboard's current instrument,
so it gains a read-only copy-out.

**Files:**
- Modify: `client/src/app/services/music-theory.service.ts` (after `getTunings`)
- Create: `client/src/app/services/workout-tunings.ts`
- Test: `client/src/app/services/workout-tunings.spec.ts`

**Step 1: Write the failing test**

```typescript
// src/app/services/workout-tunings.spec.ts
import { STANDARD_BASS_TUNING, STANDARD_GUITAR_TUNING } from '../models/composer.model';
import { WorkoutInstrument } from '../models/mode-workout.model';
import { MusicTheoryService } from './music-theory.service';
import { WorkoutTuning, workoutTuningsOf } from './workout-tunings';

describe('workoutTuningsOf', () => {
  const music = new MusicTheoryService();
  const tuningsOf = (instrument: WorkoutInstrument): WorkoutTuning[] =>
    workoutTuningsOf(instrument, music.getInstrumentTunings(instrument === 'guitar' ? 'guitar' : 'bassGuitar'));

  it('reads standard guitar as the composer standard tuning', () => {
    const tunings = tuningsOf('guitar');
    expect(tunings.find(tuning => tuning.id === 'standardGuitar-6')).toEqual({
      id: 'standardGuitar-6',
      label: 'Standard, 6 strings',
      tuning: STANDARD_GUITAR_TUNING
    });
    expect(tunings.find(tuning => tuning.id === 'standardGuitar-7')?.tuning).toEqual([...STANDARD_GUITAR_TUNING, 35]);
  });

  it('reads standard bass at sounding pitch, an octave below the table: the composer standard bass tuning', () => {
    const tunings = tuningsOf('bass');
    expect(tunings.find(tuning => tuning.id === 'standard-4')?.tuning).toEqual(STANDARD_BASS_TUNING);
    expect(tunings.find(tuning => tuning.id === 'standard-5')?.tuning).toEqual([...STANDARD_BASS_TUNING, 23]);
  });

  it('offers only the instrument string counts', () => {
    const counts = (instrument: WorkoutInstrument): number[] => [...new Set(tuningsOf(instrument).map(tuning => tuning.tuning.length))];
    expect(counts('guitar')).toEqual([6, 7, 8]);
    expect(counts('bass')).toEqual([4, 5, 6]);
  });

  it('hands out copies: the fretboard selection and tables are untouched', () => {
    const before = music.getTunings();
    const copy = music.getInstrumentTunings('bassGuitar');
    copy['standard'].name = 'changed';
    expect(music.getInstrumentTunings('bassGuitar')['standard'].name).toBe('Standard');
    expect(music.getTunings()).toBe(before);
  });
});
```

**Step 2: Run it to see it fail**

```powershell
cd client; npx ng test --watch=false --browsers=ChromeHeadless --include="src/app/services/workout-tunings.spec.ts"
```

Expected: compile error - `workout-tunings` and `getInstrumentTunings` do not exist.

**Step 3: Implement**

```diff
diff --git a/client/src/app/services/music-theory.service.ts b/client/src/app/services/music-theory.service.ts
index f52a263..f95abb2 100644
--- a/client/src/app/services/music-theory.service.ts
+++ b/client/src/app/services/music-theory.service.ts
@@ -644,6 +644,14 @@ export class MusicTheoryService {
     return this.tunings;
   }
 
+  /**
+   * An instrument's tunings, whichever instrument the fretboard has selected. A copy, so a page that only reads them
+   * (the Mode Workout) can neither change the selection nor reach back into the table.
+   */
+  getInstrumentTunings(instrumentId: 'guitar' | 'bassGuitar'): Tunings {
+    return structuredClone(instrumentId === 'guitar' ? this.guitarTunings : this.bassTunings);
+  }
+
   getCurrentScales(): Scale[] {
     const state = this.state.getValue();
     const category = this.scaleCategories.find(cat => cat.id === state.selectedCategory);
```

```typescript
// src/app/services/workout-tunings.ts
import { WorkoutInstrument } from '../models/mode-workout.model';
import { Tunings } from '../models/music-theory.model';

/**
 * The tunings the Mode Workout offers, from the app's own tuning tables (design, decision 5): every tuning the table
 * defines for each string count the instrument supports, as open-string MIDI notes, string 1 (the highest) first - the
 * order `StaffDoc.tuning` and the generator take. Pure.
 */

export interface WorkoutTuning {
  /** `<table key>-<string count>`: `'standardGuitar-6'`. */
  id: string;
  /** `'Standard, 6 strings'`. */
  label: string;
  /** Open-string MIDI, highest string first. */
  tuning: number[];
}

/** C-1 is MIDI 0, so a note in octave n sits at (n + 1) * 12 above its pitch class. */
const OCTAVE_SIZE = 12;

/** The string counts the workout offers: the fretboard's own (`Instrument.supportedStringCounts`). */
export const WORKOUT_STRING_COUNTS: Readonly<Record<WorkoutInstrument, readonly number[]>> = {
  guitar: [6, 7, 8],
  bass: [4, 5, 6]
};

/**
 * Octaves from the table's pitch to the sounding one. The bass table is written as bass parts are, an octave above
 * where it sounds - its low E is E2, the guitar's low E - and the workout plays sounding pitch, as the composer's
 * `STANDARD_BASS_TUNING` does.
 */
const WRITTEN_OCTAVES_UP: Readonly<Record<WorkoutInstrument, number>> = { guitar: 0, bass: 1 };

/**
 * Every tuning in `tunings` - an instrument's table, `MusicTheoryService.getInstrumentTunings` - with a string set for
 * one of the instrument's string counts, in table order then string-count order. A string set without octaves cannot
 * be placed and is left out.
 */
export function workoutTuningsOf(instrument: WorkoutInstrument, tunings: Tunings): WorkoutTuning[] {
  const found: WorkoutTuning[] = [];
  const shift = WRITTEN_OCTAVES_UP[instrument] * OCTAVE_SIZE;
  for (const [key, tuning] of Object.entries(tunings)) {
    for (const count of WORKOUT_STRING_COUNTS[instrument]) {
      const strings = tuning.strings[`${count}`];
      if (!strings?.octaves || strings.octaves.length !== strings.notes.length) continue;
      const octaves = strings.octaves;
      found.push({
        id: `${key}-${count}`,
        label: `${tuning.name}, ${count} strings`,
        tuning: strings.notes.map((note, index) => (octaves[index] + 1) * OCTAVE_SIZE + note - shift)
      });
    }
  }
  return found;
}
```

**Step 4: Run it to see it pass** - the same command; 4 specs pass.

**Step 5: Commit**

```powershell
cd client; git add src/app/services/music-theory.service.ts src/app/services/workout-tunings.ts src/app/services/workout-tunings.spec.ts
```

Commit message (never stage `client/yarn.lock`):

```
feat: Offer the Mode Workout every tuning in the app, at sounding pitch

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

---

### Task 2: Resolve a mode's scales for the page

W1's spec helper resolved `WorkoutScales` itself "the way W2 will"; this makes that a real module the page and the
helper share, and adds the comparison's name, which Hear it prints.

**Files:**
- Modify: `client/src/app/models/mode-workout.model.ts` (`WorkoutScales` only - the `HearIt` interface in the same diff is Task 3's)
- Create: `client/src/app/services/workout-scales.ts`
- Modify: `client/src/app/services/mode-workout.spec-helper.ts`
- Test: `client/src/app/services/workout-scales.spec.ts`

**Step 1: Write the failing test**

```typescript
// src/app/services/workout-scales.spec.ts
import { MusicTheoryService } from './music-theory.service';
import { ProgressionKeyContext } from './progression-key-context';
import { workoutScalesOf } from './workout-scales';

describe('workoutScalesOf', () => {
  const keys = new ProgressionKeyContext(new MusicTheoryService());

  it('resolves a mode and its comparison from the scale list, spelt for the key', () => {
    expect(workoutScalesOf(keys, 'lydian', 9)).toEqual({
      modeName: 'Lydian',
      mode: [0, 2, 4, 6, 7, 9, 11],
      compareWith: [0, 2, 4, 5, 7, 9, 11],
      compareWithName: 'Ionian (Major)',
      preferSharps: true
    });
    expect(workoutScalesOf(keys, 'lydian', 1)?.preferSharps).toBeFalse();
  });

  it('is null for a mode with no workout', () => {
    expect(workoutScalesOf(keys, 'majorPentatonic', 0)).toBeNull();
    expect(workoutScalesOf(keys, 'nope', 0)).toBeNull();
  });
});
```

**Step 2: Run it to see it fail**

```powershell
cd client; npx ng test --watch=false --browsers=ChromeHeadless --include="src/app/services/workout-scales.spec.ts"
```

Expected: compile error - no `workout-scales`.

**Step 3: Implement.** Add `compareWithName` to `WorkoutScales` (the first hunk below), write the module, and have the
helper delegate to it.

```diff
diff --git a/client/src/app/models/mode-workout.model.ts b/client/src/app/models/mode-workout.model.ts
index 6b0468c..d5ccfe9 100644
--- a/client/src/app/models/mode-workout.model.ts
+++ b/client/src/app/models/mode-workout.model.ts
@@ -59,6 +59,8 @@ export interface WorkoutScales {
   mode: readonly number[];
   /** The comparison scale's intervals. */
   compareWith: readonly number[];
+  /** The comparison scale's display name: `'Ionian'`. Hear it names what it plays. */
+  compareWithName: string;
   /** How the key spells its notes (`ProgressionKeyContext.spellingFor`). */
   preferSharps: boolean;
 }
@@ -139,3 +141,18 @@ export interface ModeWorkout {
   /** The mode's characteristic note: its interval from the tonic, and its degree label (`'♯4'`). */
   characteristic: { interval: number; label: string };
 }
+
+/**
+ * Hear it (design, Part 2): over the mode's tonic triad, the comparison scale up and down, then the mode up and down,
+ * one octave in eighths from the tonic nearest the instrument's centre - so the characteristic note is heard as the one
+ * that changed. A lead-in bar, then four bars, scored like an exercise.
+ */
+export interface HearIt {
+  score: ScoreDoc;
+  /** One list of notes per bar after the lead-in, as an exercise's `calls`. */
+  calls: WorkoutNote[][];
+  /** The lowest fret of each bar's position window. */
+  windows: number[];
+  /** What each bar plays: `'Ionian, up'`. */
+  labels: string[];
+}
```

```typescript
// src/app/services/workout-scales.ts
import { WorkoutScales } from '../models/mode-workout.model';
import { modeWorkoutDataOf } from './mode-workout.data';
import { ProgressionKeyContext } from './progression-key-context';

/**
 * What the generator is handed for a mode in a key (`WorkoutScales`), resolved through `ProgressionKeyContext` over the
 * app's scale list - so neither the page nor a spec ever carries its own copy of an interval array. Null for a mode
 * with no shipped workout, or whose comparison the scale list does not have.
 */
export function workoutScalesOf(keys: ProgressionKeyContext, modeId: string, tonic: number): WorkoutScales | null {
  const data = modeWorkoutDataOf(modeId);
  const scale = keys.findScale(modeId);
  const compare = data ? keys.findScale(data.compareWith) : null;
  if (!data || !scale || !compare) return null;
  return {
    modeName: scale.name,
    mode: scale.intervals,
    compareWith: compare.intervals,
    compareWithName: compare.name,
    preferSharps: keys.spellingFor(tonic, modeId, scale, scale.preferSharps)
  };
}
```

```diff
diff --git a/client/src/app/services/mode-workout.spec-helper.ts b/client/src/app/services/mode-workout.spec-helper.ts
index ec79e57..c38daae 100644
--- a/client/src/app/services/mode-workout.spec-helper.ts
+++ b/client/src/app/services/mode-workout.spec-helper.ts
@@ -3,6 +3,7 @@ import { WorkoutInputs, WorkoutInstrument, WorkoutScales } from '../models/mode-
 import { modeWorkoutDataOf } from './mode-workout.data';
 import { MusicTheoryService } from './music-theory.service';
 import { ProgressionKeyContext } from './progression-key-context';
+import { workoutScalesOf as resolvedScalesOf } from './workout-scales';
 
 /**
  * Scales and inputs for Mode Workout specs, resolved the way the page will resolve them (W2): through
@@ -18,17 +19,11 @@ export function intervalsOf(scaleId: string): readonly number[] {
   return scale.intervals;
 }
 
-/** What W2 will hand `modeWorkout` for a mode in a key. */
+/** What the page hands `modeWorkout` for a mode in a key (`workoutScalesOf`); throws where it would get null. */
 export function workoutScalesOf(modeId: string, tonic: number): WorkoutScales {
-  const data = modeWorkoutDataOf(modeId);
-  const scale = keys.findScale(modeId);
-  if (!data || !scale) throw new Error(`No workout for '${modeId}'`);
-  return {
-    modeName: scale.name,
-    mode: scale.intervals,
-    compareWith: intervalsOf(data.compareWith),
-    preferSharps: keys.spellingFor(tonic, modeId, scale, scale.preferSharps)
-  };
+  const scales = resolvedScalesOf(keys, modeId, tonic);
+  if (!scales) throw new Error(`No workout for '${modeId}'`);
+  return scales;
 }
 
 /** A mode's shipped workout in a key, on standard guitar or bass, at 100 BPM. */
```

**Step 4: Run it, and W1's specs, to see them pass**

```powershell
cd client; npx ng test --watch=false --browsers=ChromeHeadless --include="src/app/services/workout-scales.spec.ts" --include="src/app/services/mode-workout.spec.ts"
```

**Step 5: Commit**

```powershell
cd client; git add src/app/models/mode-workout.model.ts src/app/services/workout-scales.ts src/app/services/workout-scales.spec.ts src/app/services/mode-workout.spec-helper.ts
```

Commit message (never stage `client/yarn.lock`):

```
feat: Resolve a Mode Workout's scales in one place, with the comparison's name

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

---

### Task 3: The generator marks the characteristic note, and builds Hear it

Two changes to `mode-workout.ts`:

- A characteristic note's label is prefixed **◆** over a chord that lacks it and **◇** inside one that holds it.
- **`hearIt(inputs, scales)`**: a lead-in bar, then the comparison up and down and the mode up and down, one octave in
  eighths from the tonic nearest the instrument's centre, over the tonic triad, fingered like an exercise (octave
  offsets 0, -1, +1).

Both share code with the exercises: `callBarOf` writes one bar of notes (split out of `exerciseBarsOf`), and `scoreOf`
takes **sections** - a marker, a title and bars - instead of exercises, so Hear it is one section and the workout ten.

**Files:**
- Modify: `client/src/app/models/mode-workout.model.ts` (the `HearIt` interface - the second hunk of Task 2's diff)
- Modify: `client/src/app/services/mode-workout.ts`
- Test: `client/src/app/services/mode-workout.spec.ts`

**Step 1: Write the failing tests.** The lyric expectation gains its marks, a new spec checks ◆ and ◇, and a new
`describe('hearIt')` checks A Lydian on guitar and fingers both scales in every mode, key and instrument.

```diff
diff --git a/client/src/app/services/mode-workout.spec.ts b/client/src/app/services/mode-workout.spec.ts
index 62ba6f0..d105fd4 100644
--- a/client/src/app/services/mode-workout.spec.ts
+++ b/client/src/app/services/mode-workout.spec.ts
@@ -1,6 +1,6 @@
 import { BeatDoc } from '../models/composer.model';
 import { ModeWorkout, WorkoutInstrument } from '../models/mode-workout.model';
-import { modeWorkout } from './mode-workout';
+import { hearIt, modeWorkout } from './mode-workout';
 import { MODE_WORKOUTS } from './mode-workout.data';
 import { workoutInputsOf, workoutScalesOf } from './mode-workout.spec-helper';
 import { CHARACTERISTIC_FAMILIES } from './workout-families';
@@ -45,6 +45,14 @@ describe('modeWorkout', () => {
       expect(call[0].role).toBe('chordTone');
     });
 
+    it('marks the characteristic note under the tab: ◆ over a chord that lacks it, ◇ inside one that holds it', () => {
+      const lyricsAt = (chordIndex: number): (string | null)[] =>
+        workout.score.tracks[0].staves[0].bars[first.bars[chordIndex * 4].barIndex].voices[0].beats.map(beat => beat.lyrics);
+      expect(lyricsAt(0)[0]).toBe('◆ D♯ ♯4');
+      expect(lyricsAt(1)[0]).toBe('◇ D♯ 3');
+      expect(lyricsAt(1)[1]).toBe('C♯ 2');
+    });
+
     it('spells G♯ minor\'s notes from its root', () => {
       expect(first.calls[3].map(note => note.interval)).toEqual(['5', '4', '5', '♭3']);
     });
@@ -122,7 +130,7 @@ describe('modeWorkout', () => {
     it('writes each call note as tab, with its name and interval under it and its pick stroke', () => {
       const exercise = workout.exercises[0];
       const beats = beatsOf(exercise.bars[0].barIndex);
-      expect(beats.map(beat => beat.lyrics)).toEqual(['D♯ ♯4', 'C♯ 3', 'D♯ ♯4', 'E 5']);
+      expect(beats.map(beat => beat.lyrics)).toEqual(['◆ D♯ ♯4', 'C♯ 3', '◆ D♯ ♯4', 'E 5']);
       expect(beats.map(beat => beat.notes[0].pitch)).toEqual(
         exercise.calls[0].map(note => ({ kind: 'fretted', string: note.string, fret: note.fret }))
       );
@@ -228,3 +236,61 @@ describe('modeWorkout', () => {
     }
   });
 });
+
+describe('hearIt', () => {
+  const A = 9;
+
+  describe('A Lydian on guitar', () => {
+    const heard = hearIt(workoutInputsOf('lydian', A, 'guitar'), workoutScalesOf('lydian', A));
+    const exercise = heard.score.tracks[0].staves[0].bars;
+
+    it('plays Ionian up and down, then Lydian, from the A nearest the guitar centre', () => {
+      expect(heard.labels).toEqual(['Ionian (Major), up', 'Ionian (Major), down', 'Lydian, up', 'Lydian, down']);
+      expect(heard.calls.map(call => call.map(note => note.midi))).toEqual([
+        [57, 59, 61, 62, 64, 66, 68, 69],
+        [69, 68, 66, 64, 62, 61, 59, 57],
+        [57, 59, 61, 63, 64, 66, 68, 69],
+        [69, 68, 66, 64, 63, 61, 59, 57]
+      ]);
+    });
+
+    it('marks only the Lydian ♯4, and names the D it replaces', () => {
+      expect(heard.calls[0][3].name).toBe('D');
+      expect(heard.calls[0][3].interval).toBe('4');
+      expect(heard.calls[0].every(note => note.characteristic === null)).toBeTrue();
+      expect(heard.calls[2][3].characteristic).toBe('over');
+      expect(exercise[3].voices[0].beats[3].lyrics).toBe('◆ D♯ ♯4');
+    });
+
+    it('scores a lead-in and four bars of eighths over the tonic triad', () => {
+      expect(heard.score.title).toBe('Hear it: Lydian');
+      expect(heard.score.masterBars.length).toBe(5);
+      expect(heard.score.masterBars[0].section).toEqual({ marker: 'Hear it', text: 'Ionian (Major), then Lydian' });
+      expect(exercise[0].voices[0].beats.every(beat => beat.isRest)).toBeTrue();
+      expect(exercise.slice(1).every(bar => bar.voices[0].beats.length === 8)).toBeTrue();
+      const chords = heard.score.tracks[1].staves[0].bars;
+      expect(chords.length).toBe(5);
+      expect(chords[0].voices[0].beats.every(beat => beat.isRest)).toBeTrue();
+      expect(chords.slice(1).every(bar => bar.voices[0].beats.some(beat => !beat.isRest))).toBeTrue();
+    });
+  });
+
+  it('fingers both scales in every mode, key and instrument', () => {
+    for (const entry of MODE_WORKOUTS) {
+      for (let tonic = 0; tonic < 12; tonic++) {
+        for (const instrument of ['guitar', 'bass'] as const) {
+          const where = `${entry.modeId} on ${tonic}, ${instrument}`;
+          const heard = hearIt(workoutInputsOf(entry.modeId, tonic, instrument), workoutScalesOf(entry.modeId, tonic));
+          expect(heard.calls.length).withContext(where).toBe(4);
+          heard.calls.forEach((call, index) => {
+            for (const note of call) {
+              expect(note.fret).withContext(where).toBeGreaterThanOrEqual(heard.windows[index]);
+              expect(note.fret).withContext(where).toBeLessThanOrEqual(heard.windows[index] + WINDOW_SPAN);
+            }
+          });
+          expect(heard.calls.slice(2).flat().some(note => note.characteristic !== null)).withContext(where).toBeTrue();
+        }
+      }
+    }
+  });
+});
```

**Step 2: Run them to see them fail**

```powershell
cd client; npx ng test --watch=false --browsers=ChromeHeadless --include="src/app/services/mode-workout.spec.ts"
```

Expected: compile error - `hearIt` is not exported.

**Step 3: Implement**

```diff
diff --git a/client/src/app/services/mode-workout.ts b/client/src/app/services/mode-workout.ts
index 280f42e..c01b499 100644
--- a/client/src/app/services/mode-workout.ts
+++ b/client/src/app/services/mode-workout.ts
@@ -13,6 +13,7 @@ import {
   createRestBeat
 } from '../models/composer.model';
 import {
+  HearIt,
   LoopChord,
   ModeWorkout,
   RhythmLevel,
@@ -99,6 +100,18 @@ export const FAMILY_NAMES: Readonly<Record<WorkoutFamily, string>> = {
 /** What stands in for exercise 10 until the mode's written finale lands (W3). */
 const FINALE_STAND_IN: WorkoutFamily = 'triadPairs';
 
+/** The chord Hear it plays under: the mode's own tonic triad. */
+const TONIC_TRIAD: LoopChord = { degree: 0, alter: 0, quality: null, extent: 3 };
+
+/** Hear it's rhythm: an octave up or down is eight notes, so eighths fill a bar. */
+const HEAR_IT_RHYTHM: RhythmLevel = 'eighth';
+
+/** A scale's steps in one octave. */
+const STEPS_PER_OCTAVE = 7;
+
+/** Marks before a characteristic note's label (design, Part 2): over a chord that lacks it, or inside one that holds it. */
+const CHARACTERISTIC_MARKS = { over: '◆ ', inside: '◇ ' } as const;
+
 /** Everything the exercises share: the mode, the key, the loop, the characteristic note. */
 interface WorkoutContext {
   inputs: WorkoutInputs;
@@ -118,6 +131,13 @@ interface LoopContext {
   root: SpelledNote;
 }
 
+/** One section of the score: a lead-in bar carrying the marker, then `bars`, as many as the loop's chord bars. */
+interface ScoreSection {
+  marker: string;
+  title: string;
+  bars: BarDoc[];
+}
+
 /** An exercise's notes before they are written: MIDI per call bar, and where each is fingered. */
 interface BuiltLines {
   bars: number[][];
@@ -170,13 +190,54 @@ export function modeWorkout(inputs: WorkoutInputs, scales: WorkoutScales): ModeW
     exerciseBars.push(exerciseBarsOf(calls, rhythm));
   }
 
+  const sections = exercises.map((exercise, index) => ({ marker: `${exercise.number}`, title: exercise.title, bars: exerciseBars[index] }));
   return {
-    score: scoreOf(context, exercises, exerciseBars),
+    score: scoreOf(context, `${scales.modeName} workout`, sections),
     exercises,
     characteristic: { interval: context.characteristic, label: context.characteristicLabel }
   };
 }
 
+/**
+ * Hear it for a mode, key and instrument (`HearIt`): the comparison scale up and down, then the mode, over the tonic
+ * triad. The loop in `inputs` is not used. Throws as `modeWorkout` does, and when no octave of the two scales can be
+ * fingered on the tuning.
+ */
+export function hearIt(inputs: WorkoutInputs, scales: WorkoutScales): HearIt {
+  const context = workoutContextOf({ ...inputs, loop: [TONIC_TRIAD] }, scales);
+  const tonicStep = homeStepOf(inputs, scales.mode, 0);
+  const halves = [
+    { scales: { ...scales, mode: scales.compareWith }, name: scales.compareWithName },
+    { scales, name: scales.modeName }
+  ];
+  const up = Array.from({ length: STEPS_PER_OCTAVE + 1 }, (_, index) => tonicStep + index);
+  const down = [...up].reverse();
+
+  for (const offset of OCTAVE_OFFSETS) {
+    const steps = [up, down].map(ladder => ladder.map(step => step + STEPS_PER_OCTAVE * offset));
+    const bars = halves.flatMap(half => steps.map(ladder => ladder.map(step => midiOf(inputs.tonic, half.scales.mode, step))));
+    const fingering = exerciseFingeringOf(inputs.tuning, bars, false);
+    if (!fingering) continue;
+
+    const calls = halves.flatMap((half, index) => {
+      const halfContext: WorkoutContext = { ...context, scales: half.scales, chords: [context.chords[0], context.chords[0]] };
+      return callNotesOf(halfContext, { bars: bars.slice(index * 2, index * 2 + 2), fingering: fingering.slice(index * 2, index * 2 + 2) }, false);
+    });
+    const section: ScoreSection = {
+      marker: 'Hear it',
+      title: `${scales.compareWithName}, then ${scales.modeName}`,
+      bars: calls.map(call => callBarOf(call, HEAR_IT_RHYTHM))
+    };
+    return {
+      score: scoreOf(context, `Hear it: ${scales.modeName}`, [section]),
+      calls,
+      windows: fingering.map(bar => bar.window),
+      labels: halves.flatMap(half => [`${half.name}, up`, `${half.name}, down`])
+    };
+  }
+  throw new Error(`${scales.compareWithName} and ${scales.modeName} cannot be fingered in one position on this tuning`);
+}
+
 function workoutContextOf(inputs: WorkoutInputs, scales: WorkoutScales): WorkoutContext {
   const characteristics = characteristicIntervalsOf(scales.mode, scales.compareWith);
   if (characteristics.length !== 1) {
@@ -357,10 +418,19 @@ function workoutBarsOf(leadInBar: number): WorkoutBar[] {
 
 /** The exercise track's 16 bars after the lead-in. Clef and key signature are filled in by `scoreOf`. */
 function exerciseBarsOf(calls: readonly WorkoutNote[][], rhythm: RhythmLevel): BarDoc[] {
-  const { duration, tuplet } = barRhythmOf(rhythm);
   const bars: BarDoc[] = [];
   for (const call of calls) {
-    const beats: BeatDoc[] = call.map(note => ({
+    bars.push(callBarOf(call, rhythm));
+    for (let response = 1; response < BARS_PER_CHORD; response++) bars.push(restBarOf());
+  }
+  return bars;
+}
+
+/** One bar of notes as tab, each with its label under it - `◆ D♯ ♯4` - and its pick stroke. */
+function callBarOf(call: readonly WorkoutNote[], rhythm: RhythmLevel): BarDoc {
+  const { duration, tuplet } = barRhythmOf(rhythm);
+  return barOf(
+    call.map(note => ({
       duration,
       dots: 0,
       tuplet: tuplet ? { ...tuplet } : null,
@@ -375,17 +445,15 @@ function exerciseBarsOf(calls: readonly WorkoutNote[][], rhythm: RhythmLevel): B
       ],
       // Stated on every beat: a null dynamic engraves forte (see `BeatDoc.dynamics`).
       dynamics: 'mf',
-      lyrics: `${note.name} ${note.interval}`,
+      lyrics: `${note.characteristic ? CHARACTERISTIC_MARKS[note.characteristic] : ''}${note.name} ${note.interval}`,
       text: null,
       effects: { ...createDefaultBeatEffects(), pickStroke: note.pick }
-    }));
-    bars.push(barOf(beats));
-    for (let response = 1; response < BARS_PER_CHORD; response++) bars.push(restBarOf());
-  }
-  return bars;
+    }))
+  );
 }
 
-function scoreOf(context: WorkoutContext, exercises: readonly WorkoutExercise[], exerciseBars: readonly BarDoc[][]): ScoreDoc {
+/** The score: per section a lead-in bar and its bars on the exercise track, over the loop on the chords track. */
+function scoreOf(context: WorkoutContext, title: string, sections: readonly ScoreSection[]): ScoreDoc {
   const { inputs, scales } = context;
   const projection = progressionToScore(loopProgressionOf(context), PROGRESSION_FINEST_DIVISION, scales.mode).doc;
   const chordTrack = projection.tracks[0];
@@ -396,17 +464,17 @@ function scoreOf(context: WorkoutContext, exercises: readonly WorkoutExercise[],
   const exerciseStaffBars: BarDoc[] = [];
   const chordStaffBars: BarDoc[] = [];
   const masterBars: MasterBarDoc[] = [];
-  exercises.forEach((exercise, index) => {
-    exerciseStaffBars.push(restBarOf(), ...exerciseBars[index]);
+  for (const section of sections) {
+    exerciseStaffBars.push(restBarOf(), ...section.bars);
     chordStaffBars.push(restBarOf(), ...structuredClone(chordStaff.bars));
-    for (let bar = 0; bar < EXERCISE_BARS; bar++) {
+    for (let bar = 0; bar <= section.bars.length; bar++) {
       masterBars.push({
         ...createDefaultMasterBar(),
         timeSignature: masterBars.length === 0 ? { ...FOUR_FOUR } : null,
-        section: bar === 0 ? { marker: `${exercise.number}`, text: exercise.title } : null
+        section: bar === 0 ? { marker: section.marker, text: section.title } : null
       });
     }
-  });
+  }
 
   const exerciseStaff: StaffDoc = {
     tuning: [...inputs.tuning],
@@ -446,7 +514,7 @@ function scoreOf(context: WorkoutContext, exercises: readonly WorkoutExercise[],
   };
 
   return {
-    title: `${scales.modeName} workout`,
+    title,
     subTitle: '',
     artist: '',
     album: '',
```

**Step 4: Run to see them pass** - the same command. The every-mode `hearIt` spec takes a few seconds.

**Step 5: Commit**

```powershell
cd client; git add src/app/models/mode-workout.model.ts src/app/services/mode-workout.ts src/app/services/mode-workout.spec.ts
```

Commit message (never stage `client/yarn.lock`):

```
feat: Mark the characteristic note and build Hear it in the Mode Workout generator

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

---

### Task 4: What the page draws

`exerciseViewOf` slices one exercise out of the workout - 17 bars, both tracks, its first bar given the 4/4 that only
bar 0 of the full score carries - and says per bar which frame sits over it, which notes it plays, the neck's window
and the chord. `hearItViewOf` does the same for Hear it. `noteColourOf` and `neckDotsOf` feed the score and the neck.

**Files:**
- Create: `client/src/app/services/workout-views.ts`
- Test: `client/src/app/services/workout-views.spec.ts`

**Step 1: Write the failing test**

```typescript
// src/app/services/workout-views.spec.ts
import { STANDARD_GUITAR_TUNING } from '../models/composer.model';
import { hearIt, modeWorkout } from './mode-workout';
import { intervalsOf, workoutInputsOf, workoutScalesOf } from './mode-workout.spec-helper';
import { MY_TURN, NOTE_COLOURS, YOUR_TURN, exerciseViewOf, hearItViewOf, neckDotsOf, noteColourOf } from './workout-views';

describe('workout views', () => {
  const A = 9;
  const workout = modeWorkout(workoutInputsOf('lydian', A, 'guitar'), workoutScalesOf('lydian', A));

  describe('exerciseViewOf', () => {
    const view = exerciseViewOf(workout, 3);
    const exercise = workout.exercises[2];

    it('slices the exercise out as 17 bars on both tracks, starting in 4/4 at its marker', () => {
      expect(view.score.masterBars.length).toBe(17);
      expect(view.score.masterBars[0].timeSignature).toEqual({ numerator: 4, denominator: 4, isCommon: false });
      expect(view.score.masterBars[0].section).toEqual({ marker: '3', text: exercise.title });
      for (const track of view.score.tracks) expect(track.staves[0].bars.length).toBe(17);
      expect(view.score.tracks[0].staves[0].bars[1]).toEqual(workout.score.tracks[0].staves[0].bars[exercise.leadInBar + 1]);
      expect(view.score.title).toBe(`Lydian workout: 3. ${exercise.title}`);
    });

    it('frames each call MY TURN and its three responses YOUR TURN, and nothing over the lead-in', () => {
      expect(view.frames[0]).toBeNull();
      expect(view.frames.slice(1, 5).map(frame => frame?.label)).toEqual([MY_TURN, YOUR_TURN, YOUR_TURN, YOUR_TURN]);
      expect(view.frames.slice(1).filter(frame => frame?.tone === 'call').length).toBe(4);
    });

    it('puts each call notes on its bar, and keeps the call window over its responses', () => {
      expect(view.notes[1]).toBe(exercise.calls[0]);
      expect(view.notes[2]).toBeNull();
      expect(view.notes[5]).toBe(exercise.calls[1]);
      expect(view.windows.slice(1, 5)).toEqual([exercise.windows[0], exercise.windows[0], exercise.windows[0], exercise.windows[0]]);
      expect(view.chordIndices.slice(0, 6)).toEqual([null, 0, 0, 0, 0, 1]);
    });

    it('refuses an exercise the workout does not have', () => {
      expect(() => exerciseViewOf(workout, 11)).toThrowError(/no exercise 11/);
    });
  });

  it('hearItViewOf frames each bar with what it plays', () => {
    const heard = hearIt(workoutInputsOf('lydian', A, 'guitar'), workoutScalesOf('lydian', A));
    const view = hearItViewOf(heard);
    expect(view.frames.map(frame => frame?.label ?? null)).toEqual([null, ...heard.labels]);
    expect(view.notes[3]).toBe(heard.calls[2]);
    expect(view.windows.length).toBe(5);
    expect(view.chordIndices).toEqual([null, null, null, null, null]);
  });

  it('noteColourOf: amber for the characteristic note, else root, chord tone or mode tone', () => {
    const [sharpFour, third] = workout.exercises[0].calls[0];
    expect(noteColourOf(sharpFour)).toBe(NOTE_COLOURS.characteristic);
    expect(noteColourOf(third)).toBe(NOTE_COLOURS.chordTone);
    expect(noteColourOf({ ...third, role: 'root' })).toBe(NOTE_COLOURS.root);
    expect(noteColourOf({ ...third, role: 'modeTone' })).toBe(NOTE_COLOURS.modeTone);
  });

  it('neckDotsOf: the A Lydian notes in the window from fret 4, on every string', () => {
    const dots = neckDotsOf(intervalsOf('lydian'), A, STANDARD_GUITAR_TUNING, 4);
    // High E, frets 4-8: G♯ (7), A (R), A♯ (not in the mode), B (2), C (not in it - A Lydian has C♯).
    expect(dots.filter(dot => dot.string === 1).map(dot => [dot.fret, dot.interval])).toEqual([[4, 11], [5, 0], [7, 2]]);
    expect(dots.every(dot => dot.fret >= 4 && dot.fret <= 8)).toBeTrue();
    expect(new Set(dots.map(dot => dot.string)).size).toBe(6);
  });
});
```

**Step 2: Run it to see it fail**

```powershell
cd client; npx ng test --watch=false --browsers=ChromeHeadless --include="src/app/services/workout-views.spec.ts"
```

**Step 3: Implement**

```typescript
// src/app/services/workout-views.ts
import { ScoreDoc } from '../models/composer.model';
import { HearIt, ModeWorkout, WorkoutNote } from '../models/mode-workout.model';
import { WINDOW_SPAN } from './workout-fingering';

/**
 * What the workout page draws, derived from the generator's output (design, Part 2). Pure.
 *
 * The page renders one exercise at a time - 17 bars, not the workout's 170 - so the score is small enough to lay out at
 * once and the player plays exactly the exercise on screen, with no playback range to keep in step. Hear it is drawn the
 * same way. Each is a `WorkoutView`: the score, and per bar of it the frame over the bar, the notes the exercise track
 * plays there and the neck's window.
 */

/** The frame over a bar: MY TURN over a call, YOUR TURN over a response; Hear it labels each bar with what it plays. */
export interface BarFrame {
  label: string;
  tone: 'call' | 'response';
}

export interface WorkoutView {
  score: ScoreDoc;
  /** Per bar; null over the lead-in. */
  frames: (BarFrame | null)[];
  /** Per bar, the exercise track's notes in beat order; null where it rests. */
  notes: (WorkoutNote[] | null)[];
  /** Per bar, the lowest fret of the neck's window: a response shows the window of the call it answers. */
  windows: (number | null)[];
  /** Per bar, which of the loop's chords it is over; null over the lead-in and throughout Hear it. */
  chordIndices: (number | null)[];
}

export const MY_TURN = 'MY TURN';
export const YOUR_TURN = 'YOUR TURN';

/**
 * Tab colours by what a note is over its chord (design, Part 2): the app's scheme - root red, chord tones blue - with
 * other mode notes neutral and the characteristic note amber, over or inside the chord alike. The label says which.
 */
export const NOTE_COLOURS = {
  root: '#c0392b',
  chordTone: '#2471a3',
  modeTone: '#566573',
  characteristic: '#d68910'
} as const;

/** A note's tab colour. */
export function noteColourOf(note: WorkoutNote): string {
  return note.characteristic ? NOTE_COLOURS.characteristic : NOTE_COLOURS[note.role];
}

/** Exercise `number` (1-10) of `workout`, as its own 17-bar score. Throws on a number the workout does not have. */
export function exerciseViewOf(workout: ModeWorkout, number: number): WorkoutView {
  const exercise = workout.exercises.find(candidate => candidate.number === number);
  if (!exercise) throw new Error(`The workout has no exercise ${number}`);
  const first = exercise.leadInBar;
  const length = exercise.bars.length + 1;

  const frames: (BarFrame | null)[] = [null];
  const notes: (WorkoutNote[] | null)[] = [null];
  const windows: (number | null)[] = [null];
  const chordIndices: (number | null)[] = [null];
  for (const bar of exercise.bars) {
    const call = bar.turn === 'call';
    frames.push({ label: call ? MY_TURN : YOUR_TURN, tone: call ? 'call' : 'response' });
    notes.push(call ? exercise.calls[bar.chordIndex] : null);
    windows.push(exercise.windows[bar.chordIndex]);
    chordIndices.push(bar.chordIndex);
  }

  const score = workout.score;
  return {
    score: {
      ...score,
      title: `${score.title}: ${exercise.number}. ${exercise.title}`,
      masterBars: score.masterBars.slice(first, first + length).map((bar, index) =>
        index === 0 ? { ...bar, timeSignature: score.masterBars[0].timeSignature } : bar
      ),
      tracks: score.tracks.map(track => ({
        ...track,
        staves: track.staves.map(staff => ({ ...staff, bars: staff.bars.slice(first, first + length) }))
      }))
    },
    frames,
    notes,
    windows,
    chordIndices
  };
}

/** Hear it as a view: each bar framed with what it plays. */
export function hearItViewOf(heard: HearIt): WorkoutView {
  return {
    score: heard.score,
    frames: [null, ...heard.labels.map(label => ({ label, tone: 'call' as const }))],
    notes: [null, ...heard.calls],
    windows: [null, ...heard.windows],
    chordIndices: [null, ...heard.labels.map(() => null)]
  };
}

/** A dot on the neck: a mode note inside the window. */
export interface NeckDot {
  /** 1 is the highest string, as the tab numbers them. */
  string: number;
  fret: number;
  /** The note's interval from the tonic, 0-11. */
  interval: number;
}

/**
 * Every mode note the hand can reach from `window`: on each string, each fret from `window` to `window + WINDOW_SPAN`
 * whose note is in the mode - the box the exercise is played in.
 */
export function neckDotsOf(mode: readonly number[], tonic: number, tuning: readonly number[], window: number): NeckDot[] {
  const dots: NeckDot[] = [];
  tuning.forEach((open, index) => {
    for (let fret = window; fret <= window + WINDOW_SPAN; fret++) {
      const interval = (((open + fret - tonic) % 12) + 12) % 12;
      if (mode.includes(interval)) dots.push({ string: index + 1, fret, interval });
    }
  });
  return dots;
}
```

**Step 4: Run it to see it pass.**

**Step 5: Commit**

```powershell
cd client; git add src/app/services/workout-views.ts src/app/services/workout-views.spec.ts
```

Commit message (never stage `client/yarn.lock`):

```
feat: Derive the Mode Workout page's view of one exercise or Hear it

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

---

### Task 5: The page's choices

What the page has chosen (`WorkoutPageState`), its default (A Lydian on standard guitar at 60), and what each control
offers: the modes grouped seven to a family, the twelve keys spelt as the mode spells its tonic, and the loop's chords -
the mode's own triads then sevenths.

**Files:**
- Create: `client/src/app/services/workout-page.ts`
- Test: `client/src/app/services/workout-page.spec.ts`

**Step 1: Write the failing test**

```typescript
// src/app/services/workout-page.spec.ts
import { MODE_WORKOUTS } from './mode-workout.data';
import { MusicTheoryService } from './music-theory.service';
import { ProgressionKeyContext } from './progression-key-context';
import {
  WORKOUT_TEMPO_RANGE,
  loopChipsOf,
  loopOptionsOf,
  sameLoopChord,
  tonicNamesOf,
  workoutModeOptionsOf,
  workoutTempoOf
} from './workout-page';

describe('workout page choices', () => {
  const keys = new ProgressionKeyContext(new MusicTheoryService());
  const A = 9;

  it('offers every mode with a workout, seven to a family', () => {
    const options = workoutModeOptionsOf(keys);
    expect(options.map(option => option.id)).toEqual(MODE_WORKOUTS.map(entry => entry.modeId));
    expect(options.find(option => option.id === 'lydian')).toEqual({ id: 'lydian', name: 'Lydian', group: 'Diatonic' });
    expect(options.filter(option => option.group === 'Melodic minor').map(option => option.id)).toContain('lydianDominant');
    expect(options.filter(option => option.group === 'Harmonic minor').map(option => option.id)).toContain('phrygianDominantMode');
    expect(options.every(option => option.name !== option.id)).toBeTrue();
  });

  it('names each key as the mode spells its tonic', () => {
    const names = tonicNamesOf(keys, 'lydian');
    expect(names.length).toBe(12);
    expect(names[A]).toBe('A');
    expect(names[5]).toBe('F');
  });

  it('offers the mode own triads, then its sevenths', () => {
    const options = loopOptionsOf(keys, 'lydian', A);
    expect(options.length).toBe(14);
    expect(options.slice(0, 7).every(option => option.chord.extent === 3)).toBeTrue();
    expect(options.slice(7).every(option => option.chord.extent === 7)).toBeTrue();
    expect(options.map(option => option.numeral)).toEqual(['I', 'II', 'iii', 'iv°', 'V', 'vi', 'vii', 'Imaj7', 'II7', 'iii7', 'ivø7', 'Vmaj7', 'vi7', 'vii7']);
    expect(options[1].name).toBe('B Maj');
  });

  it('shows the shipped loop as chips from those options', () => {
    const options = loopOptionsOf(keys, 'lydian', A);
    const chips = loopChipsOf(options, [{ degree: 0, alter: 0, quality: null, extent: 3 }, { degree: 1, alter: 0, quality: null, extent: 7 }]);
    expect(chips.map(chip => chip.numeral)).toEqual(['I', 'II7']);
    expect(sameLoopChord(chips[0].chord, { degree: 0, alter: 0, quality: null, extent: 3 })).toBeTrue();
    expect(sameLoopChord(chips[0].chord, chips[1].chord)).toBeFalse();
  });

  it('keeps a typed tempo whole and in range', () => {
    expect(workoutTempoOf(99.6)).toBe(100);
    expect(workoutTempoOf(1)).toBe(WORKOUT_TEMPO_RANGE.min);
    expect(workoutTempoOf(1000)).toBe(WORKOUT_TEMPO_RANGE.max);
    expect(workoutTempoOf(Number.NaN)).toBe(60);
  });
});
```

**Step 2: Run it to see it fail**

```powershell
cd client; npx ng test --watch=false --browsers=ChromeHeadless --include="src/app/services/workout-page.spec.ts"
```

**Step 3: Implement**

```typescript
// src/app/services/workout-page.ts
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
```

**Step 4: Run it to see it pass.**

**Step 5: Commit**

```powershell
cd client; git add src/app/services/workout-page.ts src/app/services/workout-page.spec.ts
```

Commit message (never stage `client/yarn.lock`):

```
feat: Offer the Mode Workout page's modes, keys and loop chords

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

---

### Task 6: `WorkoutService`

Root-provided state: commands for each control, `advanceAfterFinish` for run-all, and the page derived on every
change. The generator runs only when its inputs change (memoised on the inputs' JSON): choosing an exercise or how it
plays reuses the workout built. A workout that cannot be built - an exercise no position fingers on some tuning - comes
back as `error`, not a throw.

**Files:**
- Create: `client/src/app/services/workout.service.ts`
- Test: `client/src/app/services/workout.service.spec.ts`

**Step 1: Write the failing test**

```typescript
// src/app/services/workout.service.spec.ts
import { TestBed } from '@angular/core/testing';
import { modeWorkoutDataOf } from './mode-workout.data';
import { WorkoutService } from './workout.service';

describe('WorkoutService', () => {
  let service: WorkoutService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(WorkoutService);
  });

  it('opens on A Lydian on standard guitar, exercise 1 on screen', () => {
    const page = service.getPage();
    expect(page.scales.modeName).toBe('Lydian');
    expect(page.tonicNames[page.state.tonic]).toBe('A');
    expect(page.tuning.id).toBe('standardGuitar-6');
    expect(page.characteristic).toBe('♯4');
    expect(page.exercises.length).toBe(10);
    expect(page.view?.score.masterBars.length).toBe(17);
    expect(page.loop.map(chip => chip.numeral)).toEqual(['I', 'II', 'I', 'vii']);
    expect(page.loopEdited).toBeFalse();
    expect(page.error).toBeNull();
  });

  it('builds the workout once for many selections', () => {
    const exercises = service.getPage().exercises;
    service.select(4);
    service.setPlayMode('loop');
    expect(service.getPage().exercises).toBe(exercises);
    expect(service.getPage().view?.score.masterBars[0].section?.marker).toBe('4');
    service.setTempo(80);
    expect(service.getPage().exercises).not.toBe(exercises);
    expect(service.getPage().view?.score.tempo).toBe(80);
  });

  it('puts Hear it on screen', () => {
    service.select('hearIt');
    expect(service.getPage().view?.frames[1]?.label).toBe('Ionian (Major), up');
  });

  it('edits the loop from the mode own chords, knows an edit put back, and resets', () => {
    const options = service.getPage().loopOptions;
    service.setLoopChord(1, options[8].chord);
    expect(service.getPage().loop.map(chip => chip.numeral)).toEqual(['I', 'II7', 'I', 'vii']);
    expect(service.getPage().loopEdited).toBeTrue();
    expect(service.getPage().exercises.length).toBe(10);

    service.setLoopChord(1, options[1].chord);
    expect(service.getPage().loopEdited).toBeFalse();

    service.setLoopChord(3, options[4].chord);
    service.resetLoop();
    expect(service.getPage().loopEdited).toBeFalse();
  });

  it('takes a new mode with its own shipped loop', () => {
    service.setLoopChord(1, service.getPage().loopOptions[4].chord);
    service.setMode('mixolydian');
    const page = service.getPage();
    expect(page.loopEdited).toBeFalse();
    expect(page.loop.map(chip => chip.chord.degree)).toEqual((modeWorkoutDataOf('mixolydian')?.loop ?? []).map(chord => chord.degree));
    expect(page.characteristic).toBe('♭7');
  });

  it('moves to bass on its standard four strings', () => {
    service.setInstrument('bass');
    expect(service.getPage().tuning.id).toBe('standard-4');
    expect(service.getPage().view?.score.tracks[0].name).toBe('Bass');
    service.setTuning('standardGuitar-6');
    expect(service.getPage().tuning.id).toBe('standard-4');
  });

  it('runs on through all ten, and stops after the tenth', () => {
    expect(service.advanceAfterFinish()).toBeFalse();
    service.setPlayMode('all');
    expect(service.advanceAfterFinish()).toBeTrue();
    expect(service.getPage().state.selection).toBe(2);
    service.select(10);
    expect(service.advanceAfterFinish()).toBeFalse();
    service.select('hearIt');
    expect(service.advanceAfterFinish()).toBeFalse();
  });

  it('refuses what the page cannot show', () => {
    service.select(11);
    service.setMode('nope');
    service.setTonic(12);
    expect(service.getPage().state.selection).toBe(1);
    expect(service.getPage().state.modeId).toBe('lydian');
    expect(service.getPage().state.tonic).toBe(9);
  });
});
```

**Step 2: Run it to see it fail**

```powershell
cd client; npx ng test --watch=false --browsers=ChromeHeadless --include="src/app/services/workout.service.spec.ts"
```

**Step 3: Implement**

```typescript
// src/app/services/workout.service.ts
import { Injectable, inject } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import { HearIt, LoopChord, ModeWorkout, WorkoutExercise, WorkoutInputs, WorkoutInstrument, WorkoutScales } from '../models/mode-workout.model';
import { hearIt, modeWorkout } from './mode-workout';
import { modeWorkoutDataOf } from './mode-workout.data';
import { MusicTheoryService } from './music-theory.service';
import { ProgressionKeyContext } from './progression-key-context';
import {
  DEFAULT_WORKOUT_STATE,
  LoopChordOption,
  WorkoutModeOption,
  WorkoutPageState,
  loopChipsOf,
  loopOptionsOf,
  sameLoopChord,
  tonicNamesOf,
  workoutModeOptionsOf,
  workoutTempoOf
} from './workout-page';
import { workoutScalesOf } from './workout-scales';
import { WorkoutTuning, workoutTuningsOf } from './workout-tunings';
import { WorkoutView, exerciseViewOf, hearItViewOf } from './workout-views';

/** Everything the workout page shows, derived from its state. */
export interface WorkoutPage {
  state: WorkoutPageState;
  scales: WorkoutScales;
  tuning: WorkoutTuning;
  tunings: WorkoutTuning[];
  tonicNames: string[];
  /** The loop's chords, for its chips. */
  loop: LoopChordOption[];
  /** The chords a chip can be changed to. */
  loopOptions: LoopChordOption[];
  /** Whether the loop differs from the mode's shipped one. */
  loopEdited: boolean;
  /** The characteristic note's degree label: `'♯4'`. Null when the workout could not be built. */
  characteristic: string | null;
  /** The characteristic note's interval from the tonic, 0-11, for the neck. Null with `characteristic`. */
  characteristicInterval: number | null;
  /** The exercise list; empty when the workout could not be built. */
  exercises: WorkoutExercise[];
  /** What the score draws; null when the workout could not be built. */
  view: WorkoutView | null;
  /** Why the workout could not be built - a tuning no exercise can be fingered on, say. */
  error: string | null;
}

/** The last exercise: run-all stops after it. */
const LAST_EXERCISE = 10;

/**
 * The Mode Workout page's state (design, Part 2): the mode, key, instrument, tuning, tempo and loop chosen, which
 * exercise is on screen and how it plays. Root-provided, so leaving the page and coming back finds the same workout.
 *
 * The generator runs only when its inputs change - choosing an exercise, or how it plays, reuses the workout built.
 */
@Injectable({ providedIn: 'root' })
export class WorkoutService {
  private readonly music = inject(MusicTheoryService);
  private readonly keys = new ProgressionKeyContext(this.music);
  private readonly tuningsByInstrument: Readonly<Record<WorkoutInstrument, WorkoutTuning[]>> = {
    guitar: workoutTuningsOf('guitar', this.music.getInstrumentTunings('guitar')),
    bass: workoutTuningsOf('bass', this.music.getInstrumentTunings('bassGuitar'))
  };
  /** The modes with a workout, for the mode picker. */
  readonly modeOptions: readonly WorkoutModeOption[] = workoutModeOptionsOf(this.keys);

  private state: WorkoutPageState = DEFAULT_WORKOUT_STATE;
  private built: { key: string; workout: ModeWorkout | null; hearIt: HearIt | null; error: string | null } | null = null;
  private readonly pageSubject = new BehaviorSubject<WorkoutPage>(this.pageOf(this.state));

  /** The page, again on every change. */
  readonly page$: Observable<WorkoutPage> = this.pageSubject.asObservable();

  getPage(): WorkoutPage {
    return this.pageSubject.getValue();
  }

  /** Another mode: its shipped loop, in the same key, on the same instrument. */
  setMode(modeId: string): void {
    if (!modeWorkoutDataOf(modeId) || modeId === this.state.modeId) return;
    this.update({ modeId, loop: null });
  }

  setTonic(tonic: number): void {
    if (!Number.isInteger(tonic) || tonic < 0 || tonic > 11) return;
    this.update({ tonic });
  }

  /** Guitar or bass, on the instrument's first tuning: standard. */
  setInstrument(instrument: WorkoutInstrument): void {
    if (instrument === this.state.instrument) return;
    this.update({ instrument, tuningId: this.tuningsByInstrument[instrument][0].id });
  }

  setTuning(tuningId: string): void {
    if (!this.tuningsByInstrument[this.state.instrument].some(tuning => tuning.id === tuningId)) return;
    this.update({ tuningId });
  }

  setTempo(tempo: number): void {
    this.update({ tempo: workoutTempoOf(tempo) });
  }

  /** Puts `chord` at `index` of the loop. */
  setLoopChord(index: number, chord: LoopChord): void {
    const loop = [...this.effectiveLoop()];
    if (index < 0 || index >= loop.length) return;
    loop[index] = { ...chord };
    const shipped = this.shippedLoop();
    const same = loop.every((candidate, at) => sameLoopChord(candidate, shipped[at]));
    this.update({ loop: same ? null : loop });
  }

  /** The mode's shipped loop again. */
  resetLoop(): void {
    this.update({ loop: null });
  }

  /** Puts an exercise, 1-10, or Hear it on screen. */
  select(selection: number | 'hearIt'): void {
    if (selection !== 'hearIt' && !(Number.isInteger(selection) && selection >= 1 && selection <= LAST_EXERCISE)) return;
    this.update({ selection });
  }

  setPlayMode(playMode: WorkoutPageState['playMode']): void {
    this.update({ playMode });
  }

  setMetronome(metronome: boolean): void {
    this.update({ metronome });
  }

  /**
   * The player reached the end of what is on screen. Running all ten, puts the next exercise on screen and answers
   * true - play it; otherwise, and after the tenth, false.
   */
  advanceAfterFinish(): boolean {
    const { playMode, selection } = this.state;
    if (playMode !== 'all' || selection === 'hearIt' || selection >= LAST_EXERCISE) return false;
    this.update({ selection: selection + 1 });
    return true;
  }

  private update(partial: Partial<WorkoutPageState>): void {
    this.state = { ...this.state, ...partial };
    this.pageSubject.next(this.pageOf(this.state));
  }

  private shippedLoop(): readonly LoopChord[] {
    return modeWorkoutDataOf(this.state.modeId)?.loop ?? [];
  }

  private effectiveLoop(): readonly LoopChord[] {
    return this.state.loop ?? this.shippedLoop();
  }

  private pageOf(state: WorkoutPageState): WorkoutPage {
    const scales = workoutScalesOf(this.keys, state.modeId, state.tonic);
    if (!scales) throw new Error(`No workout for '${state.modeId}'`);
    const tunings = this.tuningsByInstrument[state.instrument];
    const tuning = tunings.find(candidate => candidate.id === state.tuningId) ?? tunings[0];
    const loop = state.loop ?? modeWorkoutDataOf(state.modeId)?.loop ?? [];
    const loopOptions = loopOptionsOf(this.keys, state.modeId, state.tonic);
    const inputs: WorkoutInputs = {
      modeId: state.modeId,
      tonic: state.tonic,
      loop,
      instrument: state.instrument,
      tuning: tuning.tuning,
      tuningLabel: tuning.label,
      tempo: state.tempo
    };
    const built = this.builtFor(inputs, scales);

    let view: WorkoutView | null = null;
    if (state.selection === 'hearIt') view = built.hearIt ? hearItViewOf(built.hearIt) : null;
    else if (built.workout) view = exerciseViewOf(built.workout, state.selection);

    return {
      state,
      scales,
      tuning,
      tunings,
      tonicNames: tonicNamesOf(this.keys, state.modeId),
      loop: loopChipsOf(loopOptions, loop),
      loopOptions,
      loopEdited: state.loop !== null,
      characteristic: built.workout?.characteristic.label ?? null,
      characteristicInterval: built.workout?.characteristic.interval ?? null,
      exercises: built.workout?.exercises ?? [],
      view,
      error: built.error
    };
  }

  /** The workout and Hear it for `inputs`, built once per change of inputs. */
  private builtFor(inputs: WorkoutInputs, scales: WorkoutScales): { workout: ModeWorkout | null; hearIt: HearIt | null; error: string | null } {
    const key = JSON.stringify(inputs);
    if (this.built?.key === key) return this.built;
    let built: { key: string; workout: ModeWorkout | null; hearIt: HearIt | null; error: string | null };
    try {
      built = { key, workout: modeWorkout(inputs, scales), hearIt: hearIt(inputs, scales), error: null };
    } catch (error) {
      built = { key, workout: null, hearIt: null, error: error instanceof Error ? error.message : String(error) };
    }
    this.built = built;
    return built;
  }
}
```

**Step 4: Run it to see it pass.**

**Step 5: Commit**

```powershell
cd client; git add src/app/services/workout.service.ts src/app/services/workout.service.spec.ts
```

Commit message (never stage `client/yarn.lock`):

```
feat: Hold the Mode Workout page's state in WorkoutService

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

---

### Task 7: Three more alphaTab events

The page needs the beat being played (the frame and the neck), the end of the score (run-all) and the moment a render's
MIDI has loaded (play the next exercise). Each wraps the api's event in Angular's zone, as the service's others do.

**Files:**
- Modify: `client/src/app/services/alpha-tab.service.ts` (before `getBoundsLookup`)

**Step 1: Implement** - three thin wrappers; their behaviour is alphaTab's, and Task 10's page spec and Task 11's
browser check exercise them.

```diff
diff --git a/client/src/app/services/alpha-tab.service.ts b/client/src/app/services/alpha-tab.service.ts
index 3c981d7..17de701 100644
--- a/client/src/app/services/alpha-tab.service.ts
+++ b/client/src/app/services/alpha-tab.service.ts
@@ -489,6 +489,30 @@ export class AlphaTabService {
     this.api?.postRenderFinished.on(() => this.ngZone.run(() => handler()));
   }
 
+  /**
+   * Notify as the player moves onto each beat - the beat the cursor is on, of the first track drawn. At a fast rhythm
+   * that is ten or more times a second, so a handler keeps its work to what changed.
+   */
+  onPlayedBeatChanged(handler: (beat: alphaTab.model.Beat) => void): void {
+    this.api?.playedBeatChanged.on(beat => this.ngZone.run(() => handler(beat)));
+  }
+
+  /**
+   * Notify when playback reaches the end of the score. **Also at every pass while looping**: the synth raises it before
+   * jumping back (`AlphaSynth` "Finished playback (main looping)", `alphaTab.core.mjs` ~36500 in 1.8). Not on `stop`.
+   */
+  onPlayerFinished(handler: () => void): void {
+    this.api?.playerFinished.on(() => this.ngZone.run(() => handler()));
+  }
+
+  /**
+   * Notify once a render's MIDI has loaded and the player can play it. A `play` asked for straight after `renderScore`
+   * plays the score before, or nothing; one asked for here plays the score just drawn.
+   */
+  onMidiLoaded(handler: () => void): void {
+    this.api?.midiLoaded.on(() => this.ngZone.run(() => handler()));
+  }
+
   /** Positions of rendered beats and notes, valid after a render completes. */
   getBoundsLookup(): alphaTab.rendering.BoundsLookup | null {
     return this.api?.boundsLookup ?? null;
```

**Step 2: Type-check** - `cd client; npx tsc -p tsconfig.app.json --noEmit`: no output.

**Step 3: Commit**

```powershell
cd client; git add src/app/services/alpha-tab.service.ts
```

Commit message (never stage `client/yarn.lock`):

```
feat: Report the played beat, the end of playback and MIDI loads from AlphaTabService

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

---

### Task 8: The neck

A presentational SVG: seven frets from the one before the window, strings as the tab numbers them (string 1 on top),
the mode's notes in the window - root red, characteristic amber, the rest blue as the fretboard page draws in-mode
notes - and the sounding note ringed.

**Files:**
- Create: `client/src/app/components/workout/workout-neck/workout-neck.component.ts`
- Test: `client/src/app/components/workout/workout-neck/workout-neck.component.spec.ts`

**Step 1: Write the failing test**

```typescript
// src/app/components/workout/workout-neck/workout-neck.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { STANDARD_GUITAR_TUNING } from '../../../models/composer.model';
import { intervalsOf } from '../../../services/mode-workout.spec-helper';
import { NOTE_COLOURS, neckDotsOf } from '../../../services/workout-views';
import { WorkoutNeckComponent } from './workout-neck.component';

describe('WorkoutNeckComponent', () => {
  let fixture: ComponentFixture<WorkoutNeckComponent>;
  let neck: WorkoutNeckComponent;
  const A = 9;
  const SHARP_FOUR = 6;

  beforeEach(() => {
    fixture = TestBed.createComponent(WorkoutNeckComponent);
    neck = fixture.componentInstance;
  });

  function draw(window: number | null, lit: { string: number; fret: number } | null = null): void {
    fixture.componentRef.setInput('tuning', STANDARD_GUITAR_TUNING);
    fixture.componentRef.setInput('dots', window === null ? [] : neckDotsOf(intervalsOf('lydian'), A, STANDARD_GUITAR_TUNING, window));
    fixture.componentRef.setInput('window', window);
    fixture.componentRef.setInput('lit', lit);
    fixture.componentRef.setInput('characteristic', SHARP_FOUR);
    fixture.detectChanges();
  }

  it('draws six strings and seven frets from the one before the window', () => {
    draw(4);
    expect(neck.strings.length).toBe(6);
    expect(neck.fretNumbers.map(number => number.fret)).toEqual([3, 4, 5, 6, 7, 8, 9]);
    expect(neck.fretLines.some(line => line.nut)).toBeFalse();
  });

  it('draws the nut when the window starts at the first fret', () => {
    draw(1);
    expect(neck.fretNumbers[0].fret).toBe(1);
    expect(neck.fretLines[0].nut).toBeTrue();
  });

  it('colours the tonic red and the characteristic note amber, and rings the note sounding', () => {
    draw(4, { string: 1, fret: 5 });
    const at = (string: number, fret: number) => neck.drawn.find(dot => dot.key === `${string}:${fret}`);
    expect(at(1, 5)?.colour).toBe(NOTE_COLOURS.root);
    expect(at(1, 5)?.lit).toBeTrue();
    // D♯ on the B string, fret 4: the ♯4 of A.
    expect(at(2, 4)?.colour).toBe(NOTE_COLOURS.characteristic);
    expect(neck.drawn.filter(dot => dot.lit).length).toBe(1);
  });

  it('draws no dots without a window', () => {
    draw(null);
    expect(neck.drawn).toEqual([]);
  });
});
```

**Step 2: Run it to see it fail**

```powershell
cd client; npx ng test --watch=false --browsers=ChromeHeadless --include="src/app/components/workout/workout-neck/workout-neck.component.spec.ts"
```

**Step 3: Implement**

```typescript
// src/app/components/workout/workout-neck/workout-neck.component.ts
import { ChangeDetectionStrategy, Component, Input, OnChanges } from '@angular/core';
import { NOTE_COLOURS, NeckDot } from '../../../services/workout-views';

/** A dot as drawn: its centre, colour and whether it is the note sounding now. */
interface DrawnDot {
  x: number;
  y: number;
  colour: string;
  lit: boolean;
  key: string;
}

/** Frets drawn: one before the window, the window's five, one after - the hand's box with a fret of context. */
const FRETS_SHOWN = 7;
const FRET_WIDTH = 56;
const STRING_GAP = 22;
const MARGIN = { left: 28, top: 16, bottom: 24 } as const;
const DOT_RADIUS = 8;

/**
 * The neck under the tab (design, Part 2, corrected in W2): the mode's notes in the exercise's position window, the
 * root red and the characteristic note amber, and the note sounding now ringed. Its own small drawing rather than the
 * fretboard page's `FretboardComponent`, which draws every fret of the instrument the fretboard page has selected and
 * would have to be taught a window, a tuning of the workout's own, and a lit note. Presentational: the page hands it
 * everything.
 *
 * Strings run as the tab's do, string 1 - the highest - at the top.
 */
@Component({
  selector: 'app-workout-neck',
  standalone: true,
  template: `
    <svg [attr.viewBox]="'0 0 ' + width + ' ' + height" [attr.width]="width" [attr.height]="height" role="img" [attr.aria-label]="label">
      @for (string of strings; track string) {
        <line [attr.x1]="left" [attr.x2]="right" [attr.y1]="string" [attr.y2]="string" class="string" />
      }
      @for (fret of fretLines; track fret.x) {
        <line [attr.x1]="fret.x" [attr.x2]="fret.x" [attr.y1]="top" [attr.y2]="bottom" [class.nut]="fret.nut" class="fret" />
      }
      @for (number of fretNumbers; track number.fret) {
        <text [attr.x]="number.x" [attr.y]="height - 6" class="number">{{ number.fret }}</text>
      }
      @for (dot of drawn; track dot.key) {
        <circle [attr.cx]="dot.x" [attr.cy]="dot.y" [attr.r]="dot.lit ? dotRadius + 3 : dotRadius" [attr.fill]="dot.colour" [class.lit]="dot.lit" />
      }
    </svg>
  `,
  styles: [
    `
      svg {
        display: block;
        background: #fdfaf3;
        border-radius: 6px;
      }
      .string {
        stroke: #7f8c8d;
        stroke-width: 1;
      }
      .fret {
        stroke: #95a5a6;
        stroke-width: 2;
      }
      .fret.nut {
        stroke: #2c3e50;
        stroke-width: 5;
      }
      .number {
        font: 11px system-ui, sans-serif;
        fill: #566573;
        text-anchor: middle;
      }
      circle.lit {
        stroke: #1b2631;
        stroke-width: 3;
      }
    `
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class WorkoutNeckComponent implements OnChanges {
  /** Open strings, MIDI, string 1 first. */
  @Input() tuning: readonly number[] = [];
  @Input() dots: readonly NeckDot[] = [];
  /** The window's lowest fret; null draws an empty neck. */
  @Input() window: number | null = null;
  @Input() lit: { string: number; fret: number } | null = null;
  /** The characteristic note's interval from the tonic, 0-11. */
  @Input() characteristic: number | null = null;

  readonly dotRadius = DOT_RADIUS;
  readonly top = MARGIN.top;
  readonly left = MARGIN.left;
  readonly right = MARGIN.left + FRETS_SHOWN * FRET_WIDTH;
  readonly width = this.right + DOT_RADIUS * 2;
  height = 0;
  bottom = 0;
  label = '';
  strings: number[] = [];
  fretLines: { x: number; nut: boolean }[] = [];
  fretNumbers: { fret: number; x: number }[] = [];
  drawn: DrawnDot[] = [];

  ngOnChanges(): void {
    const first = Math.max(0, (this.window ?? 0) - 1);
    this.strings = this.tuning.map((_, index) => MARGIN.top + index * STRING_GAP);
    this.bottom = MARGIN.top + Math.max(0, this.tuning.length - 1) * STRING_GAP;
    this.height = this.bottom + MARGIN.bottom;
    // A fret's wire sits at the right of its cell; fret 0 is the nut, drawn at the left edge.
    this.fretLines = Array.from({ length: FRETS_SHOWN + 1 }, (_, index) => ({
      x: MARGIN.left + index * FRET_WIDTH,
      nut: first === 0 && index === 0
    }));
    this.fretNumbers = Array.from({ length: FRETS_SHOWN }, (_, index) => ({
      fret: first + index + (first === 0 ? 1 : 0),
      x: this.cellCentreOf(first + index + (first === 0 ? 1 : 0), first)
    }));
    this.drawn = this.window === null ? [] : this.dots.map(dot => ({
      x: this.cellCentreOf(dot.fret, first),
      y: MARGIN.top + (dot.string - 1) * STRING_GAP,
      // The fretboard page's scheme: root red, the mode's other notes blue - here the characteristic one amber.
      colour: dot.interval === 0 ? NOTE_COLOURS.root : dot.interval === this.characteristic ? NOTE_COLOURS.characteristic : NOTE_COLOURS.chordTone,
      lit: this.lit?.string === dot.string && this.lit.fret === dot.fret,
      key: `${dot.string}:${dot.fret}`
    }));
    this.label = this.window === null ? 'Neck' : `Neck from fret ${this.window}`;
  }

  /** The middle of the cell behind `fret`'s wire; an open string sits just left of the nut. */
  private cellCentreOf(fret: number, first: number): number {
    if (fret === 0) return MARGIN.left - DOT_RADIUS - 2;
    const cell = fret - first - (first === 0 ? 1 : 0);
    return MARGIN.left + cell * FRET_WIDTH + FRET_WIDTH / 2;
  }
}
```

**Step 4: Run it to see it pass.**

**Step 5: Commit**

```powershell
cd client; git add src/app/components/workout/workout-neck/workout-neck.component.ts src/app/components/workout/workout-neck/workout-neck.component.spec.ts
```

Commit message (never stage `client/yarn.lock`):

```
feat: Draw the Mode Workout's neck: the position window, the mode and the note sounding

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

---

### Task 9: The score

`WorkoutScoreComponent` owns an alphaTab instance (`providers: [AlphaTabService]`), with workers on (bounds arrive with
`postRenderFinished`), user interaction off (a click would seek), and its own scroll box. On each view it maps the
`ScoreDoc` (`ScoreDocMapperService.toScore`), drops the section markers, colours each call note's fret number with
`NoteStyle` on the rendered model only, and draws track 0. The turn frame is an absolutely placed box over the played
bar's `realBounds`, offset by `StaffHitTestService.lookupOffsetOf`.

Not unit-tested: it is alphaTab glue, stubbed in Task 10's page spec and checked in the browser in Task 11.

**Files:**
- Create: `client/src/app/components/workout/workout-score/workout-score.component.ts`

**Step 1: Implement**

```typescript
// src/app/components/workout/workout-score/workout-score.component.ts
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  EventEmitter,
  Input,
  OnChanges,
  OnDestroy,
  Output,
  SimpleChanges,
  ViewChild,
  inject
} from '@angular/core';
import * as alphaTab from '@coderline/alphatab';
import { Subject, takeUntil } from 'rxjs';
import { AlphaTabService } from '../../../services/alpha-tab.service';
import { ScoreDocMapperService } from '../../../services/score-doc-mapper.service';
import { StaffHitTestService } from '../../../services/staff-hit-test.service';
import { WorkoutView, noteColourOf } from '../../../services/workout-views';

/** Where the player is: a bar of the view, and a beat of the exercise track's voice in it. */
export interface PlayedBeat {
  bar: number;
  beat: number;
}

/** The turn frame, placed over the bar being played, in the score's own pixels. */
interface PlacedFrame {
  label: string;
  tone: 'call' | 'response';
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Room around a bar's drawn box, so the frame clears the labels above the tab. */
const FRAME_PADDING = 4;

/** Pixels the player's scroll leaves above a system: the frame's label sits over its top edge. */
const SCROLL_HEADROOM = 24;

/**
 * One exercise, or Hear it, drawn as tab and played (design, Part 2). Its own alphaTab instance - a component-level
 * `AlphaTabService`, as the transcription review has - so the workout never touches the composer's player: songwriting
 * S2 can take the same pattern. Only the exercise track is drawn; the chords track plays under it, named in the frame.
 *
 * The tab's fret numbers are coloured on the rendered model (`NoteStyle`), never in the `ScoreDoc`, so Open in Composer
 * hands over an ordinary score.
 */
@Component({
  selector: 'app-workout-score',
  standalone: true,
  template: `
    <div class="score" #wrapper>
      <div class="host" #host></div>
      @if (frame) {
        <div
          class="turn"
          [class.call]="frame.tone === 'call'"
          [class.response]="frame.tone === 'response'"
          [style.left.px]="frame.left"
          [style.top.px]="frame.top"
          [style.width.px]="frame.width"
          [style.height.px]="frame.height"
        >
          <span>{{ frame.label }}</span>
        </div>
      }
    </div>
  `,
  styles: [
    `
      /* Its own scroll box, which the player's cursor-follow scrolls - not the page, which would take the neck away. */
      .score {
        position: relative;
        background: #fff;
        border-radius: 6px;
        min-height: 200px;
        max-height: 60vh;
        overflow-y: auto;
      }
      .turn {
        position: absolute;
        border: 3px solid;
        border-radius: 6px;
        pointer-events: none;
      }
      .turn span {
        position: absolute;
        top: -0.75rem;
        left: 0.5rem;
        padding: 0 0.4rem;
        font: 700 0.75rem/1.4 system-ui, sans-serif;
        letter-spacing: 0.04em;
        white-space: nowrap;
        border-radius: 3px;
        color: #1b2631;
      }
      .turn.call {
        border-color: #f1c40f;
        background: rgba(241, 196, 15, 0.08);
      }
      .turn.call span {
        background: #f1c40f;
      }
      .turn.response {
        border-color: #27ae60;
        background: rgba(39, 174, 96, 0.08);
      }
      .turn.response span {
        background: #27ae60;
        color: #fff;
      }
    `
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [AlphaTabService]
})
export class WorkoutScoreComponent implements AfterViewInit, OnChanges, OnDestroy {
  @Input() view: WorkoutView | null = null;
  /** The loop's chord names, by chord index, for the frame: `MY TURN · B Maj`. */
  @Input() chordNames: readonly string[] = [];
  @Input() looping = false;
  @Input() metronome = false;

  /** The beat being played, and null once playback stops or finishes. */
  @Output() readonly beatPlayed = new EventEmitter<PlayedBeat | null>();
  /** The end of the score, without looping. */
  @Output() readonly finished = new EventEmitter<void>();
  @Output() readonly playingChange = new EventEmitter<boolean>();

  @ViewChild('wrapper') private wrapper?: ElementRef<HTMLDivElement>;
  @ViewChild('host') private host?: ElementRef<HTMLDivElement>;

  frame: PlacedFrame | null = null;

  private readonly alphaTab = inject(AlphaTabService);
  private readonly mapper = inject(ScoreDocMapperService);
  private readonly hitTest = inject(StaffHitTestService);
  private readonly changes = inject(ChangeDetectorRef);
  private readonly destroy$ = new Subject<void>();

  /** Each drawn bar's box, by bar index, from the last layout. */
  private barBoxes = new Map<number, alphaTab.rendering.Bounds>();
  private currentBar: number | null = null;
  private playOnLoad = false;
  private ready = false;

  ngAfterViewInit(): void {
    const host = this.host?.nativeElement;
    const wrapper = this.wrapper?.nativeElement;
    if (!host || !wrapper) return;
    this.alphaTab.initializeApi(host, {
      core: { fontDirectory: '/font/', useWorkers: true },
      display: { staveProfile: 'tab' },
      // No clicks: a click would seek, and the page plays whole exercises.
      player: {
        enablePlayer: true,
        enableCursor: true,
        enableUserInteraction: false,
        soundFont: '/soundfont/sonivox.sf2',
        scrollElement: wrapper
      }
    });
    const api = this.alphaTab.getApi();
    if (api) {
      // Scrolls a system into view with room above it for the frame's label.
      api.settings.player.scrollOffsetY = -SCROLL_HEADROOM;
      api.updateSettings();
    }
    this.alphaTab.onPostRenderFinished(() => this.measureBars());
    this.alphaTab.onPlayedBeatChanged(beat => this.beatChanged(beat));
    this.alphaTab.onMidiLoaded(() => {
      if (!this.playOnLoad) return;
      this.playOnLoad = false;
      this.alphaTab.play();
    });
    this.alphaTab.onPlayerFinished(() => {
      if (this.looping) return;
      this.showBar(null);
      this.finished.emit();
    });
    this.alphaTab
      .getState()
      .pipe(takeUntil(this.destroy$))
      .subscribe(state => this.playingChange.emit(state.isPlaying));
    this.ready = true;
    this.applyPlayback();
    this.render();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (!this.ready) return;
    if (changes['view']) this.render();
    if (changes['looping'] || changes['metronome']) this.applyPlayback();
    if (changes['chordNames']) this.placeFrame();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.alphaTab.dispose();
  }

  playPause(): void {
    this.alphaTab.playPause();
  }

  stop(): void {
    this.alphaTab.stop();
    this.showBar(null);
  }

  /** Plays the next score drawn as soon as it can be played: run-all's next exercise. */
  playOnNextLoad(): void {
    this.playOnLoad = true;
  }

  private render(): void {
    const api = this.alphaTab.getApi();
    if (!api || !this.view) return;
    this.alphaTab.stop();
    this.showBar(null);
    const score = this.mapper.toScore(this.view.score, api.settings);
    // The page names the exercise in the score's title; the section marker would sit on the labels above the first call.
    for (const masterBar of score.masterBars) masterBar.section = null;
    this.colourNotes(score, this.view);
    this.alphaTab.renderScore(score, [0]);
  }

  private applyPlayback(): void {
    this.alphaTab.setLooping(this.looping);
    this.alphaTab.setMetronomeVolume(this.metronome ? 1 : 0);
  }

  /** Each call note's fret number in its colour (`noteColourOf`). */
  private colourNotes(score: alphaTab.model.Score, view: WorkoutView): void {
    const bars = score.tracks[0]?.staves[0]?.bars ?? [];
    view.notes.forEach((notes, barIndex) => {
      const beats = bars[barIndex]?.voices[0]?.beats ?? [];
      notes?.forEach((note, beatIndex) => {
        const rendered = beats[beatIndex]?.notes[0];
        if (!rendered) return;
        rendered.style = new alphaTab.model.NoteStyle();
        rendered.style.colors.set(alphaTab.model.NoteSubElement.GuitarTabFretNumber, alphaTab.model.Color.fromJson(noteColourOf(note)));
      });
    });
  }

  private beatChanged(beat: alphaTab.model.Beat): void {
    if (beat.voice.bar.staff.track.index !== 0) return;
    const bar = beat.voice.bar.index;
    this.beatPlayed.emit({ bar, beat: beat.index });
    if (bar !== this.currentBar) this.showBar(bar);
  }

  private showBar(bar: number | null): void {
    if (bar === null && this.currentBar !== null) this.beatPlayed.emit(null);
    this.currentBar = bar;
    this.placeFrame();
  }

  private measureBars(): void {
    this.barBoxes = new Map();
    for (const system of this.alphaTab.getBoundsLookup()?.staffSystems ?? []) {
      for (const bar of system.bars) this.barBoxes.set(bar.index, bar.realBounds);
    }
    this.placeFrame();
  }

  private placeFrame(): void {
    const bar = this.currentBar;
    const frame = bar === null ? null : this.view?.frames[bar] ?? null;
    const box = bar === null ? undefined : this.barBoxes.get(bar);
    const wrapper = this.wrapper?.nativeElement;
    const offset = wrapper ? this.hitTest.lookupOffsetOf(wrapper) : null;
    if (bar === null || !frame || !box || !offset) {
      this.frame = null;
    } else {
      const chordIndex = this.view?.chordIndices[bar] ?? null;
      const chord = chordIndex === null ? undefined : this.chordNames[chordIndex];
      this.frame = {
        label: chord ? `${frame.label} · ${chord}` : frame.label,
        tone: frame.tone,
        left: offset.left + box.x - FRAME_PADDING,
        top: offset.top + box.y - FRAME_PADDING,
        width: box.w + FRAME_PADDING * 2,
        height: box.h + FRAME_PADDING * 2
      };
    }
    this.changes.markForCheck();
  }
}
```

**Step 2: Type-check** - `cd client; npx tsc -p tsconfig.app.json --noEmit`: no output.

**Step 3: Commit**

```powershell
cd client; git add src/app/components/workout/workout-score/workout-score.component.ts
```

Commit message (never stage `client/yarn.lock`):

```
feat: Draw and play a Mode Workout exercise with coloured tab and a turn frame

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

---

### Task 10: The page, its route and its nav link

`WorkoutComponent` at the lazy route `/workout`, linked from the nav after Progression. It holds only what is on screen
this moment - which loop chip's picker is open, whether the player is playing, the neck - and sends everything else to
`WorkoutService`. The score is found by its template name (`#score`) so the spec's stand-in is found the same way.

**Files:**
- Create: `client/src/app/components/workout/workout.component.ts`, `client/src/app/components/workout/workout.component.html`, `client/src/app/components/workout/workout.component.scss`
- Modify: `client/src/main.ts`, `client/src/app/app.component.html`
- Test: `client/src/app/components/workout/workout.component.spec.ts`

**Step 1: Write the failing test**

```typescript
// src/app/components/workout/workout.component.spec.ts
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { ComposerService } from '../../services/composer.service';
import { WorkoutView } from '../../services/workout-views';
import { WorkoutService } from '../../services/workout.service';
import { WorkoutComponent } from './workout.component';
import { PlayedBeat, WorkoutScoreComponent } from './workout-score/workout-score.component';

/** The score without alphaTab: it counts what the page asks of it. */
@Component({ selector: 'app-workout-score', standalone: true, template: '' })
class StubScoreComponent {
  @Input() view: WorkoutView | null = null;
  @Input() chordNames: readonly string[] = [];
  @Input() looping = false;
  @Input() metronome = false;
  @Output() readonly beatPlayed = new EventEmitter<PlayedBeat | null>();
  @Output() readonly finished = new EventEmitter<void>();
  @Output() readonly playingChange = new EventEmitter<boolean>();
  playPauses = 0;
  playOnLoads = 0;

  playPause(): void {
    this.playPauses++;
  }

  stop(): void {}

  playOnNextLoad(): void {
    this.playOnLoads++;
  }
}

describe('WorkoutComponent', () => {
  let fixture: ComponentFixture<WorkoutComponent>;
  let workout: WorkoutService;
  let score: StubScoreComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [WorkoutComponent], providers: [provideRouter([])] })
      .overrideComponent(WorkoutComponent, { remove: { imports: [WorkoutScoreComponent] }, add: { imports: [StubScoreComponent] } })
      .compileComponents();
    workout = TestBed.inject(WorkoutService);
    fixture = TestBed.createComponent(WorkoutComponent);
    fixture.detectChanges();
    score = fixture.debugElement.query(debug => debug.componentInstance instanceof StubScoreComponent).componentInstance;
  });

  function press(target: EventTarget): KeyboardEvent {
    const event = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true });
    target.dispatchEvent(event);
    return event;
  }

  it('hands the score the exercise on screen and how it plays', () => {
    expect(score.view).toBe(workout.getPage().view);
    expect(score.chordNames).toEqual(workout.getPage().loop.map(chip => chip.name));
    workout.setPlayMode('loop');
    fixture.detectChanges();
    expect(score.looping).toBeTrue();
  });

  it('plays and pauses on Space, but not while a control has it', () => {
    const event = press(document.body);
    expect(score.playPauses).toBe(1);
    expect(event.defaultPrevented).toBeTrue();
    press(fixture.nativeElement.querySelector('input.tempo'));
    press(fixture.nativeElement.querySelector('select'));
    expect(score.playPauses).toBe(1);
  });

  it('runs on to the next exercise and plays it, only when running all ten', () => {
    score.finished.emit();
    expect(score.playOnLoads).toBe(0);
    expect(workout.getPage().state.selection).toBe(1);
    workout.setPlayMode('all');
    score.finished.emit();
    expect(score.playOnLoads).toBe(1);
    expect(workout.getPage().state.selection).toBe(2);
  });

  it('lights the note being played on the neck, in its window', () => {
    const view = workout.getPage().view;
    const note = view?.notes[1]?.[2];
    score.beatPlayed.emit({ bar: 1, beat: 2 });
    expect(fixture.componentInstance.neck.lit).toEqual({ string: note?.string ?? -1, fret: note?.fret ?? -1 });
    expect(fixture.componentInstance.neck.window).toBe(view?.windows[1] ?? -1);
    score.beatPlayed.emit(null);
    expect(fixture.componentInstance.neck.lit).toBeNull();
  });

  it('changes a loop chord from its chip picker', () => {
    fixture.componentInstance.toggleChip(1);
    fixture.componentInstance.pickChord(workout.getPage().loopOptions[8].chord);
    expect(workout.getPage().loop[1].numeral).toBe('II7');
    expect(fixture.componentInstance.editing).toBeNull();
  });

  it('opens the exercise on screen in the composer as a new composition, and only if told yes', () => {
    const composer = TestBed.inject(ComposerService);
    const router = TestBed.inject(Router);
    const navigate = spyOn(router, 'navigate').and.resolveTo(true);
    const confirm = spyOn(composer, 'confirmDiscard').and.returnValue(false);
    const replace = spyOn(composer, 'replaceDocument');
    fixture.componentInstance.openInComposer();
    expect(replace).not.toHaveBeenCalled();

    confirm.and.returnValue(true);
    fixture.componentInstance.openInComposer();
    expect(replace).toHaveBeenCalledWith(workout.getPage().view?.score ?? jasmine.anything(), { newComposition: true });
    expect(replace.calls.mostRecent().args[0].masterBars.length).toBe(17);
    expect(navigate).toHaveBeenCalledWith(['/composer']);
  });
});
```

**Step 2: Run it to see it fail**

```powershell
cd client; npx ng test --watch=false --browsers=ChromeHeadless --include="src/app/components/workout/workout.component.spec.ts"
```

**Step 3: Implement**

```typescript
// src/app/components/workout/workout.component.ts
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, HostListener, OnDestroy, OnInit, ViewChild, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Subject, takeUntil } from 'rxjs';
import { LoopChord, WorkoutInstrument } from '../../models/mode-workout.model';
import { ComposerService } from '../../services/composer.service';
import { WORKOUT_TEMPO_RANGE, WorkoutPageState, sameLoopChord } from '../../services/workout-page';
import { NeckDot, neckDotsOf } from '../../services/workout-views';
import { WorkoutPage, WorkoutService } from '../../services/workout.service';
import { WorkoutNeckComponent } from './workout-neck/workout-neck.component';
import { PlayedBeat, WorkoutScoreComponent } from './workout-score/workout-score.component';

/** The neck as it is drawn now: its window, the box's dots and the note sounding. */
interface NeckState {
  /** What the dots were drawn for: they are drawn again only when it changes. */
  key: string;
  window: number | null;
  dots: NeckDot[];
  lit: { string: number; fret: number } | null;
}

/**
 * The Mode Workout page, `/workout` (design, Part 2): pick a mode, key, instrument, tuning and tempo; Hear it plays the
 * mode against its comparison; each exercise is played call and response over the loop, its tab coloured and labelled
 * and the neck lighting each note. Space plays and pauses. Open in Composer hands the exercise on screen over as a new
 * composition.
 *
 * Everything chosen lives in `WorkoutService`. What is held here is only what is on screen this moment: which loop
 * chip's picker is open, whether the player is playing, and the neck.
 */
@Component({
  selector: 'app-workout',
  standalone: true,
  imports: [WorkoutScoreComponent, WorkoutNeckComponent],
  templateUrl: './workout.component.html',
  styleUrls: ['./workout.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class WorkoutComponent implements OnInit, OnDestroy {
  /** By its template name, so a spec's stand-in score is found as the real one is. */
  @ViewChild('score') private score?: WorkoutScoreComponent;

  readonly workout = inject(WorkoutService);
  private readonly composer = inject(ComposerService);
  private readonly router = inject(Router);
  private readonly changes = inject(ChangeDetectorRef);
  private readonly destroy$ = new Subject<void>();

  readonly tempoRange = WORKOUT_TEMPO_RANGE;
  readonly instruments: readonly { id: WorkoutInstrument; name: string }[] = [
    { id: 'guitar', name: 'Guitar' },
    { id: 'bass', name: 'Bass' }
  ];
  readonly playModes: readonly { id: WorkoutPageState['playMode']; name: string }[] = [
    { id: 'once', name: 'Once' },
    { id: 'loop', name: 'Loop' },
    { id: 'all', name: 'All ten' }
  ];
  readonly modeGroups = [...new Set(this.workout.modeOptions.map(option => option.group))].map(group => ({
    group,
    modes: this.workout.modeOptions.filter(option => option.group === group)
  }));

  page: WorkoutPage = this.workout.getPage();
  chordNames: string[] = [];
  /** The loop chip whose picker is open. */
  editing: number | null = null;
  playing = false;
  neck: NeckState = { key: '', window: null, dots: [], lit: null };

  ngOnInit(): void {
    this.workout.page$.pipe(takeUntil(this.destroy$)).subscribe(page => {
      const viewChanged = page.view !== this.page.view;
      this.page = page;
      this.chordNames = page.loop.map(chip => chip.name);
      if (viewChanged) this.showNeckAt(null);
      this.changes.markForCheck();
    });
    this.showNeckAt(null);
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /** Space plays and pauses, except while typing in a field or working a control that Space presses. */
  @HostListener('document:keydown.space', ['$event'])
  onSpace(event: Event): void {
    const target = event.target as HTMLElement | null;
    if (target?.closest('input, select, textarea, button, [contenteditable="true"]')) return;
    event.preventDefault();
    this.score?.playPause();
  }

  playPause(): void {
    this.score?.playPause();
  }

  stop(): void {
    this.score?.stop();
  }

  numberOf(event: Event): number {
    return Number((event.target as HTMLInputElement | HTMLSelectElement).value);
  }

  valueOf(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }

  toggleChip(index: number): void {
    this.editing = this.editing === index ? null : index;
  }

  pickChord(chord: LoopChord): void {
    if (this.editing === null) return;
    this.workout.setLoopChord(this.editing, chord);
    this.editing = null;
  }

  isCurrentChord(chord: LoopChord): boolean {
    const chip = this.editing === null ? undefined : this.page.loop[this.editing];
    return chip !== undefined && sameLoopChord(chip.chord, chord);
  }

  /**
   * The exercise on screen, as a new composition (the page's decision): not the whole workout. Asks first when the
   * composer holds unsaved work, as opening a transcription does, and changes nothing when told no.
   */
  openInComposer(): void {
    const doc = this.page.view?.score;
    if (!doc || !this.composer.confirmDiscard('open this exercise')) return;
    this.composer.replaceDocument(structuredClone(doc), { newComposition: true });
    void this.router.navigate(['/composer']);
  }

  onBeatPlayed(played: PlayedBeat | null): void {
    this.showNeckAt(played);
  }

  /** Running all ten, the next exercise goes on screen and plays as soon as it is drawn. */
  onFinished(): void {
    if (this.workout.advanceAfterFinish()) this.score?.playOnNextLoad();
  }

  onPlayingChange(playing: boolean): void {
    this.playing = playing;
    this.changes.markForCheck();
  }

  /** The neck at a beat, or - not playing - in the first call's window. */
  private showNeckAt(played: PlayedBeat | null): void {
    const view = this.page.view;
    const bar = played?.bar ?? 1;
    const window = view?.windows[bar] ?? null;
    const note = played ? view?.notes[played.bar]?.[played.beat] : undefined;
    const lit = note ? { string: note.string, fret: note.fret } : null;
    const { state, tuning } = this.page;
    const key = `${state.modeId}|${state.tonic}|${tuning.id}|${window}`;
    const dots = key === this.neck.key ? this.neck.dots : window === null ? [] : neckDotsOf(this.page.scales.mode, state.tonic, tuning.tuning, window);
    this.neck = { key, window, dots, lit };
    this.changes.markForCheck();
  }
}
```

```html
// src/app/components/workout/workout.component.html
<div class="workout">
  <header class="toolbar">
    <label>
      Mode
      <select [value]="page.state.modeId" (change)="workout.setMode(valueOf($event))">
        @for (group of modeGroups; track group.group) {
          <optgroup [label]="group.group">
            @for (mode of group.modes; track mode.id) {
              <option [value]="mode.id" [selected]="mode.id === page.state.modeId">{{ mode.name }}</option>
            }
          </optgroup>
        }
      </select>
    </label>
    <label>
      Key
      <select (change)="workout.setTonic(numberOf($event))">
        @for (name of page.tonicNames; track $index) {
          <option [value]="$index" [selected]="$index === page.state.tonic">{{ name }}</option>
        }
      </select>
    </label>
    <label>
      Instrument
      <select (change)="workout.setInstrument($any(valueOf($event)))">
        @for (instrument of instruments; track instrument.id) {
          <option [value]="instrument.id" [selected]="instrument.id === page.state.instrument">{{ instrument.name }}</option>
        }
      </select>
    </label>
    <label>
      Tuning
      <select (change)="workout.setTuning(valueOf($event))">
        @for (tuning of page.tunings; track tuning.id) {
          <option [value]="tuning.id" [selected]="tuning.id === page.tuning.id">{{ tuning.label }}</option>
        }
      </select>
    </label>
    <label>
      ♩ =
      <input
        type="number"
        class="tempo"
        [min]="tempoRange.min"
        [max]="tempoRange.max"
        [value]="page.state.tempo"
        (change)="workout.setTempo(numberOf($event))"
      />
    </label>
    <span class="spacer"></span>
    <button type="button" [class.current]="page.state.selection === 'hearIt'" (click)="workout.select('hearIt')">Hear it</button>
    <button type="button" [disabled]="!page.view" (click)="openInComposer()">Open in Composer</button>
  </header>

  <section class="loop" aria-label="Chord loop">
    <span class="caption">Loop</span>
    @for (chip of page.loop; track $index) {
      <span class="chip-holder">
        <button
          type="button"
          class="chip"
          [class.current]="editing === $index"
          [attr.aria-expanded]="editing === $index"
          [title]="'Change chord ' + ($index + 1)"
          (click)="toggleChip($index)"
        >
          <span class="numeral">{{ chip.numeral }}</span> {{ chip.name }}
        </button>
        @if (editing === $index) {
          <div class="picker" role="listbox" [attr.aria-label]="'Chord ' + ($index + 1)">
            @for (option of page.loopOptions; track $index) {
              <button
                type="button"
                role="option"
                [class.current]="isCurrentChord(option.chord)"
                [attr.aria-selected]="isCurrentChord(option.chord)"
                (click)="pickChord(option.chord)"
              >
                <span class="numeral">{{ option.numeral }}</span> {{ option.name }}
              </button>
            }
          </div>
        }
      </span>
    }
    @if (page.loopEdited) {
      <button type="button" class="reset" (click)="workout.resetLoop()">Reset loop</button>
    }
  </section>

  <div class="body">
    <nav class="exercises" aria-label="Exercises">
      @if (page.characteristic) {
        <p class="characteristic">
          {{ page.scales.modeName }}'s colour is its <strong>{{ page.characteristic }}</strong>, against
          {{ page.scales.compareWithName }}.
        </p>
      }
      <ol>
        @for (exercise of page.exercises; track exercise.number) {
          <li>
            <button type="button" [class.current]="page.state.selection === exercise.number" (click)="workout.select(exercise.number)">
              <span class="number">{{ exercise.number }}</span>
              <span class="title">{{ exercise.title }}</span>
              @if (exercise.replaces) {
                <span class="stand-in" title="A stand-in">*</span>
              }
            </button>
          </li>
        }
      </ol>
    </nav>

    <main class="stage">
      <div class="transport">
        <button type="button" class="play" [disabled]="!page.view" (click)="playPause()">{{ playing ? 'Pause' : 'Play' }}</button>
        <button type="button" [disabled]="!page.view" (click)="stop()">Stop</button>
        <span class="modes" role="radiogroup" aria-label="Play">
          @for (mode of playModes; track mode.id) {
            <button
              type="button"
              role="radio"
              [attr.aria-checked]="page.state.playMode === mode.id"
              [class.current]="page.state.playMode === mode.id"
              [disabled]="mode.id === 'all' && page.state.selection === 'hearIt'"
              (click)="workout.setPlayMode(mode.id)"
            >
              {{ mode.name }}
            </button>
          }
        </span>
        <label class="metronome">
          <input type="checkbox" [checked]="page.state.metronome" (change)="workout.setMetronome($any($event.target).checked)" />
          Metronome
        </label>
        <span class="hint">Space plays and pauses</span>
      </div>

      @if (page.error) {
        <p class="error" role="alert">This workout cannot be built: {{ page.error }}.</p>
      }
      @if (page.state.selection !== 'hearIt') {
        @for (exercise of page.exercises; track exercise.number) {
          @if (exercise.number === page.state.selection && exercise.notice) {
            <p class="notice">{{ exercise.notice }}</p>
          }
        }
      } @else {
        <p class="notice">
          Hear it: {{ page.scales.compareWithName }} up and down, then {{ page.scales.modeName }} - listen for the
          {{ page.characteristic }}, marked ◆.
        </p>
      }

      <!-- Above the score, which runs to four systems: the neck stays in sight while it plays. -->
      <app-workout-neck
        [tuning]="page.tuning.tuning"
        [dots]="neck.dots"
        [window]="neck.window"
        [lit]="neck.lit"
        [characteristic]="page.characteristicInterval"
      />

      <app-workout-score
        #score
        [view]="page.view"
        [chordNames]="chordNames"
        [looping]="page.state.playMode === 'loop'"
        [metronome]="page.state.metronome"
        (beatPlayed)="onBeatPlayed($event)"
        (finished)="onFinished()"
        (playingChange)="onPlayingChange($event)"
      />


      <p class="key">
        <span class="swatch root"></span> chord root <span class="swatch chord"></span> chord tone
        <span class="swatch mode"></span> other mode note <span class="swatch characteristic"></span>
        {{ page.characteristic }} (◆ over the chord, ◇ in it)
      </p>
    </main>
  </div>
</div>
```

```scss
// src/app/components/workout/workout.component.scss
// The Mode Workout page. Flat controls - colour only on what is current - on the progression page's dark surfaces, with
// the app's one blue for "this one". The score and the neck are drawn on light panels of their own.
:host {
  --workout-surface: #2c3e50;
  --workout-raised: #34495e;
  --workout-ink: #ecf0f1;
  --workout-muted: #adbcc8;
  --workout-line: #46617c;
  --workout-current: #3498db;
  --workout-current-ink: #fff;
  --workout-amber: #f5b041;
  display: block;
  min-height: 100%;
  padding: 1rem 1.25rem 2rem;
  background: var(--workout-surface);
  color: var(--workout-ink);
}

button {
  font: inherit;
  border: 1px solid transparent;
  background: none;
  color: inherit;
  padding: 0.3rem 0.65rem;
  border-radius: 4px;
  cursor: pointer;

  &:hover:not(:disabled) {
    border-color: var(--workout-line);
  }

  &.current {
    background: var(--workout-current);
    color: var(--workout-current-ink);
  }

  &:disabled {
    opacity: 0.45;
    cursor: default;
  }
}

select,
input[type='number'] {
  font: inherit;
  color: #1b2631;
  padding: 0.2rem 0.3rem;
  border: 1px solid var(--workout-line);
  border-radius: 4px;
  background: #fff;
}

.toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem 1rem;

  label {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    color: var(--workout-muted);
  }

  .tempo {
    width: 4.5rem;
  }

  .spacer {
    flex: 1;
  }
}

.loop {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem;
  margin: 0.9rem 0;

  .caption {
    color: var(--workout-muted);
    margin-right: 0.3rem;
  }

  .chip-holder {
    position: relative;
  }

  .chip {
    border-color: var(--workout-line);
  }

  .numeral {
    font-weight: 600;
  }

  .picker {
    position: absolute;
    z-index: 5;
    top: calc(100% + 4px);
    left: 0;
    display: grid;
    grid-template-columns: repeat(7, auto);
    gap: 0.2rem;
    padding: 0.4rem;
    background: var(--workout-raised);
    border: 1px solid var(--workout-line);
    border-radius: 6px;
    box-shadow: 0 4px 14px rgba(0, 0, 0, 0.15);
    white-space: nowrap;
  }

  .reset {
    color: var(--workout-muted);
  }
}

.body {
  display: grid;
  grid-template-columns: minmax(14rem, 18rem) 1fr;
  gap: 1.25rem;
  align-items: start;
}

.exercises {
  .characteristic {
    margin: 0 0 0.6rem;
    color: var(--workout-muted);

    strong {
      color: var(--workout-amber);
    }
  }

  ol {
    list-style: none;
    margin: 0;
    padding: 0;
  }

  button {
    display: flex;
    gap: 0.5rem;
    width: 100%;
    text-align: left;
  }

  .number {
    min-width: 1.4rem;
    text-align: right;
    color: var(--workout-muted);
  }

  .current .number {
    color: inherit;
  }

  .stand-in {
    margin-left: auto;
    color: var(--workout-amber);
  }
}

.stage {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.transport {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 0.9rem;

  .play {
    min-width: 4.5rem;
    border-color: var(--workout-line);
  }

  .modes {
    display: inline-flex;
    gap: 0.15rem;
  }

  .metronome {
    display: flex;
    align-items: center;
    gap: 0.3rem;
  }

  .hint {
    color: var(--workout-muted);
    font-size: 0.85rem;
  }
}

.notice {
  margin: 0;
  color: var(--workout-muted);
}

.error {
  margin: 0;
  color: #f1948a;
}

.key {
  margin: 0;
  color: var(--workout-muted);
  font-size: 0.85rem;

  .swatch {
    display: inline-block;
    width: 0.7rem;
    height: 0.7rem;
    border-radius: 50%;
    margin: 0 0.15rem 0 0.6rem;
    vertical-align: -0.05rem;

    &.root {
      background: #c0392b;
    }

    &.chord {
      background: #2471a3;
    }

    // `NOTE_COLOURS`, as the tab draws them.
    &.mode {
      background: #566573;
      box-shadow: 0 0 0 1px #adbcc8;
    }

    &.characteristic {
      background: #d68910;
    }
  }
}
```

```diff
diff --git a/client/src/main.ts b/client/src/main.ts
index f36f4d0..adf76ec 100644
--- a/client/src/main.ts
+++ b/client/src/main.ts
@@ -71,7 +71,12 @@ const routes: Routes = [
   },
   // `/songs` and `/songs/:id`, lazy for the same reason: ProseMirror, and Tone for the sheet's audition, stay in the
   // songs chunks. Declared beside their pages so their spec resolves these very routes.
-  ...SONG_ROUTES
+  ...SONG_ROUTES,
+  // Lazy: the workout's generator and its own alphaTab instance stay in its chunk.
+  {
+    path: 'workout',
+    loadComponent: () => import('./app/components/workout/workout.component').then(m => m.WorkoutComponent)
+  }
 ];
 
 bootstrapApplication(AppComponent, {
```

```diff
diff --git a/client/src/app/app.component.html b/client/src/app/app.component.html
index d70df1d..11c7591 100644
--- a/client/src/app/app.component.html
+++ b/client/src/app/app.component.html
@@ -6,6 +6,7 @@
         <a routerLink="/fretboard" routerLinkActive="active">Fretboard</a>
         <a routerLink="/composer" routerLinkActive="active">Composer</a>
         <a routerLink="/progression" routerLinkActive="active">Progression</a>
+        <a routerLink="/workout" routerLinkActive="active">Workout</a>
         <a routerLink="/songs" routerLinkActive="active">Songs</a>
         <a routerLink="/transcribe" routerLinkActive="active">Transcribe</a>
         <a routerLink="/gp-library" routerLinkActive="active">GP Library</a>
```

**Step 4: Run it to see it pass** - 6 specs.

**Step 5: Commit**

```powershell
cd client; git add src/app/components/workout/workout.component.ts src/app/components/workout/workout.component.html src/app/components/workout/workout.component.scss src/app/components/workout/workout.component.spec.ts src/main.ts src/app/app.component.html
```

Commit message (never stage `client/yarn.lock`):

```
feat: Add the Mode Workout page at /workout

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

---

### Task 11: Verify the whole

**Step 1: Full suite and build**

```powershell
cd client; npx ng test --watch=false --browsers=ChromeHeadless
```

Expected: every spec passes - 4,686 when this was planned (W1 left 4,645; W2 adds 41).

```powershell
cd client; npx ng build
```

Expected: no errors; `/workout` is its own lazy chunk.

**Step 2: In the browser** (`npm start`, then `/workout`). These were each checked while proving the plan:

1. A Lydian, exercise 1: tab fret numbers coloured (A red, C♯ and E blue, D♯ amber); labels above the tab, `◆ D♯ ♯4`
   over A and `◇ D♯ 3` over B; pick strokes on every note.
2. Space plays (focus on the page, not a control). The yellow **MY TURN · A Maj** frame sits over bar 2, then green
   **YOUR TURN · A Maj** over bars 3-5. The neck lights each note in the call's window. The score box scrolls itself;
   the page does not move.
3. Both tracks sound with only the tab drawn.
4. Stop clears the frame and the lit note.
5. Loop: exercise 1 plays round without advancing. All ten (at 300 BPM to save time): at the end of exercise 1,
   exercise 2 comes on screen and plays.
6. Bass, then Hear it: `Ionian (Major), up` ... `Lydian, down` on four strings, the ♯4 amber with ◆.
7. Loop chip 2 → II7: the chip reads `II7 B7`, Reset loop appears, the exercises regenerate (exercise 5 becomes a
   stand-in, marked `*`); Reset loop puts I-II-I-vii back.
8. Open in Composer: the composer opens the 17-bar exercise as a new, unsaved composition, both tracks, uncoloured.
   Back on `/workout`, the same workout is there.

**Owed by hand:** listen to an exercise and Hear it in two or three modes - is the chord loop at a sensible level under
the guitar, and does the metronome-on lead-in work as a count-in? Record what you hear in the design doc.

---

### Task 12: Record W2 in the design

**Files:**
- Modify: `docs/plans/2026-12-01-mode-workout-design.md`

**Step 1:** Change the status line to say W2 is implemented and on main, with its date.

**Step 2:** Append `## What building W2 corrected`: the five corrections under "Corrections to the design" above, and
anything the build itself turned up. Note the hand check from Task 11: performed or not.

**Step 3: Commit and push to main** (no PR)

```powershell
git add docs/plans/2026-12-01-mode-workout-design.md
```

Commit message:

```
docs: Record Mode Workout W2 - what shipped and what building it corrected

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

Then merge the branch to main and push.
