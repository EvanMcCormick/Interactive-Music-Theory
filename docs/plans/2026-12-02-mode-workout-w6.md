# Mode Workout W6: tuning listening against real takes — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Make the verdicts fair to real playing. A run under review can be **corrected** - the player sets what each
note really was, and the run and the ladder are scored by it - and **saved as takes**: one file with each response's
audio, what Basic Pitch heard, and the truth. A script freezes a folder of takes into a fixture, a spec holds today's
verdict to it, and the verdict is tuned until it agrees.

**Architecture:** Pure-first, as W1-W5. The listener already slices each response's audio for Basic Pitch; it now
**keeps** that audio, what Basic Pitch reported, the lead and the latency on its pass (`HeardBar`). The page hands
them with the run to `WorkoutRunsService`, which holds the latest five runs' in memory - never stored. A correction
(`correctedRunOf`) rewrites an attempt's verdict from the marks the player gives, keeping listening's own marks
beside it (`heardMarks`); the ladder, history and review already read the verdict, so they follow. **Save takes**
builds a `WorkoutTake` (`workout-take.ts`) and downloads it. `tools/workout-takes-fixture.cjs` writes a folder of
takes - without their audio - to `real-takes.fixture.ts`, which `real-takes.spec.ts` judges again with today's
`barVerdictOf` and `onTimeWindowSecOf`. Then, with the user's takes, `COST`, `ON_TIME_SHARE` and perhaps a filter are
tuned against it.

**Tech Stack:** Angular 21 standalone OnPush components, TypeScript 5.9 strict, RxJS, IndexedDB, Jasmine/Karma, Node
for the fixture script. No new dependencies.

**Design:** `docs/plans/2026-12-01-mode-workout-design.md`, Part 6 (Tuning listening), and its section "What planning
W6 changed", which this plan writes alongside. W1-W5 are on main since 2026-12-02 (0f2c308).

**Proven first.** Tasks 1-6 were run in the worktree before this plan was written, from a clean tree on 0f2c308, in
order: each spec failed first, then passed, and was committed; the branch matched the proven code file for file. The
full suite then passed - **4,958 specs** - the app and the specs type-checked, the production build was clean, and
the page was driven in the browser with W4's synthesized stand-in mic (Task 7 says how, and what it showed). The code
here is that code. **No real take exists yet**: Task 8 is the user's, and the tuning (Task 9) waits on it.

---

## Decisions

Four were the user's (2026-12-02), asked while W6 was being planned:

| Question | Decision |
|---|---|
| What is W6? The design ended at W5. | **Tune listening** - over a progress overview or teaching handouts. W4's plan said to tune nothing before real takes; W6 gets them. |
| How does a take get from playing into a fixture? | **A Save takes button.** After a listened run, one file holds each response's audio, what Basic Pitch heard, the expected notes and the marks; a script turns a folder of them into the fixture. The audio stays out of the repository. |
| How is the truth recorded? | **Correct the marks in the review.** Click a note of a response under review and set it Right, Early, Late, Wrong note or Missed. |
| Does a correction count? | **Yes.** The run is scored by it and the ladder follows; History says the run was corrected. |

The rest were settled while proving the code:

**What listening keeps**
- **Each response judged keeps its audio** - the slice Basic Pitch was given: the bar, a beat either side, at
  22,050 Hz (79,380 samples at 100 BPM) - what Basic Pitch reported, the lead, the calibrated latency and the backend.
  It goes on the pass (`ListenedPass.heard`, by view bar); a response with no verdict keeps nothing.
- **Basic Pitch is given its audio, not lent it.** `WorkerDetector` transfers the buffer to its worker, so the
  listener keeps a copy (`audio.slice()`) before detecting. The listener spec's stand-in detector transfers as the
  real one does, so it cannot pass with an empty copy again.
- **Held in memory for the latest five runs listened to** (`HEARD_RUNS`): a few megabytes a run, never in IndexedDB,
  gone on reload. A run from before the reload can still be corrected; Save takes says its audio is gone.

**Corrections**
- **A correction becomes the verdict.** The attempt's `verdict` is rebuilt from the marks as corrected - its counts,
  accuracy and timing - and the marks listening gave are kept once, in `heardMarks`. Setting a note back to what was
  heard (**As heard**) removes the correction; when none is left, `heardMarks` goes.
- **The run is scored again** - only when it was scored before - and the ladder, derived from the runs, follows.
- **Only a response with a verdict can be corrected**: an unavailable one has no notes to mark.
- **History says a run was corrected**: "86% · 2 corrected", its title saying the score is the player's.

**Takes**
- **One JSON file per run**, `take-lydian-ex1-100bpm-2026-12-02-0904.json`: format `mode-workout-take`, version 1; the
  run's inputs and exercise, the mic's label, when it was saved; for each response with a verdict its bar as the
  listener had it (expected notes, bar length, lead, latency, backend), the detections as `[onsetSec, midi,
  durationSec, confidence]`, the marks heard, the truth, and the audio as 16-bit PCM in base64.
- **The truth is the marks as they stand** when the take is saved - corrected or not.
- **The fixture keeps everything but the audio.** What Basic Pitch reported is enough to judge a take again, so the
  specs need no audio, model or GPU, as `real-detections.fixture.ts` already keeps a real recording.
- **The fixture is derived**, written whole from its folder by the script and never edited by hand; `--note` says in
  its header what was played, on what, through what.

**The spec**
- `real-takes.spec.ts` judges every note of every take again - today's `barVerdictOf`, today's on-time windows
  (`onTimeWindowSecOf`, now exported from `listen-bars.ts`) - and expects the truth. A note that cannot be got right
  without breaking another goes in `KNOWN_LIMITS`, with why, rather than being over-fitted.
- **Until there are real takes it holds a stand-in**: the take saved while proving, exercise 1 at 100 BPM on W4's
  synthesized mic with three planted mistakes. It proves the path, not the tuning.

## Corrections to the design (Task 11 writes the build's own into it; the planning ones are in it now)

1. **Basic Pitch is given its audio, not lent it.** Proving W6 found the first take's audio empty - 0 samples - though
   its verdicts were right. The listener now keeps a copy.
2. **The browser pane saves no downloads.** Save takes was checked by the file it builds, read back in the page.
3. **The fixture holds a stand-in** until the user's takes replace it.
4. **History did not say a run was corrected.** The proof counted corrections on each history row but never showed
   them, though the user's decision was that a corrected run says so. Found while writing this plan; added to Task 5,
   test first, and proven by its spec and the full suite - not yet seen in the browser (Task 7 check 4 looks).

## Measured while proving (the browser pane, W4's synthesized stand-in mic)

- Calibration measured 87 ms.
- Exercise 1 at 100 BPM with three planted mistakes - the first response's second note a semitone up, a note skipped,
  one played 300 ms late: listening marked exactly those, wrong, missed and late, and nothing else. The run scored 94%.
- Each response held 79,380 samples (3.6 s) of audio, with what Basic Pitch reported.
- Correcting the wrong note to Right: the run 96%, its first response's cell from poor to good. **As heard** put it
  back to 94%.
- Save takes built a 2.5 MB take, all twelve responses with their audio, named for the mode, exercise, tempo and time.
- After a reload: the run could still be corrected; Save takes was disabled, its title saying the audio was gone.
- Build: the `/workout` chunk is 126.4 kB (117.6 kB after W5); the first bundle is unchanged at 823.42 kB.

---

### Task 1: Keep what the listener heard in each response

`playedNotesOf(detected, leadSec)`: Basic Pitch's notes as the verdict's played notes, on the bar's clock - the
listener did this inline; a take is judged again the same way. The listener keeps each judged response's audio (a
copy: the detector transfers its buffer), what Basic Pitch reported, the lead, the latency and the backend on the
pass, as `HeardBar`s by view bar, and reports them with it (`ListenedPass.heard`). `detectRange` stays for calibration,
now a slice and `detectAudio`.

The listener spec's stand-in detector **transfers** the buffer it is given, as `WorkerDetector` does: without that,
the spec passes with a listener that keeps no copy, and the take's audio is empty. `workout-run.spec.ts` only gains
`heard: {}` on the passes it builds.

**Files:**
- Modify: `client/src/app/services/workout-listen/verdict.ts`
- Modify: `client/src/app/services/workout-listen/workout-listener.service.ts`
- Test: `client/src/app/services/workout-listen/verdict.spec.ts`
- Test: `client/src/app/services/workout-listen/workout-listener.service.spec.ts`
- Test: `client/src/app/services/workout-runs/workout-run.spec.ts`

**Step 1: Write the failing test**

```diff
diff --git a/client/src/app/services/workout-listen/verdict.spec.ts b/client/src/app/services/workout-listen/verdict.spec.ts
index 897b865..61415fa 100644
--- a/client/src/app/services/workout-listen/verdict.spec.ts
+++ b/client/src/app/services/workout-listen/verdict.spec.ts
@@ -1,5 +1,19 @@
 import { ExpectedNote } from './listen-bars';
-import { PlayedNote, barVerdictOf } from './verdict';
+import { PlayedNote, barVerdictOf, playedNotesOf } from './verdict';
+
+describe('playedNotesOf', () => {
+  it("turns Basic Pitch's notes into the notes a verdict lines up: onsets from the bar, the slice's lead taken off", () => {
+    const detected = [
+      { pitch: 64, onsetSec: 0.6 },
+      { pitch: 66, onsetSec: 1.25 }
+    ];
+    expect(playedNotesOf(detected, 0.6)).toEqual([
+      { midi: 64, onsetSec: 0 },
+      { midi: 66, onsetSec: jasmine.any(Number) as unknown as number }
+    ]);
+    expect(playedNotesOf(detected, 0.6)[1].onsetSec).toBeCloseTo(0.65, 9);
+  });
+});
 
 describe('barVerdictOf', () => {
   // 60 BPM: a four-second bar of quarter notes, each right within 0.35 s.
```

```diff
diff --git a/client/src/app/services/workout-listen/workout-listener.service.spec.ts b/client/src/app/services/workout-listen/workout-listener.service.spec.ts
index 6c28655..7159899 100644
--- a/client/src/app/services/workout-listen/workout-listener.service.spec.ts
+++ b/client/src/app/services/workout-listen/workout-listener.service.spec.ts
@@ -1,5 +1,6 @@
 import { TestBed } from '@angular/core/testing';
-import { Subject } from 'rxjs';
+import { Subject, firstValueFrom } from 'rxjs';
+import { DetectedNote } from '../../models/transcription.model';
 import { PlaybackClock } from '../workout-stage';
 import { Calibration } from './calibration';
 import { ListenBar } from './listen-bars';
@@ -156,6 +157,7 @@ describe('WorkoutListenerService', () => {
         expect(passes[0].reachedSec).toBeCloseTo(5.5, 6);
         expect(passes[0].listened).toBeTrue();
         expect(passes[0].verdicts).toEqual({ 2: { state: 'unavailable', reason: 'Stopped before the bar ended.' } });
+        expect(passes[0].heard).toEqual({});
       });
 
       it('does not report a pass that never reached its first response', () => {
@@ -208,6 +210,44 @@ describe('WorkoutListenerService', () => {
         expect(passes[0].verdicts[2]).toEqual({ state: 'unavailable', reason: 'The page was left before its verdict came back.' });
       });
 
+      it('keeps what was heard in each bar judged - the audio, what Basic Pitch reported, the lead and the latency (W6)', async () => {
+        const audio = new Float32Array([0.1, -0.2, 0.3]);
+        // Basic Pitch heard the call's four notes, the slice beginning a beat (0.6 s) before the bar.
+        const detected: DetectedNote[] = [63, 61, 63, 64].map((pitch, index) => ({
+          id: `n${index}`,
+          pitch,
+          onsetSec: 0.6 + index * 0.6,
+          offsetSec: 0.9 + index * 0.6,
+          confidence: 0.8,
+          bendCents: []
+        }));
+        const seams = listener as unknown as {
+          sliceOf(): Promise<Float32Array>;
+          detectAudio(given: Float32Array): Promise<DetectedNote[]>;
+        };
+        spyOn(seams, 'sliceOf').and.callFake(() => Promise.resolve(audio.slice()));
+        // As `WorkerDetector` does: the audio is given away to its worker, its buffer transferred and left empty.
+        spyOn(seams, 'detectAudio').and.callFake(given => {
+          structuredClone(given, { transfer: [given.buffer] });
+          return Promise.resolve(detected);
+        });
+        jasmine.clock().install();
+        try {
+          const reported = firstValueFrom(listener.passes$);
+          clock$.next(at(0));
+          clock$.next(at(4600));
+          clock$.next(at(7000));
+          stop();
+          jasmine.clock().tick(2000);
+          const pass = await reported;
+          expect(pass.verdicts[2]).toEqual(jasmine.objectContaining({ state: 'done' }));
+          expect(pass.heard[2]).toEqual({ audio: jasmine.any(Float32Array) as never, detected, leadSec: 0.6, latencySec: 0.1, backend: null });
+          expect(Array.from(pass.heard[2].audio)).toEqual(Array.from(audio));
+        } finally {
+          jasmine.clock().uninstall();
+        }
+      });
+
       it('leaves a response being played unavailable when listening is turned off', () => {
         clock$.next(at(0));
         clock$.next(at(4600));
```

```diff
diff --git a/client/src/app/services/workout-runs/workout-run.spec.ts b/client/src/app/services/workout-runs/workout-run.spec.ts
index ddb7b78..371376d 100644
--- a/client/src/app/services/workout-runs/workout-run.spec.ts
+++ b/client/src/app/services/workout-runs/workout-run.spec.ts
@@ -14,6 +14,7 @@ describe('workoutRunOf', () => {
     reachedSec: 40.8,
     listened: true,
     verdicts: every(() => ({ state: 'done', verdict: verdictWith(4) })),
+    heard: {},
     ...partial
   });
 
```

**Step 2: Run it to see it fail**

```powershell
cd client; npx ng test --watch=false --browsers=ChromeHeadless --include="src/app/services/workout-listen/verdict.spec.ts" --include="src/app/services/workout-listen/workout-listener.service.spec.ts" --include="src/app/services/workout-runs/workout-run.spec.ts"
```

Expected: compile errors - no `playedNotesOf`, no `heard` on `ListenedPass`.

**Step 3: Implement**

```diff
diff --git a/client/src/app/services/workout-listen/verdict.ts b/client/src/app/services/workout-listen/verdict.ts
index b536eb7..45c71b8 100644
--- a/client/src/app/services/workout-listen/verdict.ts
+++ b/client/src/app/services/workout-listen/verdict.ts
@@ -1,3 +1,4 @@
+import { DetectedNote } from '../../models/transcription.model';
 import { ExpectedNote, ListenBar } from './listen-bars';
 
 /**
@@ -41,6 +42,15 @@ export interface PlayedNote {
   onsetSec: number;
 }
 
+/**
+ * What Basic Pitch reported for a bar's slice, as the notes its verdict lines up: onsets from the bar's start. The slice
+ * begins `leadSec` - a beat - before the bar, and the calibrated latency was taken off as it was cut. The listener and
+ * the real-take specs (W6) both go through here, so a take is judged exactly as it was on the page.
+ */
+export function playedNotesOf(detected: readonly Pick<DetectedNote, 'pitch' | 'onsetSec'>[], leadSec: number): PlayedNote[] {
+  return detected.map(note => ({ midi: note.pitch, onsetSec: note.onsetSec - leadSec }));
+}
+
 const COST = { missed: 1, extra: 0.4, wrongBase: 1.2, wrongTiming: 0.3 } as const;
 
 /** Lines `played` up against the bar's expected notes. Only what was played in the bar's own stretch of time counts. */
```

```diff
diff --git a/client/src/app/services/workout-listen/workout-listener.service.ts b/client/src/app/services/workout-listen/workout-listener.service.ts
index 1b65d94..76c9388 100644
--- a/client/src/app/services/workout-listen/workout-listener.service.ts
+++ b/client/src/app/services/workout-listen/workout-listener.service.ts
@@ -12,7 +12,7 @@ import { SongClock } from './listen-clock';
 import { ListenReply, ListenRequest } from './listen-protocol';
 import { LiveMarks, liveMarksAfter, liveMarksOf } from './live-marks';
 import { TrackedHop, TrackedNote } from './pitch-tracker';
-import { BarVerdict, barVerdictOf } from './verdict';
+import { BarVerdict, barVerdictOf, playedNotesOf } from './verdict';
 
 /**
  * The listener (W4, design Part 3): the microphone, the live marks and the per-bar verdicts. Provided by the workout
@@ -30,6 +30,9 @@ import { BarVerdict, barVerdictOf } from './verdict';
  * **Every pass is reported** (W5), listening or not: once a pass is over - the loop coming round, Stop, the end, the
  * exercise changing, the page left - and every verdict of it has landed, `passes$` says how far it played and what was
  * heard. The page keeps it as a run.
+ *
+ * **Every bar judged keeps what was heard** (W6): the audio Basic Pitch was given and what it reported, on the pass, so
+ * a run can be saved as takes to tune the verdicts against.
  */
 
 export type ListenStatus = 'off' | 'starting' | 'needsCalibration' | 'calibrating' | 'listening' | 'denied' | 'failed';
@@ -60,6 +63,20 @@ export interface ListenState {
   backend: string | null;
 }
 
+/** What listening heard in a response (W6): the audio Basic Pitch was given, and what it reported. */
+export interface HeardBar {
+  /** The bar's stretch of the mic, a beat either side, mono at `DETECTION_SAMPLE_RATE`. */
+  audio: Float32Array;
+  /** What Basic Pitch reported, onsets from the audio's start. */
+  detected: DetectedNote[];
+  /** How far the audio begins before the bar: a beat. */
+  leadSec: number;
+  /** The calibrated latency taken off as the bar was cut. */
+  latencySec: number;
+  /** Where Basic Pitch ran: `webgl`, `cpu`. */
+  backend: string | null;
+}
+
 /**
  * One pass of the bars listened to, once it is over and its verdicts are in (W5): what a run is made of. A pass is the
  * exercise from its start until the loop comes round, Stop, its end, another exercise or tempo, or the page is left;
@@ -76,6 +93,8 @@ export interface ListenedPass {
   listened: boolean;
   /** By view bar: each response begun while listening, and what was heard. None is pending. */
   verdicts: Record<number, AttemptVerdict>;
+  /** By view bar: each response judged, what Basic Pitch was given and reported (W6). */
+  heard: Record<number, HeardBar>;
 }
 
 /** A pass being played, or over and waiting on its verdicts. */
@@ -86,6 +105,7 @@ interface PassRecord {
   /** Decided as its first response begins: null before. */
   listened: boolean | null;
   verdicts: Record<number, AttemptVerdict>;
+  heard: Record<number, HeardBar>;
 }
 
 const OFF: ListenState = {
@@ -467,16 +487,23 @@ export class WorkoutListenerService implements OnDestroy {
   }
 
   private async judge(bar: ListenBar, pass: number, range: MicRange): Promise<void> {
-    const detected = await this.detectRange(range);
-    if (!detected) {
+    const audio = await this.sliceOf(range);
+    // Basic Pitch is given its audio, not lent it - the buffer goes to its worker - so the take keeps a copy.
+    const kept = audio?.slice() ?? null;
+    const detected = audio && !this.detectorBroken ? await this.detectAudio(audio) : null;
+    if (!kept || !detected) {
       const reason = this.worker ? (this.detectorBroken ?? 'The detector could not run.') : 'Listening was turned off.';
       this.land(bar, pass, { state: 'unavailable', reason });
       return;
     }
     // The slice began a beat before the bar.
-    const beatSec = bar.barSec / 4;
-    const played = detected.map(note => ({ midi: note.pitch, onsetSec: note.onsetSec - beatSec }));
-    this.land(bar, pass, { state: 'done', verdict: barVerdictOf(bar, played) });
+    const leadSec = bar.barSec / 4;
+    const record = pass === this.pass ? this.record : this.closing.get(pass);
+    if (record) {
+      const latencySec = this.state.value.calibration?.latencySec ?? 0;
+      record.heard[bar.bar] = { audio: kept, detected, leadSec, latencySec, backend: this.state.value.backend };
+    }
+    this.land(bar, pass, { state: 'done', verdict: barVerdictOf(bar, playedNotesOf(detected, leadSec)) });
   }
 
   /**
@@ -496,7 +523,11 @@ export class WorkoutListenerService implements OnDestroy {
   /** What Basic Pitch hears in a stretch of the mic, onsets from its start; null when it cannot run. */
   private async detectRange(range: MicRange): Promise<DetectedNote[] | null> {
     const audio = await this.sliceOf(range);
-    if (!audio || this.detectorBroken) return null;
+    return audio && !this.detectorBroken ? this.detectAudio(audio) : null;
+  }
+
+  /** What Basic Pitch hears in a slice of the mic, onsets from its start; null when it cannot run. */
+  private async detectAudio(audio: Float32Array): Promise<DetectedNote[] | null> {
     const run = this.detections.then(async () => {
       const started = performance.now();
       const result = await this.detector.detect(audio, DETECTION_SAMPLE_RATE, () => undefined);
@@ -544,7 +575,8 @@ export class WorkoutListenerService implements OnDestroy {
       startedAt: record.startedAt ?? Date.now(),
       reachedSec: record.reachedSec,
       listened: record.listened ?? false,
-      verdicts: { ...record.verdicts }
+      verdicts: { ...record.verdicts },
+      heard: { ...record.heard }
     });
   }
 
@@ -583,7 +615,7 @@ export class WorkoutListenerService implements OnDestroy {
 }
 
 function passRecordOf(bars: ListenBar[]): PassRecord {
-  return { bars, startedAt: null, reachedSec: 0, listened: null, verdicts: {} };
+  return { bars, startedAt: null, reachedSec: 0, listened: null, verdicts: {}, heard: {} };
 }
 
 function storedCalibrationsOf(): Record<string, Calibration> {
```

**Step 4: Run it to see it pass** - the same command; **37 specs pass**.

**Step 5: Commit**

```powershell
cd client; git add src/app/services/workout-listen/verdict.ts src/app/services/workout-listen/workout-listener.service.ts src/app/services/workout-listen/verdict.spec.ts src/app/services/workout-listen/workout-listener.service.spec.ts src/app/services/workout-runs/workout-run.spec.ts
```

Commit message (never stage `client/yarn.lock`):

```
feat: Keep what the Mode Workout's listener heard in each response - its audio and Basic Pitch's notes

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

---

### Task 2: Correct a run's marks, and score by them

`correctedRunOf(run, bar, note, mark | null)`: the run with one note of one response marked as the player says -
the attempt's verdict rebuilt from the marks, listening's own kept in `heardMarks` - and scored again if it was scored.
`null`, or the mark heard, takes the correction back. `correctedNotesOf(attempt)` and `correctionsIn(run)` count them;
`RunAttempt.heardMarks` is optional, so every run already stored still reads. History rows gain `corrections`.

**Files:**
- Modify: `client/src/app/services/workout-runs/workout-run.ts`
- Modify: `client/src/app/services/workout-runs/run-history.ts`
- Test: `client/src/app/services/workout-runs/workout-run.spec.ts`
- Test: `client/src/app/services/workout-runs/run-history.spec.ts`

**Step 1: Write the failing test**

```diff
diff --git a/client/src/app/services/workout-runs/workout-run.spec.ts b/client/src/app/services/workout-runs/workout-run.spec.ts
index 371376d..62f8535 100644
--- a/client/src/app/services/workout-runs/workout-run.spec.ts
+++ b/client/src/app/services/workout-runs/workout-run.spec.ts
@@ -1,6 +1,7 @@
 import { AttemptVerdict, ListenedPass } from '../workout-listen/workout-listener.service';
 import { MODE_WORKOUT_GENERATOR_VERSION } from '../../models/mode-workout.model';
-import { rebuildableRun, workoutRunOf, workoutRunRecordOf } from './workout-run';
+import { correctedNotesOf, correctedRunOf, correctionsIn, rebuildableRun, workoutRunOf, workoutRunRecordOf } from './workout-run';
+import { runPassesStep } from './workout-ladder';
 import { RESPONSE_BARS, exerciseBarsAt, runInputsOf, runStartOf, scoredRunOf, verdictWith } from './workout-runs.spec-helper';
 
 describe('workoutRunOf', () => {
@@ -97,3 +98,57 @@ describe('workoutRunRecordOf', () => {
     expect(workoutRunRecordOf({ ...scoredRunOf(4), inputs: { modeId: 'lydian' } })).toBeNull();
   });
 });
+
+describe('correctedRunOf (W6)', () => {
+  // Twelve responses of four quarters, each all right but the first, which missed its last note: 47 of 48.
+  const runWithAMiss = () => scoredRunOf([3, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4], { id: 'run-a' });
+
+  it("takes the player's mark as the verdict, scores the response and the run by it, and keeps what listening heard", () => {
+    const corrected = correctedRunOf(runWithAMiss(), 2, 3, 'right');
+    const first = corrected.attempts[0];
+    expect(first.verdict?.notes[3].mark).toBe('right');
+    expect(first.verdict?.accuracy).toBe(1);
+    expect(first.heardMarks).toEqual(['right', 'right', 'right', 'missed']);
+    expect(corrected.accuracy).toBe(1);
+    expect(correctedNotesOf(first)).toEqual([3]);
+    expect(correctionsIn(corrected)).toBe(1);
+  });
+
+  it('puts a note back as heard - by null, or by its heard mark - and forgets the correction', () => {
+    const corrected = correctedRunOf(runWithAMiss(), 2, 3, 'right');
+    for (const back of [correctedRunOf(corrected, 2, 3, null), correctedRunOf(corrected, 2, 3, 'missed')]) {
+      expect(back).toEqual(runWithAMiss() as never);
+      expect(back.attempts[0].heardMarks).toBeUndefined();
+      expect(back.accuracy).toBe(47 / 48);
+    }
+  });
+
+  it('can take a pass away: a response marked down under the floor fails the step', () => {
+    const run = scoredRunOf(4);
+    expect(runPassesStep(run)).toBeTrue();
+    const marked = correctedRunOf(correctedRunOf(run, 3, 0, 'wrong'), 3, 1, 'late');
+    expect(marked.attempts[1].verdict?.accuracy).toBe(0.5);
+    expect(marked.accuracy).toBe(46 / 48);
+    expect(runPassesStep(marked)).toBeFalse();
+  });
+
+  it('keeps a note\'s timing as heard: a late correction still has its offset, a missed one none', () => {
+    const marked = correctedRunOf(scoredRunOf(4, { meanOffsetMs: 0 }), 2, 0, 'late');
+    expect(marked.attempts[0].verdict?.notes[0]).toEqual({ mark: 'late', offsetMs: 0, playedMidi: 64 });
+    expect(marked.meanOffsetMs).toBe(0);
+  });
+
+  it('corrects a response of a run that was not scored, and leaves the run unscored', () => {
+    const stopped = { ...runWithAMiss(), ended: 'stopped' as const, accuracy: null, meanOffsetMs: null };
+    const corrected = correctedRunOf(stopped, 2, 3, 'right');
+    expect(corrected.attempts[0].verdict?.accuracy).toBe(1);
+    expect(corrected.accuracy).toBeNull();
+  });
+
+  it('leaves a response with no verdict, or a note it does not have, as it was', () => {
+    const unheard = { ...scoredRunOf(4), attempts: scoredRunOf(4).attempts.map(attempt => ({ ...attempt, verdict: null, reason: 'Stopped before the bar ended.' })) };
+    expect(correctedRunOf(unheard, 2, 0, 'wrong').attempts).toEqual(unheard.attempts);
+    const run = scoredRunOf(4);
+    expect(correctedRunOf(run, 2, 9, 'wrong').attempts).toEqual(run.attempts);
+  });
+});
```

```diff
diff --git a/client/src/app/services/workout-runs/run-history.spec.ts b/client/src/app/services/workout-runs/run-history.spec.ts
index abce26f..20db865 100644
--- a/client/src/app/services/workout-runs/run-history.spec.ts
+++ b/client/src/app/services/workout-runs/run-history.spec.ts
@@ -1,5 +1,6 @@
 import { MODE_WORKOUT_GENERATOR_VERSION } from '../../models/mode-workout.model';
 import { accuracyTrendOf, historyRowsOf, runReviewOf, runTimeOf, trendYOf } from './run-history';
+import { correctedRunOf } from './workout-run';
 import { runInputsOf, scoredRunOf, verdictWith } from './workout-runs.spec-helper';
 
 describe('the run history', () => {
@@ -73,4 +74,17 @@ describe('the run history', () => {
     expect(review.caption).toBe(`${runTimeOf(run.startedAt)} · ${Math.round((run.accuracy ?? 0) * 100)}%`);
     expect(runReviewOf({ ...run, accuracy: null }).caption).toContain('not scored');
   });
+
+  it("counts a run's corrected notes, and grades and scores a corrected response by its corrected marks (W6)", () => {
+    const run = correctedRunOf(correctedRunOf(scoredRunOf(4), 2, 0, 'wrong'), 2, 1, 'missed');
+    const [row] = historyRowsOf([run], ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B']);
+    expect(row.corrections).toBe(2);
+    expect(row.result).toBe('96%');
+    expect(row.passed).toBeFalse();
+    const review = runReviewOf(run);
+    expect(review.cells[0].grade).toBe('poor');
+    expect(review.verdicts[2]).toEqual({ state: 'done', verdict: run.attempts[0].verdict } as never);
+    expect(historyRowsOf([scoredRunOf(4)], [])[0].corrections).toBe(0);
+  });
+
 });
```

**Step 2: Run it to see it fail**

```powershell
cd client; npx ng test --watch=false --browsers=ChromeHeadless --include="src/app/services/workout-runs/workout-run.spec.ts" --include="src/app/services/workout-runs/run-history.spec.ts"
```

Expected: compile errors - no `correctedRunOf`, `correctionsIn`, `heardMarks`; no `corrections` on a history row.

**Step 3: Implement**

```diff
diff --git a/client/src/app/services/workout-runs/workout-run.ts b/client/src/app/services/workout-runs/workout-run.ts
index b024008..a80e3c4 100644
--- a/client/src/app/services/workout-runs/workout-run.ts
+++ b/client/src/app/services/workout-runs/workout-run.ts
@@ -1,6 +1,6 @@
 import { ExerciseKind, LoopChord, MODE_WORKOUT_GENERATOR_VERSION, WorkoutInstrument } from '../../models/mode-workout.model';
 import { ListenBar } from '../workout-listen/listen-bars';
-import { BarVerdict } from '../workout-listen/verdict';
+import { BarVerdict, NoteMark } from '../workout-listen/verdict';
 import { AttemptVerdict, ListenedPass } from '../workout-listen/workout-listener.service';
 
 /**
@@ -9,6 +9,10 @@ import { AttemptVerdict, ListenedPass } from '../workout-listen/workout-listener
  *
  * A workout is derived from its inputs, never stored, so a run keeps only those inputs and the verdicts. While the
  * generator is the same version, the inputs rebuild the run's tab exactly and its marks go back on it.
+ *
+ * **The player can correct any mark** (W6, the user's decision of 2026-12-02): they heard themselves better than the
+ * app did. The correction is the verdict from then on - the response, the run and the ladder are scored by it - and the
+ * marks listening gave are kept beside it, so the run can be saved as takes to tune listening against.
  */
 
 /** What a run was played with: enough to rebuild its tab exactly while `generatorVersion` is the generator's own. */
@@ -39,6 +43,11 @@ export interface RunAttempt {
   /** Basic Pitch's verdict; null with a `reason` when there is none. */
   verdict: BarVerdict | null;
   reason: string | null;
+  /**
+   * The marks listening gave, once the player has corrected any (W6): `verdict` then holds the corrected marks. Absent
+   * while nothing is corrected - every run before W6, and most after.
+   */
+  heardMarks?: NoteMark[];
 }
 
 export interface WorkoutRun {
@@ -128,6 +137,57 @@ function meanOffsetOf(verdicts: readonly BarVerdict[]): number | null {
   return offsets.length ? Math.round(offsets.reduce((sum, offset) => sum + offset, 0) / offsets.length) : null;
 }
 
+/** The notes of a response the player has corrected: their indexes. */
+export function correctedNotesOf(attempt: RunAttempt): number[] {
+  const heard = attempt.heardMarks;
+  const notes = attempt.verdict?.notes ?? [];
+  return heard ? notes.flatMap((note, index) => (note.mark !== heard[index] ? [index] : [])) : [];
+}
+
+/** How many notes of a run the player has corrected. */
+export function correctionsIn(run: WorkoutRun): number {
+  return run.attempts.reduce((sum, attempt) => sum + correctedNotesOf(attempt).length, 0);
+}
+
+/**
+ * `run` with note `note` of the response at view bar `bar` marked `mark` by the player - or put back as listening heard
+ * it, when `mark` is null - and scored again: the response, and the run if it was scored. A response with no verdict has
+ * nothing to correct, and comes back as it was.
+ */
+export function correctedRunOf(run: WorkoutRun, bar: number, note: number, mark: NoteMark | null): WorkoutRun {
+  const attempts = run.attempts.map(attempt => {
+    const verdict = attempt.verdict;
+    if (attempt.bar !== bar || !verdict || note < 0 || note >= verdict.notes.length) return attempt;
+    const heard = attempt.heardMarks ?? verdict.notes.map(each => each.mark);
+    const marks = verdict.notes.map((each, index) => (index === note ? (mark ?? heard[index]) : each.mark));
+    const { heardMarks: _, ...rest } = attempt;
+    const corrected = marks.some((each, index) => each !== heard[index]);
+    return { ...rest, verdict: verdictMarked(verdict, marks), ...(corrected ? { heardMarks: heard } : {}) };
+  });
+  const judged = attempts.flatMap(attempt => (attempt.verdict ? [attempt.verdict] : []));
+  return {
+    ...run,
+    attempts,
+    accuracy: run.accuracy === null ? null : accuracyOf(judged),
+    meanOffsetMs: run.accuracy === null ? run.meanOffsetMs : meanOffsetOf(judged)
+  };
+}
+
+/** `verdict` with its notes marked `marks`, its accuracy and mean offset worked out again as `barVerdictOf` does. */
+function verdictMarked(verdict: BarVerdict, marks: readonly NoteMark[]): BarVerdict {
+  const notes = verdict.notes.map((each, index) => ({ ...each, mark: marks[index] }));
+  const right = notes.filter(each => each.mark === 'right').length;
+  const offsets = notes.flatMap(each =>
+    (each.mark === 'right' || each.mark === 'early' || each.mark === 'late') && each.offsetMs !== null ? [each.offsetMs] : []
+  );
+  return {
+    notes,
+    extras: verdict.extras,
+    accuracy: notes.length ? right / notes.length : 0,
+    meanOffsetMs: offsets.length ? offsets.reduce((sum, offset) => sum + offset, 0) / offsets.length : null
+  };
+}
+
 /** Whether a run's tab can be rebuilt as it was: the generator has not changed since. */
 export function rebuildableRun(run: WorkoutRun): boolean {
   return run.inputs.generatorVersion === MODE_WORKOUT_GENERATOR_VERSION;
```

```diff
diff --git a/client/src/app/services/workout-runs/run-history.ts b/client/src/app/services/workout-runs/run-history.ts
index c5fc864..275950f 100644
--- a/client/src/app/services/workout-runs/run-history.ts
+++ b/client/src/app/services/workout-runs/run-history.ts
@@ -1,6 +1,6 @@
 import { AttemptVerdict } from '../workout-listen/workout-listener.service';
 import { PASS_ACCURACY, PASS_FLOOR, onLadder, runPassesStep } from './workout-ladder';
-import { WorkoutRun, rebuildableRun } from './workout-run';
+import { WorkoutRun, correctionsIn, rebuildableRun } from './workout-run';
 
 /**
  * What the History view shows of an exercise's runs (W5, design Part 4), and what opening one puts back on the stage.
@@ -21,6 +21,8 @@ export interface HistoryRow {
   result: string;
   /** `12 ms late`, `On time`, or ''. */
   timing: string;
+  /** How many of its notes the player corrected (W6): its score is theirs. */
+  corrections: number;
   /** It passed its step. */
   passed: boolean;
   /** Its marks can go back on its tab: it was listened to, and the generator has not changed since. */
@@ -64,6 +66,7 @@ export function historyRowsOf(runs: readonly WorkoutRun[], tonicNames: readonly
         offLadder: !onLadder(run.inputs.tempo),
         result: resultOf(run),
         timing: timingOf(run.meanOffsetMs),
+        corrections: correctionsIn(run),
         passed: runPassesStep(run),
         openable: run.attempts.length > 0 && rebuildable,
         note: run.attempts.length > 0 && !rebuildable ? 'Made by an earlier generator: its tab cannot be rebuilt, so only its numbers are shown.' : null
```

**Step 4: Run it to see it pass** - the same command; **24 specs pass**.

**Step 5: Commit**

```powershell
cd client; git add src/app/services/workout-runs/workout-run.ts src/app/services/workout-runs/run-history.ts src/app/services/workout-runs/workout-run.spec.ts src/app/services/workout-runs/run-history.spec.ts
```

Commit message (never stage `client/yarn.lock`):

```
feat: Let the player correct a Mode Workout run's marks, and score the run and the ladder by them

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

---

### Task 3: Keep corrections, and hold the latest runs' audio

`WorkoutRunsService.record(run, heard)` holds a run's bars and `HeardBar`s in memory, for the latest five runs
(`HEARD_RUNS`); `heardOf(runId)` gives them back. `correct(runId, bar, note, mark)` stores the corrected run and
publishes the ladders again. Clearing drops the held audio of the runs it clears.

**Files:**
- Modify: `client/src/app/services/workout-runs/workout-runs.service.ts`
- Test: `client/src/app/services/workout-runs/workout-runs.service.spec.ts`

**Step 1: Write the failing test**

```diff
diff --git a/client/src/app/services/workout-runs/workout-runs.service.spec.ts b/client/src/app/services/workout-runs/workout-runs.service.spec.ts
index 777e52d..6a20356 100644
--- a/client/src/app/services/workout-runs/workout-runs.service.spec.ts
+++ b/client/src/app/services/workout-runs/workout-runs.service.spec.ts
@@ -1,7 +1,7 @@
 import { TestBed } from '@angular/core/testing';
 import { firstValueFrom, filter } from 'rxjs';
-import { WORKOUT_RUNS_DB, WorkoutRunsService } from './workout-runs.service';
-import { runInputsOf, scoredRunOf } from './workout-runs.spec-helper';
+import { HEARD_RUNS, HeardRun, WORKOUT_RUNS_DB, WorkoutRunsService } from './workout-runs.service';
+import { exerciseBarsAt, runInputsOf, scoredRunOf } from './workout-runs.spec-helper';
 
 /**
  * Against a real IndexedDB, under a database name of the spec's own (`WORKOUT_RUNS_DB`), deleted after it, so nothing
@@ -81,4 +81,49 @@ describe('WorkoutRunsService', () => {
     await service.record(scoredRunOf(4));
     expect((await shown).modeId).toBe('lydian');
   });
+
+  describe('corrections and takes (W6)', () => {
+    const heardRun = (): HeardRun => ({
+      bars: exerciseBarsAt(100),
+      heard: { 2: { audio: new Float32Array(4), detected: [], leadSec: 0.6, latencySec: 0.1, backend: 'webgl' } }
+    });
+
+    it('keeps a correction, scores the run and the ladder by it, and reads it back', async () => {
+      await service.show('lydian', 'guitar');
+      const run = scoredRunOf(4, { startedAt: 1 });
+      await service.record(run);
+      expect(service.snapshot.ladders[1].passed).toBe(100);
+
+      const corrected = await service.correct(run.id, 2, 0, 'wrong');
+      await service.correct(run.id, 2, 1, 'missed');
+      expect(corrected?.attempts[0].verdict?.notes[0].mark).toBe('wrong');
+      expect(service.snapshot.runs[0].attempts[0].verdict?.accuracy).toBe(0.5);
+      expect(service.snapshot.ladders[1].passed).toBeNull();
+
+      await service.show('lydian', 'bass');
+      await service.show('lydian', 'guitar');
+      expect(service.snapshot.runs[0].attempts[0].heardMarks).toEqual(['right', 'right', 'right', 'right']);
+      expect(service.snapshot.runs[0].accuracy).toBe(46 / 48);
+      expect(await service.correct('no-such-run', 2, 0, 'wrong')).toBeNull();
+    });
+
+    it(`holds what was heard in the latest ${HEARD_RUNS} runs heard, and nothing for a run nothing was heard in`, async () => {
+      await service.show('lydian', 'guitar');
+      const runs = Array.from({ length: HEARD_RUNS + 1 }, (_, index) => scoredRunOf(4, { id: `run-${index}`, startedAt: index }));
+      for (const run of runs) await service.record(run, heardRun());
+      await service.record(scoredRunOf(4, { id: 'unheard' }), { bars: exerciseBarsAt(100), heard: {} });
+      expect(service.heardOf('run-0')).toBeNull();
+      expect(service.heardOf(`run-${HEARD_RUNS}`)?.heard[2].backend).toBe('webgl');
+      expect(service.heardOf('unheard')).toBeNull();
+    });
+
+    it('lets go of what was heard in the runs it clears', async () => {
+      await service.show('lydian', 'guitar');
+      await service.record(scoredRunOf(4, { id: 'one' }), heardRun());
+      await service.record(scoredRunOf(4, { id: 'two', exercise: 2 }), heardRun());
+      await service.clear(1);
+      expect(service.heardOf('one')).toBeNull();
+      expect(service.heardOf('two')).not.toBeNull();
+    });
+  });
 });
```

**Step 2: Run it to see it fail**

```powershell
cd client; npx ng test --watch=false --browsers=ChromeHeadless --include="src/app/services/workout-runs/workout-runs.service.spec.ts"
```

Expected: compile errors - no `heardOf`, no `correct`, `record` takes one argument.

**Step 3: Implement**

```diff
diff --git a/client/src/app/services/workout-runs/workout-runs.service.ts b/client/src/app/services/workout-runs/workout-runs.service.ts
index ae2cf7a..6101162 100644
--- a/client/src/app/services/workout-runs/workout-runs.service.ts
+++ b/client/src/app/services/workout-runs/workout-runs.service.ts
@@ -3,8 +3,11 @@ import { BehaviorSubject, Observable } from 'rxjs';
 import { WorkoutInstrument } from '../../models/mode-workout.model';
 import { messageOf } from '../error-message';
 import { committed } from '../indexed-db';
+import { ListenBar } from '../workout-listen/listen-bars';
+import { NoteMark } from '../workout-listen/verdict';
+import { HeardBar } from '../workout-listen/workout-listener.service';
 import { ExerciseLadder, laddersOf } from './workout-ladder';
-import { WorkoutRun, workoutRunRecordOf } from './workout-run';
+import { WorkoutRun, correctedRunOf, workoutRunRecordOf } from './workout-run';
 
 /**
  * The IndexedDB database runs are kept in: `workout-runs`. A token, as `SONG_LIBRARY_DB` is, so each spec opens a
@@ -38,6 +41,18 @@ export interface WorkoutProgress {
   error: string | null;
 }
 
+/** What listening heard in a run (W6): the bars it listened to, and each response judged, by view bar. */
+export interface HeardRun {
+  bars: ListenBar[];
+  heard: Record<number, HeardBar>;
+}
+
+/**
+ * How many runs' audio is held for Save takes: the latest listened. A run's audio is a few megabytes - a bar and two
+ * beats per response, at 22.05 kHz - and is held in memory only, never stored: a take is saved while it is fresh.
+ */
+export const HEARD_RUNS = 5;
+
 const NOTHING: WorkoutProgress = { modeId: null, instrument: null, runs: [], ladders: laddersOf([]), loading: false, error: null };
 
 /**
@@ -49,6 +64,9 @@ const NOTHING: WorkoutProgress = { modeId: null, instrument: null, runs: [], lad
  * fails is left out and logged - a run is a line of history, not work the user would lose.
  *
  * Nothing here throws at the page: a failure is put in `progress$`'s `error`, and the workout plays on.
+ *
+ * **Corrections and takes (W6):** `correct` keeps the player's mark for a note, and the run is scored by it. What
+ * listening heard in the latest `HEARD_RUNS` runs is held in memory, until the app is reloaded, for Save takes.
  */
 @Injectable({ providedIn: 'root' })
 export class WorkoutRunsService {
@@ -58,6 +76,8 @@ export class WorkoutRunsService {
   private readyPromise: Promise<IDBDatabase> | null = null;
   /** The newest read started, so an older one finishing after it cannot replace its result. */
   private reads = 0;
+  /** What listening heard, by run id, oldest first: at most `HEARD_RUNS`. */
+  private readonly heardRuns = new Map<string, HeardRun>();
 
   readonly progress$: Observable<WorkoutProgress> = this.progressSubject.asObservable();
 
@@ -72,8 +92,23 @@ export class WorkoutRunsService {
     await this.read(modeId, instrument);
   }
 
-  /** Keeps `run`, and adds it to the history shown when it is of the same mode and instrument. */
-  async record(run: WorkoutRun): Promise<void> {
+  /** What listening heard in a run, while it is one of the latest `HEARD_RUNS` heard; null after, or if nothing was. */
+  heardOf(runId: string): HeardRun | null {
+    return this.heardRuns.get(runId) ?? null;
+  }
+
+  /**
+   * Keeps `run`, and adds it to the history shown when it is of the same mode and instrument. What listening heard in
+   * it, if anything, is held for Save takes.
+   */
+  async record(run: WorkoutRun, heard: HeardRun | null = null): Promise<void> {
+    if (heard && Object.keys(heard.heard).length > 0) {
+      this.heardRuns.set(run.id, heard);
+      for (const id of this.heardRuns.keys()) {
+        if (this.heardRuns.size <= HEARD_RUNS) break;
+        this.heardRuns.delete(id);
+      }
+    }
     try {
       const transaction = (await this.database()).transaction(STORE_NAME, 'readwrite');
       transaction.objectStore(STORE_NAME).add(run);
@@ -88,6 +123,30 @@ export class WorkoutRunsService {
     this.publish({ ...shown, runs, ladders: laddersOf(runs, EXERCISES), error: null });
   }
 
+  /**
+   * Marks note `note` of the response at view bar `bar` of a run shown `mark` - or puts it back as heard, with null -
+   * and keeps the run scored by it (W6). The ladder follows. Returns the run as it now is; null when it is not shown,
+   * or could not be kept.
+   */
+  async correct(runId: string, bar: number, note: number, mark: NoteMark | null): Promise<WorkoutRun | null> {
+    const shown = this.snapshot;
+    const run = shown.runs.find(each => each.id === runId);
+    if (!run) return null;
+    const corrected = correctedRunOf(run, bar, note, mark);
+    try {
+      const transaction = (await this.database()).transaction(STORE_NAME, 'readwrite');
+      transaction.objectStore(STORE_NAME).put(corrected);
+      await committed(transaction, ABANDONED);
+    } catch (error) {
+      this.publish({ ...this.snapshot, error: `The correction could not be kept: ${messageOf(error)}` });
+      return null;
+    }
+    const now = this.snapshot;
+    const runs = now.runs.map(each => (each.id === runId ? corrected : each));
+    this.publish({ ...now, runs, ladders: laddersOf(runs, EXERCISES), error: null });
+    return corrected;
+  }
+
   /**
    * Deletes the history of one exercise of the mode and instrument shown - or of all ten, with `exercise` null - and
    * with it their ladders. Cannot be undone: the page asks first.
@@ -114,6 +173,8 @@ export class WorkoutRunsService {
       this.publish({ ...this.snapshot, error: `The history could not be cleared: ${messageOf(error)}` });
       return;
     }
+    const cleared = this.snapshot.runs.filter(run => exercise === null || run.exercise === exercise);
+    cleared.forEach(run => this.heardRuns.delete(run.id));
     await this.read(modeId, instrument);
   }
 
```

**Step 4: Run it to see it pass** - the same command; **7 specs pass**.

**Step 5: Commit**

```powershell
cd client; git add src/app/services/workout-runs/workout-runs.service.ts src/app/services/workout-runs/workout-runs.service.spec.ts
```

Commit message (never stage `client/yarn.lock`):

```
feat: Keep Mode Workout corrections, and hold the latest runs' audio for takes

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

---

### Task 4: A run as takes

`workoutTakeOf(run, heard, device, savedAt)`: the take file - see Decisions, Takes. `takeFileNameOf` names it;
`pcm16Base64Of` and `audioOfPcm16Base64` carry the audio; `workoutTakeRecordOf` checks a parsed file, as the fixture
script and the spec read it.

**Files:**
- Create: `client/src/app/services/workout-runs/workout-take.ts`
- Test: `client/src/app/services/workout-runs/workout-take.spec.ts`

**Step 1: Write the failing test**

```typescript
// src/app/services/workout-runs/workout-take.spec.ts
import { DetectedNote } from '../../models/transcription.model';
import { DETECTION_SAMPLE_RATE } from '../note-detector';
import { correctedRunOf } from './workout-run';
import { HeardRun } from './workout-runs.service';
import { exerciseBarsAt, scoredRunOf } from './workout-runs.spec-helper';
import {
  TAKE_FORMAT,
  audioOfPcm16Base64,
  pcm16Base64Of,
  takeFileNameOf,
  workoutTakeOf,
  workoutTakeRecordOf
} from './workout-take';

describe('workoutTakeOf (W6)', () => {
  const note = (pitch: number, onsetSec: number): DetectedNote => ({
    id: `n${onsetSec}`,
    pitch,
    onsetSec,
    offsetSec: onsetSec + 0.31234,
    confidence: 0.81234,
    bendCents: []
  });
  // Heard: the first two responses of the exercise at 100 BPM, bars 2 and 3.
  const heard = (): HeardRun => ({
    bars: exerciseBarsAt(100),
    heard: {
      2: { audio: new Float32Array([0, 0.5, -0.5]), detected: [note(64, 0.6)], leadSec: 0.6, latencySec: 0.1, backend: 'webgl' },
      3: { audio: new Float32Array([0.25]), detected: [], leadSec: 0.6, latencySec: 0.1, backend: 'webgl' }
    }
  });

  it('keeps each response heard: its bar as listened to, what Basic Pitch reported, the marks heard and the truth', () => {
    const run = correctedRunOf(scoredRunOf(4, { id: 'run-a', startedAt: 1_000 }), 2, 3, 'late');
    const take = workoutTakeOf(run, heard(), 'Interface (USB)', new Date(Date.UTC(2026, 11, 2, 9, 14)));

    expect(take.format).toBe(TAKE_FORMAT);
    expect(take.savedAt).toBe('2026-12-02T09:14:00.000Z');
    expect(take.run).toEqual({ id: 'run-a', startedAt: 1_000, exercise: 1, inputs: run.inputs });
    expect(take.device).toBe('Interface (USB)');
    expect(take.sampleRate).toBe(DETECTION_SAMPLE_RATE);
    // Only the bars still heard: the run's other ten responses have no audio held.
    expect(take.bars.map(bar => bar.bar)).toEqual([2, 3]);

    const [first] = take.bars;
    const listened = exerciseBarsAt(100)[0];
    expect(first).toEqual(
      jasmine.objectContaining({
        chordIndex: 0,
        attempt: 1,
        barSec: listened.barSec,
        fromSec: listened.fromSec,
        toSec: listened.toSec,
        expected: listened.expected,
        detected: [[0.6, 64, 0.3123, 0.812]],
        leadSec: 0.6,
        latencySec: 0.1,
        backend: 'webgl',
        heard: ['right', 'right', 'right', 'right'],
        truth: ['right', 'right', 'right', 'late']
      })
    );
    expect(take.bars[1].heard).toEqual(take.bars[1].truth);
    expect(audioOfPcm16Base64(first.audio ?? '')[1]).toBeCloseTo(0.5, 4);
  });

  it('leaves out a response with no verdict', () => {
    const run = scoredRunOf(4);
    run.attempts[0] = { ...run.attempts[0], verdict: null, reason: 'Stopped before the bar ended.' };
    expect(workoutTakeOf(run, heard(), null, new Date()).bars.map(bar => bar.bar)).toEqual([3]);
  });

  it('names its file for the mode, exercise, tempo and when it was played', () => {
    const startedAt = new Date(2026, 11, 2, 9, 4).getTime();
    const take = workoutTakeOf(scoredRunOf(4, { startedAt }), heard(), null, new Date());
    expect(takeFileNameOf(take)).toBe('take-lydian-ex1-100bpm-2026-12-02-0904.json');
  });

  it('writes audio as 16-bit PCM and reads it back, clamped to full scale', () => {
    const audio = Float32Array.from({ length: 70_000 }, (_, index) => Math.sin(index / 7) * 1.2);
    const back = audioOfPcm16Base64(pcm16Base64Of(audio));
    expect(back.length).toBe(audio.length);
    expect(back[1]).toBeCloseTo(Math.sin(1 / 7) * 1.2, 4);
    expect(Math.max(...back.subarray(0, 100))).toBe(1);
  });

  it('reads back a take it wrote, through JSON, and refuses what is not one', () => {
    const take = workoutTakeOf(scoredRunOf(4), heard(), null, new Date());
    expect(workoutTakeRecordOf(JSON.parse(JSON.stringify(take)))).toEqual(take);
    expect(workoutTakeRecordOf({ ...take, version: 2 })).toBeNull();
    expect(workoutTakeRecordOf({ ...take, bars: [{ ...take.bars[0], truth: ['right'] }] })).toBeNull();
    expect(workoutTakeRecordOf({ ...take, bars: [{ ...take.bars[0], detected: [[0.6, 64]] }] })).toBeNull();
    expect(workoutTakeRecordOf('a take')).toBeNull();
  });
});
```

**Step 2: Run it to see it fail**

```powershell
cd client; npx ng test --watch=false --browsers=ChromeHeadless --include="src/app/services/workout-runs/workout-take.spec.ts"
```

Expected: compile error - no `workout-take`.

**Step 3: Implement**

```typescript
// src/app/services/workout-runs/workout-take.ts
import { DETECTION_SAMPLE_RATE } from '../note-detector';
import { ExpectedNote } from '../workout-listen/listen-bars';
import { NoteMark } from '../workout-listen/verdict';
import { RunInputs, WorkoutRun } from './workout-run';
import { HeardRun } from './workout-runs.service';

/**
 * A run saved as takes (W6): what the player played into the mic, what listening made of it, and what they say they
 * played - the truth listening is tuned against. Pure.
 *
 * **Save takes** downloads one as a JSON file, the audio in it, to keep outside the repository. The fixture script
 * (`client/tools/workout-takes-fixture.cjs`) takes a folder of them to `real-takes.fixture.ts`, without the audio:
 * what Basic Pitch reported is enough to judge a take again, so the specs run with no audio, model or GPU - the way
 * `harmonic-eval/real-detections.fixture.ts` keeps a real recording.
 */

export const TAKE_FORMAT = 'mode-workout-take';
export const TAKE_VERSION = 1;

/** A note Basic Pitch reported: `[onsetSec, midi, durationSec, confidence]`, the onset from the audio's start. */
export type TakeNote = [number, number, number, number];

/** One response of a take. */
export interface TakeBar {
  /** The view bar. */
  bar: number;
  /** The loop chord whose call it answers, 0-3, and which answer, 1-3. */
  chordIndex: number;
  attempt: number;
  /** As the listener had it (`ListenBar`): the bar's length, its stretch of time, and the call's notes. */
  barSec: number;
  fromSec: number;
  toSec: number;
  expected: ExpectedNote[];
  /** What Basic Pitch reported for the audio. */
  detected: TakeNote[];
  /** How far the audio begins before the bar: a beat. */
  leadSec: number;
  /** The calibrated latency taken off as it was cut. */
  latencySec: number;
  /** Where Basic Pitch ran: `webgl`, `cpu`. */
  backend: string | null;
  /** The marks listening gave as it was played. */
  heard: NoteMark[];
  /** The marks as the player says they played: the truth. */
  truth: NoteMark[];
  /** The audio Basic Pitch was given: 16-bit PCM, mono, at the take's `sampleRate`, in base64. Not in the fixture. */
  audio?: string;
}

export interface WorkoutTake {
  format: typeof TAKE_FORMAT;
  version: typeof TAKE_VERSION;
  /** When it was saved, ISO 8601. */
  savedAt: string;
  run: { id: string; startedAt: number; exercise: number; inputs: RunInputs };
  /** The mic it was played into, as the browser names it; null when it gave no name. */
  device: string | null;
  sampleRate: number;
  /** Each response judged, in order. */
  bars: TakeBar[];
}

/**
 * `run` as takes: each response listening judged and still holds the audio of. The truth is the run's marks as they
 * stand - Save takes says so: the player corrects first, then saves.
 */
export function workoutTakeOf(run: WorkoutRun, heard: HeardRun, device: string | null, savedAt: Date): WorkoutTake {
  const bars = run.attempts.flatMap(attempt => {
    const verdict = attempt.verdict;
    const listened = heard.heard[attempt.bar];
    const bar = heard.bars.find(each => each.bar === attempt.bar);
    if (!verdict || !listened || !bar) return [];
    const truth = verdict.notes.map(note => note.mark);
    const take: TakeBar = {
      bar: attempt.bar,
      chordIndex: attempt.chordIndex,
      attempt: attempt.attempt,
      barSec: bar.barSec,
      fromSec: bar.fromSec,
      toSec: bar.toSec,
      expected: bar.expected,
      detected: listened.detected.map(note => [
        roundTo(note.onsetSec, 4),
        note.pitch,
        roundTo(note.offsetSec - note.onsetSec, 4),
        roundTo(note.confidence, 3)
      ]),
      leadSec: listened.leadSec,
      latencySec: listened.latencySec,
      backend: listened.backend,
      heard: attempt.heardMarks ?? truth,
      truth,
      audio: pcm16Base64Of(listened.audio)
    };
    return [take];
  });
  return {
    format: TAKE_FORMAT,
    version: TAKE_VERSION,
    savedAt: savedAt.toISOString(),
    run: { id: run.id, startedAt: run.startedAt, exercise: run.exercise, inputs: run.inputs },
    device,
    sampleRate: DETECTION_SAMPLE_RATE,
    bars
  };
}

/** `take-lydian-ex1-100bpm-2026-12-02-0914.json`: the mode, exercise, tempo and when it was played, in local time. */
export function takeFileNameOf(take: WorkoutTake): string {
  const at = new Date(take.run.startedAt);
  const two = (value: number): string => `${value}`.padStart(2, '0');
  const when = `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}-${two(at.getHours())}${two(at.getMinutes())}`;
  return `take-${take.run.inputs.modeId}-ex${take.run.exercise}-${take.run.inputs.tempo}bpm-${when}.json`;
}

/** Audio as 16-bit PCM in base64: half the size of floats, and as much as a mic gives. */
export function pcm16Base64Of(audio: Float32Array): string {
  const bytes = new Uint8Array(audio.length * 2);
  const view = new DataView(bytes.buffer);
  audio.forEach((sample, index) => {
    const clamped = Math.max(-1, Math.min(1, sample));
    view.setInt16(index * 2, Math.round(clamped * 0x7fff), true);
  });
  // In chunks: `String.fromCharCode` takes its arguments on the stack.
  let binary = '';
  for (let at = 0; at < bytes.length; at += 0x8000) binary += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  return btoa(binary);
}

/** `pcm16Base64Of` read back. */
export function audioOfPcm16Base64(text: string): Float32Array {
  const binary = atob(text);
  const view = new DataView(new ArrayBuffer(binary.length));
  for (let index = 0; index < binary.length; index++) view.setUint8(index, binary.charCodeAt(index));
  return Float32Array.from({ length: binary.length / 2 }, (_, index) => view.getInt16(index * 2, true) / 0x7fff);
}

const MARKS: readonly string[] = ['right', 'early', 'late', 'wrong', 'missed'];

/**
 * A value as a take, or null when it is not one. Takes come from files on disk and a fixture written by a script: what
 * is read is checked before anything is judged against it.
 */
export function workoutTakeRecordOf(value: unknown): WorkoutTake | null {
  if (typeof value !== 'object' || value === null) return null;
  const take = value as Partial<WorkoutTake>;
  const marks = (list: unknown, length: number): boolean =>
    Array.isArray(list) && list.length === length && list.every(mark => MARKS.includes(mark as string));
  const fine =
    take.format === TAKE_FORMAT &&
    take.version === TAKE_VERSION &&
    typeof take.savedAt === 'string' &&
    typeof take.run === 'object' &&
    take.run !== null &&
    typeof take.run.inputs?.modeId === 'string' &&
    typeof take.sampleRate === 'number' &&
    Array.isArray(take.bars) &&
    take.bars.every(
      bar =>
        typeof bar === 'object' &&
        bar !== null &&
        Array.isArray(bar.expected) &&
        Array.isArray(bar.detected) &&
        bar.detected.every(note => Array.isArray(note) && note.length === 4 && note.every(part => typeof part === 'number')) &&
        typeof bar.leadSec === 'number' &&
        marks(bar.heard, bar.expected.length) &&
        marks(bar.truth, bar.expected.length)
    );
  return fine ? (take as WorkoutTake) : null;
}

function roundTo(value: number, places: number): number {
  const scale = 10 ** places;
  return Math.round(value * scale) / scale;
}
```

**Step 4: Run it to see it pass** - the same command; **5 specs pass**.

**Step 5: Commit**

```powershell
cd client; git add src/app/services/workout-runs/workout-take.ts src/app/services/workout-runs/workout-take.spec.ts
```

Commit message (never stage `client/yarn.lock`):

```
feat: Save a Mode Workout run as takes - its audio, what was heard, and the truth

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

---

### Task 5: Correct, and save takes, from the review

`reviewNotesOf(run, bar)`: the notes of a response under review, each with its mark, what listening heard,
whether it was corrected, and a title ("Note 4: late - heard missed"); `NOTE_MARKS` is the palette. The review gains
a row of note buttons in the stage's mark colours (a corrected one underlined, the chosen one bordered) and the
palette - Right, Early, Late, Wrong note, Missed, and **As heard**, only for a corrected note - or "No verdict to correct
in this response." History says how many notes of a run were corrected. **Save takes** downloads the take (`downloadFile`); it is disabled, with its reason as its title,
when the run's audio is not held. The page records each run with what was heard.

**Files:**
- Create: `client/src/app/services/download-file.ts`
- Modify: `client/src/app/services/workout-runs/run-history.ts`
- Modify: `client/src/app/components/workout/workout-history/workout-history.component.html`
- Modify: `client/src/app/components/workout/workout-history/workout-history.component.scss`
- Modify: `client/src/app/components/workout/workout.component.ts`
- Modify: `client/src/app/components/workout/workout.component.html`
- Modify: `client/src/app/components/workout/workout.component.scss`
- Test: `client/src/app/services/workout-runs/run-history.spec.ts`
- Test: `client/src/app/components/workout/workout-history/workout-history.component.spec.ts`
- Test: `client/src/app/components/workout/workout.component.spec.ts`

**Step 1: Write the failing test**

```diff
diff --git a/client/src/app/services/workout-runs/run-history.spec.ts b/client/src/app/services/workout-runs/run-history.spec.ts
index 20db865..2ac2bde 100644
--- a/client/src/app/services/workout-runs/run-history.spec.ts
+++ b/client/src/app/services/workout-runs/run-history.spec.ts
@@ -1,5 +1,5 @@
 import { MODE_WORKOUT_GENERATOR_VERSION } from '../../models/mode-workout.model';
-import { accuracyTrendOf, historyRowsOf, runReviewOf, runTimeOf, trendYOf } from './run-history';
+import { accuracyTrendOf, historyRowsOf, reviewNotesOf, runReviewOf, runTimeOf, trendYOf } from './run-history';
 import { correctedRunOf } from './workout-run';
 import { runInputsOf, scoredRunOf, verdictWith } from './workout-runs.spec-helper';
 
@@ -87,4 +87,16 @@ describe('the run history', () => {
     expect(historyRowsOf([scoredRunOf(4)], [])[0].corrections).toBe(0);
   });
 
+  it('lists the notes of a response under review, each with its mark and what was heard, for correcting (W6)', () => {
+    const run = correctedRunOf(scoredRunOf(3), 2, 3, 'late');
+    expect(reviewNotesOf(run, 2)).toEqual([
+      { index: 0, mark: 'right', heard: 'right', corrected: false, title: 'Note 1: right' },
+      { index: 1, mark: 'right', heard: 'right', corrected: false, title: 'Note 2: right' },
+      { index: 2, mark: 'right', heard: 'right', corrected: false, title: 'Note 3: right' },
+      { index: 3, mark: 'late', heard: 'missed', corrected: true, title: 'Note 4: late - heard missed' }
+    ]);
+    const unheard = { ...run, attempts: run.attempts.map(attempt => ({ ...attempt, verdict: null })) };
+    expect(reviewNotesOf(unheard, 2)).toEqual([]);
+    expect(reviewNotesOf(run, 99)).toEqual([]);
+  });
 });
```

```diff
diff --git a/client/src/app/components/workout/workout-history/workout-history.component.spec.ts b/client/src/app/components/workout/workout-history/workout-history.component.spec.ts
index 2c81f65..cc61db8 100644
--- a/client/src/app/components/workout/workout-history/workout-history.component.spec.ts
+++ b/client/src/app/components/workout/workout-history/workout-history.component.spec.ts
@@ -1,6 +1,6 @@
 import { ComponentFixture, TestBed } from '@angular/core/testing';
 import { MODE_WORKOUT_GENERATOR_VERSION } from '../../../models/mode-workout.model';
-import { WorkoutRun } from '../../../services/workout-runs/workout-run';
+import { WorkoutRun, correctedRunOf } from '../../../services/workout-runs/workout-run';
 import { runInputsOf, scoredRunOf } from '../../../services/workout-runs/workout-runs.spec-helper';
 import { WorkoutHistoryComponent } from './workout-history.component';
 
@@ -33,6 +33,14 @@ describe('WorkoutHistoryComponent', () => {
     expect(component.trend).not.toBe('');
   });
 
+  it('says how many notes of a run the player corrected (W6)', () => {
+    const corrected = correctedRunOf(correctedRunOf(scoredRunOf(3, { startedAt: 2 }), 2, 3, 'right'), 3, 3, 'right');
+    show([corrected, scoredRunOf(4, { startedAt: 1 })]);
+    const cells: string[] = Array.from(fixture.nativeElement.querySelectorAll('tbody tr'), (row: Element) => row.textContent ?? '');
+    expect(cells[0]).toContain('2 corrected');
+    expect(cells[1]).not.toContain('corrected');
+  });
+
   it('asks the page to open only a run whose marks can go back on its tab', () => {
     const opened: WorkoutRun[] = [];
     component.opened.subscribe(run => opened.push(run));
```

```diff
diff --git a/client/src/app/components/workout/workout.component.spec.ts b/client/src/app/components/workout/workout.component.spec.ts
index c12c369..e709e2d 100644
--- a/client/src/app/components/workout/workout.component.spec.ts
+++ b/client/src/app/components/workout/workout.component.spec.ts
@@ -5,7 +5,8 @@ import { Router, provideRouter } from '@angular/router';
 import { ComposerService } from '../../services/composer.service';
 import { WorkoutListenerService } from '../../services/workout-listen/workout-listener.service';
 import { WORKOUT_RUNS_DB, WorkoutRunsService } from '../../services/workout-runs/workout-runs.service';
-import { runInputsOf, scoredRunOf } from '../../services/workout-runs/workout-runs.spec-helper';
+import { exerciseBarsAt, runInputsOf, scoredRunOf } from '../../services/workout-runs/workout-runs.spec-helper';
+import { WorkoutTake } from '../../services/workout-runs/workout-take';
 import { PlaybackClock } from '../../services/workout-stage';
 import { WorkoutView } from '../../services/workout-views';
 import { WorkoutService } from '../../services/workout.service';
@@ -187,6 +188,8 @@ describe('WorkoutComponent', () => {
         jasmine.objectContaining({ exercise: 1, listened: false, ended: 'stopped', responsesBegun: 1, accuracy: null })
       );
       expect(record.calls.mostRecent().args[0].inputs).toEqual(jasmine.objectContaining({ modeId: 'lydian', tonic: 9, tempo: 60 }));
+      // With what was heard - nothing, here - held for Save takes (W6).
+      expect(record.calls.mostRecent().args[1]).toEqual({ bars: jasmine.any(Array) as never, heard: {} });
     });
 
     it('plays the calibration through the score in place of the exercise, and hands back when it ends', () => {
@@ -280,4 +283,72 @@ describe('WorkoutComponent', () => {
       expect(clear).toHaveBeenCalledWith(null);
     });
   });
+
+  describe('correcting what was heard, and saving takes (W6)', () => {
+    let runs: WorkoutRunsService;
+
+    beforeEach(async () => {
+      runs = TestBed.inject(WorkoutRunsService);
+      await firstValueFrom(runs.progress$.pipe(filter(progress => progress.modeId === 'lydian' && !progress.loading)));
+    });
+
+    const kept = () => runs.snapshot.runs[0];
+    const page = () => fixture.componentInstance;
+
+    it('corrects a note of a run under review: the run is scored by it, and the ladder follows', async () => {
+      await runs.record(scoredRunOf(4, { inputs: runInputsOf({ tempo: 100 }) }));
+      expect(runs.snapshot.ladders[1].passed).toBe(100);
+      page().openRun(kept());
+      fixture.detectChanges();
+      expect(page().review?.notes.length).toBe(4);
+
+      await page().correctNote('wrong');
+      page().chooseNote(1);
+      await page().correctNote('missed');
+      fixture.detectChanges();
+      expect(kept().attempts[0].verdict?.accuracy).toBe(0.5);
+      expect(runs.snapshot.ladders[1].passed).toBeNull();
+      const notes: HTMLElement[] = Array.from(fixture.nativeElement.querySelectorAll('.correct .note'));
+      expect(notes.map(note => note.classList.contains('corrected'))).toEqual([true, true, false, false]);
+      expect(fixture.nativeElement.querySelector('.correct .marks .current')?.textContent?.trim()).toBe('Missed');
+
+      await page().correctNote(null);
+      page().chooseNote(0);
+      await page().correctNote(null);
+      expect(kept().attempts[0].heardMarks).toBeUndefined();
+      expect(runs.snapshot.ladders[1].passed).toBe(100);
+    });
+
+    it('saves a run heard this session as takes - its audio, what was heard and the marks as they stand', async () => {
+      const heard = { audio: new Float32Array(8), detected: [], leadSec: 0.6, latencySec: 0.1, backend: 'webgl' };
+      await runs.record(scoredRunOf(4, { inputs: runInputsOf({ tempo: 100 }) }), { bars: exerciseBarsAt(100), heard: { 2: heard } });
+      page().openRun(kept());
+      await page().correctNote('late');
+      fixture.detectChanges();
+
+      const saved: Blob[] = [];
+      spyOn(URL, 'createObjectURL').and.callFake((blob: Blob | MediaSource) => {
+        saved.push(blob as Blob);
+        return 'blob:take';
+      });
+      const click = spyOn(HTMLAnchorElement.prototype, 'click');
+      const button: HTMLButtonElement = fixture.nativeElement.querySelector('.correct .save');
+      expect(button.disabled).toBeFalse();
+      button.click();
+      expect(click).toHaveBeenCalledTimes(1);
+      const take = JSON.parse(await saved[0].text()) as WorkoutTake;
+      expect(take.bars.length).toBe(1);
+      expect(take.bars[0].truth).toEqual(['late', 'right', 'right', 'right']);
+      expect(take.bars[0].heard).toEqual(['right', 'right', 'right', 'right']);
+      expect(take.bars[0].audio).toBeDefined();
+    });
+
+    it('offers no Save takes for a run whose audio is not held', async () => {
+      await runs.record(scoredRunOf(4));
+      page().openRun(kept());
+      fixture.detectChanges();
+      expect(fixture.nativeElement.querySelector('.correct .save').disabled).toBeTrue();
+      expect(page().canSaveTakes).toBeFalse();
+    });
+  });
 });
```

**Step 2: Run it to see it fail**

```powershell
cd client; npx ng test --watch=false --browsers=ChromeHeadless --include="src/app/services/workout-runs/run-history.spec.ts" --include="src/app/components/workout/workout-history/workout-history.component.spec.ts" --include="src/app/components/workout/workout.component.spec.ts"
```

Expected: compile errors - no `reviewNotesOf`, no `correctNote`, `saveTakes` or `canSaveTakes` on the page.

**Step 3: Implement**

```typescript
// src/app/services/download-file.ts
/**
 * Hands the browser a file to save, as a download: the page's own work, made in the page - a take (W6). The link is let
 * go of on the next tick, once the download has begun.
 */
export function downloadFile(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
```

```diff
diff --git a/client/src/app/services/workout-runs/run-history.ts b/client/src/app/services/workout-runs/run-history.ts
index 275950f..c76a525 100644
--- a/client/src/app/services/workout-runs/run-history.ts
+++ b/client/src/app/services/workout-runs/run-history.ts
@@ -1,6 +1,7 @@
+import { NoteMark } from '../workout-listen/verdict';
 import { AttemptVerdict } from '../workout-listen/workout-listener.service';
 import { PASS_ACCURACY, PASS_FLOOR, onLadder, runPassesStep } from './workout-ladder';
-import { WorkoutRun, correctionsIn, rebuildableRun } from './workout-run';
+import { WorkoutRun, correctedNotesOf, correctionsIn, rebuildableRun } from './workout-run';
 
 /**
  * What the History view shows of an exercise's runs (W5, design Part 4), and what opening one puts back on the stage.
@@ -147,3 +148,36 @@ export function runReviewOf(run: WorkoutRun): RunReview {
   const result = run.accuracy === null ? 'not scored' : `${Math.round(run.accuracy * 100)}%`;
   return { run, caption: `${runTimeOf(run.startedAt)} · ${result}`, verdicts, cells };
 }
+
+/** The marks a player can give a note, in the palette's order, with their names. */
+export const NOTE_MARKS: readonly { mark: NoteMark; name: string }[] = [
+  { mark: 'right', name: 'Right' },
+  { mark: 'early', name: 'Early' },
+  { mark: 'late', name: 'Late' },
+  { mark: 'wrong', name: 'Wrong note' },
+  { mark: 'missed', name: 'Missed' }
+];
+
+/** One note of a response under review (W6): its mark, what listening heard, and whether the player corrected it. */
+export interface ReviewNote {
+  index: number;
+  mark: NoteMark;
+  heard: NoteMark;
+  corrected: boolean;
+  /** `Note 3: late`, or `Note 3: right - heard late`. */
+  title: string;
+}
+
+/** The notes of the response at view bar `bar` of `run`; none when it has no verdict. */
+export function reviewNotesOf(run: WorkoutRun, bar: number): ReviewNote[] {
+  const attempt = run.attempts.find(each => each.bar === bar);
+  if (!attempt?.verdict) return [];
+  const corrected = new Set(correctedNotesOf(attempt));
+  const nameOf = (mark: NoteMark): string => (NOTE_MARKS.find(each => each.mark === mark)?.name ?? mark).toLowerCase();
+  return attempt.verdict.notes.map((note, index) => {
+    const heard = attempt.heardMarks?.[index] ?? note.mark;
+    const changed = corrected.has(index);
+    const title = `Note ${index + 1}: ${nameOf(note.mark)}${changed ? ` - heard ${nameOf(heard)}` : ''}`;
+    return { index, mark: note.mark, heard, corrected: changed, title };
+  });
+}
```

```diff
diff --git a/client/src/app/components/workout/workout-history/workout-history.component.html b/client/src/app/components/workout/workout-history/workout-history.component.html
index 9f4a05d..21351f4 100644
--- a/client/src/app/components/workout/workout-history/workout-history.component.html
+++ b/client/src/app/components/workout/workout-history/workout-history.component.html
@@ -48,6 +48,11 @@
               @if (row.passed) {
                 <span class="tick" title="Passed its step">✓</span>
               }
+              @if (row.corrections > 0) {
+                <span class="corrected" title="Scored by your corrections, not as it was heard">
+                  · {{ row.corrections }} corrected
+                </span>
+              }
             </td>
             <td>{{ row.timing }}</td>
             <td>
```

```diff
diff --git a/client/src/app/components/workout/workout-history/workout-history.component.scss b/client/src/app/components/workout/workout-history/workout-history.component.scss
index e14b425..5826e76 100644
--- a/client/src/app/components/workout/workout-history/workout-history.component.scss
+++ b/client/src/app/components/workout/workout-history/workout-history.component.scss
@@ -81,6 +81,11 @@ table {
     font-weight: 700;
   }
 
+  .corrected {
+    color: var(--workout-muted, #adbcc8);
+    font-size: 0.85rem;
+  }
+
   .note {
     color: var(--workout-muted, #adbcc8);
     font-size: 0.85rem;
```

```diff
diff --git a/client/src/app/components/workout/workout.component.ts b/client/src/app/components/workout/workout.component.ts
index e637092..a67268f 100644
--- a/client/src/app/components/workout/workout.component.ts
+++ b/client/src/app/components/workout/workout.component.ts
@@ -19,10 +19,13 @@ import { WORKOUT_TEMPO_RANGE, WorkoutPageState } from '../../services/workout-pa
 import { CalibrationPlan, calibrationPlanOf } from '../../services/workout-listen/calibration-view';
 import { ListenBar, listenBarsOf } from '../../services/workout-listen/listen-bars';
 import { ListenState, WorkoutListenerService } from '../../services/workout-listen/workout-listener.service';
-import { RunReview, runReviewOf } from '../../services/workout-runs/run-history';
+import { downloadFile } from '../../services/download-file';
+import { NoteMark } from '../../services/workout-listen/verdict';
+import { NOTE_MARKS, ReviewNote, RunReview, reviewNotesOf, runReviewOf } from '../../services/workout-runs/run-history';
 import { ExerciseLadder, onLadder } from '../../services/workout-runs/workout-ladder';
 import { RunStart, WorkoutRun, workoutRunOf } from '../../services/workout-runs/workout-run';
 import { WorkoutProgress, WorkoutRunsService } from '../../services/workout-runs/workout-runs.service';
+import { takeFileNameOf, workoutTakeOf } from '../../services/workout-runs/workout-take';
 import { Stage, stageOf, stagePositionOf } from '../../services/workout-stage';
 import { WorkoutView } from '../../services/workout-views';
 import { NeckDot, neckDotsOf } from '../../services/workout-views';
@@ -120,8 +123,12 @@ export class WorkoutComponent implements OnInit, AfterViewInit, OnDestroy {
   /** Listening was asked for and the headphones notice has not been answered. */
   askingHeadphones = false;
   progress: WorkoutProgress = this.runs.snapshot;
-  /** A kept run opened on the stage, and which of its responses is shown; null when none is. */
-  review: (RunReview & { bar: number }) | null = null;
+  /**
+   * A kept run opened on the stage, which of its responses is shown, that response's notes and the one chosen to
+   * correct (W6); null when none is.
+   */
+  review: (RunReview & { bar: number; notes: ReviewNote[]; note: number }) | null = null;
+  readonly noteMarks = NOTE_MARKS;
   /**
    * What each exercise listened to was played with, by the bars handed to the listener: a pass is reported once its
    * verdicts are in, by which time the page may be on another exercise.
@@ -149,7 +156,7 @@ export class WorkoutComponent implements OnInit, AfterViewInit, OnDestroy {
     this.listener.passes$.pipe(takeUntil(this.destroy$)).subscribe(pass => {
       const start = this.runStarts.get(pass.bars);
       const run = start ? workoutRunOf(start, pass, crypto.randomUUID()) : null;
-      if (run) void this.runs.record(run);
+      if (run) void this.runs.record(run, { bars: pass.bars, heard: pass.heard });
     });
     this.runs.progress$.pipe(takeUntil(this.destroy$)).subscribe(progress => {
       this.progress = progress;
@@ -335,13 +342,53 @@ export class WorkoutComponent implements OnInit, AfterViewInit, OnDestroy {
   openRun(run: WorkoutRun): void {
     this.score?.stop();
     if (!this.workout.openRun(run.inputs, run.exercise)) return;
-    this.review = { ...runReviewOf(run), bar: run.attempts[0]?.bar ?? 0 };
-    this.changes.markForCheck();
+    this.showReview(run, run.attempts[0]?.bar ?? 0, 0);
   }
 
   reviewBar(bar: number): void {
     if (!this.review) return;
-    this.review = { ...this.review, bar };
+    this.showReview(this.review.run, bar, 0);
+  }
+
+  /** Chooses a note of the response under review, to correct. */
+  chooseNote(note: number): void {
+    if (!this.review) return;
+    this.review = { ...this.review, note };
+    this.changes.markForCheck();
+  }
+
+  /**
+   * Marks the chosen note as the player says they played it - or puts it back as heard, with null - and keeps it: the
+   * run, and the ladder, are scored by it (W6).
+   */
+  async correctNote(mark: NoteMark | null): Promise<void> {
+    const review = this.review;
+    if (!review) return;
+    const run = await this.runs.correct(review.run.id, review.bar, review.note, mark);
+    if (!run || this.review?.run.id !== run.id) return;
+    this.showReview(run, this.review.bar, this.review.note);
+  }
+
+  /** The run under review was heard this session, and its audio is still held: it can be saved as takes. */
+  get canSaveTakes(): boolean {
+    return this.review !== null && this.runs.heardOf(this.review.run.id) !== null;
+  }
+
+  /**
+   * Downloads the run under review as takes (W6): each response's audio, what listening heard, and its marks as they
+   * stand - the truth. So the player corrects first, and the button says so.
+   */
+  saveTakes(): void {
+    const review = this.review;
+    const heard = review ? this.runs.heardOf(review.run.id) : null;
+    if (!review || !heard) return;
+    const device = this.listen.devices.find(each => each.id === this.listen.deviceId)?.label || null;
+    const take = workoutTakeOf(review.run, heard, device, new Date());
+    downloadFile(new Blob([JSON.stringify(take)], { type: 'application/json' }), takeFileNameOf(take));
+  }
+
+  private showReview(run: WorkoutRun, bar: number, note: number): void {
+    this.review = { ...runReviewOf(run), bar, notes: reviewNotesOf(run, bar), note };
     this.changes.markForCheck();
   }
 
```

```diff
diff --git a/client/src/app/components/workout/workout.component.html b/client/src/app/components/workout/workout.component.html
index 2055419..8b718bd 100644
--- a/client/src/app/components/workout/workout.component.html
+++ b/client/src/app/components/workout/workout.component.html
@@ -242,6 +242,55 @@
             }
           </span>
           <button type="button" (click)="closeReview()">Close</button>
+          <span class="correct" aria-label="Correct what was heard">
+            @if (review.notes.length) {
+              <span class="notes" role="radiogroup" aria-label="Notes of this response">
+                @for (note of review.notes; track note.index) {
+                  <button
+                    type="button"
+                    role="radio"
+                    [class]="'note ' + note.mark"
+                    [class.corrected]="note.corrected"
+                    [class.current]="note.index === review.note"
+                    [attr.aria-checked]="note.index === review.note"
+                    [title]="note.title"
+                    (click)="chooseNote(note.index)"
+                  >
+                    {{ note.index + 1 }}
+                  </button>
+                }
+              </span>
+              <span class="marks" role="radiogroup" [attr.aria-label]="'You played note ' + (review.note + 1)">
+                @for (choice of noteMarks; track choice.mark) {
+                  <button
+                    type="button"
+                    role="radio"
+                    [class.current]="review.notes[review.note]?.mark === choice.mark"
+                    [attr.aria-checked]="review.notes[review.note]?.mark === choice.mark"
+                    (click)="correctNote(choice.mark)"
+                  >
+                    {{ choice.name }}
+                  </button>
+                }
+                <button type="button" [disabled]="!review.notes[review.note]?.corrected" (click)="correctNote(null)">As heard</button>
+              </span>
+            } @else {
+              <span class="hint">No verdict to correct in this response.</span>
+            }
+            <button
+              type="button"
+              class="save"
+              [disabled]="!canSaveTakes"
+              [title]="
+                canSaveTakes
+                  ? 'Downloads this run\'s audio, what was heard, and its marks as you played it: correct any mark first'
+                  : 'Only the last five runs listened to since the page was loaded keep their audio'
+              "
+              (click)="saveTakes()"
+            >
+              Save takes
+            </button>
+          </span>
         </section>
       }
 
```

```diff
diff --git a/client/src/app/components/workout/workout.component.scss b/client/src/app/components/workout/workout.component.scss
index bf2cc51..1c83b50 100644
--- a/client/src/app/components/workout/workout.component.scss
+++ b/client/src/app/components/workout/workout.component.scss
@@ -238,6 +238,64 @@ input[type='number'] {
       border-color: #e74c3c;
     }
   }
+
+  // Correcting what was heard (W6): the notes in the stage's mark colours, the chosen one ringed, the corrected
+  // underlined; the palette flat, colour only on the mark the note has.
+  .correct {
+    display: flex;
+    flex-wrap: wrap;
+    align-items: center;
+    gap: 0.3rem 1rem;
+    flex-basis: 100%;
+  }
+
+  .notes,
+  .marks {
+    display: inline-flex;
+    flex-wrap: wrap;
+    gap: 0.15rem;
+  }
+
+  .note {
+    min-width: 1.8rem;
+    padding: 0.1rem 0.3rem;
+    border: 2px solid transparent;
+
+    &.right {
+      color: #27ae60;
+    }
+
+    &.early,
+    &.late {
+      color: #f5b041;
+    }
+
+    &.wrong {
+      color: #e74c3c;
+    }
+
+    &.missed {
+      color: var(--workout-muted);
+    }
+
+    &.corrected {
+      text-decoration: underline;
+    }
+
+    &.current {
+      background: none;
+      color: inherit;
+      border-color: var(--workout-current);
+    }
+  }
+
+  .hint {
+    color: var(--workout-muted);
+  }
+
+  .save {
+    margin-left: auto;
+  }
 }
 
 .stage {
```

**Step 4: Run it to see it pass** - the same command; **32 specs pass**. Then type-check the app and the specs, `npx tsc -p tsconfig.app.json --noEmit` and `npx tsc -p tsconfig.spec.json --noEmit`: no output.

**Step 5: Commit**

```powershell
cd client; git add src/app/services/download-file.ts src/app/services/workout-runs/run-history.ts src/app/components/workout/workout-history/workout-history.component.html src/app/components/workout/workout-history/workout-history.component.scss src/app/components/workout/workout.component.ts src/app/components/workout/workout.component.html src/app/components/workout/workout.component.scss src/app/services/workout-runs/run-history.spec.ts src/app/components/workout/workout-history/workout-history.component.spec.ts src/app/components/workout/workout.component.spec.ts
```

Commit message (never stage `client/yarn.lock`):

```
feat: Correct what was heard, and save takes, from a Mode Workout run under review

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

---

### Task 6: Judge the verdict against real takes

`onTimeWindowSecOf` is exported from `listen-bars.ts`, so a take is judged with today's windows. The script
freezes a folder of takes; the spec judges them. The fixture below is what the script wrote from the stand-in take
saved while proving (Task 7): its audio is not needed and is not here, so write the file as it stands - Task 8 writes
it again from the user's takes.

**Files:**
- Create: `client/tools/workout-takes-fixture.cjs`
- Create: `client/src/app/services/workout-listen/real-takes.fixture.ts`
- Modify: `client/src/app/services/workout-listen/listen-bars.ts`
- Test: `client/src/app/services/workout-listen/real-takes.spec.ts`

**Step 1: Write the failing test**

```typescript
// src/app/services/workout-listen/real-takes.spec.ts
import { TakeBar, WorkoutTake, workoutTakeRecordOf } from '../workout-runs/workout-take';
import { onTimeWindowSecOf } from './listen-bars';
import { RealTake, REAL_TAKES } from './real-takes.fixture';
import { NoteMark, barVerdictOf, playedNotesOf } from './verdict';

/**
 * Listening against real takes (W6): every note of every take, judged again by today's verdict from what Basic Pitch
 * reported then, against the marks the player says they played. This is what tuning `verdict.ts` and `ON_TIME_SHARE`
 * is held to.
 *
 * A note the verdict cannot get right without getting another wrong goes in `KNOWN_LIMITS`, with why, rather than being
 * over-fitted: the design records it as a limit of listening.
 */

/** A note listening is known to mark otherwise than it was played: its take's file, view bar and index, and why. */
interface KnownLimit {
  file: string;
  bar: number;
  note: number;
  reason: string;
}

const KNOWN_LIMITS: readonly KnownLimit[] = [];

/** A note marked otherwise than the player says they played it. */
interface Disagreement {
  bar: number;
  note: number;
  truth: NoteMark;
  marked: NoteMark;
}

/** The marks today's verdict gives a response of a take: from what Basic Pitch reported, with today's windows. */
function marksToday(bar: TakeBar): NoteMark[] {
  const expected = bar.expected.map((note, index) => ({
    ...note,
    windowSec: onTimeWindowSecOf(note.onsetSec, bar.expected[index + 1]?.onsetSec ?? bar.barSec)
  }));
  const played = playedNotesOf(
    bar.detected.map(([onsetSec, pitch]) => ({ pitch, onsetSec })),
    bar.leadSec
  );
  return barVerdictOf({ ...bar, expected }, played).notes.map(note => note.mark);
}

/** Every note of `take` marked otherwise than its truth, but for the known limits of `file`. */
function disagreementsOf(file: string, take: WorkoutTake, limits: readonly KnownLimit[]): Disagreement[] {
  return take.bars.flatMap(bar => {
    const marked = marksToday(bar);
    return bar.truth.flatMap((truth, note) => {
      const known = limits.some(limit => limit.file === file && limit.bar === bar.bar && limit.note === note);
      return truth === marked[note] || known ? [] : [{ bar: bar.bar, note, truth, marked: marked[note] }];
    });
  });
}

describe('listening on real takes (W6)', () => {
  it('has takes, each read whole', () => {
    expect(REAL_TAKES.length).toBeGreaterThan(0);
    for (const { file, take } of REAL_TAKES) {
      expect(workoutTakeRecordOf(take)).withContext(file).not.toBeNull();
      expect(take.bars.every(bar => bar.audio === undefined)).withContext(`${file} keeps no audio`).toBeTrue();
    }
  });

  it('names only known limits that are still notes of a take', () => {
    for (const limit of KNOWN_LIMITS) {
      const take = REAL_TAKES.find(each => each.file === limit.file)?.take;
      const bar = take?.bars.find(each => each.bar === limit.bar);
      expect(bar && limit.note < bar.truth.length).withContext(`${limit.file} bar ${limit.bar} note ${limit.note}`).toBeTrue();
    }
  });

  it('catches a note marked otherwise than it was played', () => {
    const { file, take } = REAL_TAKES[0];
    const [first, ...rest] = take.bars;
    const flipped: NoteMark = first.truth[0] === 'wrong' ? 'right' : 'wrong';
    const altered: WorkoutTake = { ...take, bars: [{ ...first, truth: [flipped, ...first.truth.slice(1)] }, ...rest] };
    expect(disagreementsOf(file, altered, KNOWN_LIMITS)).toContain({ bar: first.bar, note: 0, truth: flipped, marked: jasmine.any(String) } as never);
    const limit: KnownLimit = { file, bar: first.bar, note: 0, reason: 'this spec' };
    expect(disagreementsOf(file, altered, [limit]).some(each => each.bar === first.bar && each.note === 0)).toBeFalse();
  });

  for (const { file, take } of REAL_TAKES as readonly RealTake[]) {
    it(`${file}: marks every note as it was played`, () => {
      expect(disagreementsOf(file, take, KNOWN_LIMITS)).toEqual([]);
    });
  }
});
```

**Step 2: Run it to see it fail**

```powershell
cd client; npx ng test --watch=false --browsers=ChromeHeadless --include="src/app/services/workout-listen/real-takes.spec.ts"
```

Expected: compile errors - no `real-takes.fixture`, `onTimeWindowSecOf` not exported.

**Step 3: Implement**

```javascript
// tools/workout-takes-fixture.cjs
/**
 * Turns a folder of saved takes into `real-takes.fixture.ts` (Mode Workout W6).
 *
 * **Save takes**, on a run under review, downloads a `take-*.json`: each response's audio, what Basic Pitch reported,
 * the marks listening gave and the marks as the player says they played - the truth. The audio is the player's and
 * stays out of the repository. What Basic Pitch reported is enough to judge a take again, so this keeps everything but
 * the audio, and `real-takes.spec.ts` judges every take against its truth with no audio, model or GPU.
 *
 *     cd client
 *     node tools/workout-takes-fixture.cjs <folder of take-*.json> [--note "what was played, on what, through what"]
 *
 * Every take in the folder goes in, in file-name order, and the fixture is written whole: it is derived data, made
 * again from the folder, never edited by hand.
 */

const fs = require('fs');
const path = require('path');

const FIXTURE = path.join(__dirname, '..', 'src', 'app', 'services', 'workout-listen', 'real-takes.fixture.ts');
const FORMAT = 'mode-workout-take';
const VERSION = 1;

function main() {
  const args = process.argv.slice(2);
  const noteAt = args.indexOf('--note');
  const note = noteAt >= 0 ? args[noteAt + 1] : null;
  const folder = args.find((arg, index) => index !== noteAt && index !== noteAt + 1);
  if (!folder) {
    console.error('Usage: node tools/workout-takes-fixture.cjs <folder of take-*.json> [--note "..."]');
    process.exit(1);
  }
  const files = fs
    .readdirSync(folder)
    .filter(file => /^take-.*\.json$/.test(file))
    .sort();
  if (files.length === 0) {
    console.error(`No take-*.json in ${folder}.`);
    process.exit(1);
  }

  const takes = files.map(file => {
    const take = JSON.parse(fs.readFileSync(path.join(folder, file), 'utf8'));
    if (take.format !== FORMAT || take.version !== VERSION) throw new Error(`${file} is not a version ${VERSION} take.`);
    return { file, take: { ...take, bars: take.bars.map(({ audio, ...bar }) => bar) } };
  });

  const lines = takes.map(({ file, take }) => {
    const { inputs, exercise } = take.run;
    const notes = take.bars.reduce((sum, bar) => sum + bar.truth.length, 0);
    const corrected = take.bars.reduce((sum, bar) => sum + bar.truth.filter((mark, index) => mark !== bar.heard[index]).length, 0);
    return `- ${file}: ${inputs.modeId} on ${inputs.instrument}, exercise ${exercise} at ${inputs.tempo} BPM, ${take.bars.length} responses, ${notes} notes, ${corrected} corrected; ${take.device ?? 'an unnamed mic'}.`;
  });

  const header = [
    '/**',
    ' * Real takes of the Mode Workout, frozen (W6): what Basic Pitch reported for each response, the marks listening gave,',
    " * and the marks as the player says they played - the truth. Written by `tools/workout-takes-fixture.cjs` from a folder",
    " * of saved takes; the audio is the player's and is not in the repository. Do not edit: write it again from the folder.",
    ' *',
    ...(note ? [...wrapped(note, ' * '), ' *'] : []),
    ...lines.flatMap(line => wrapped(line, ' * ', '   ')),
    ' */'
  ];
  const body = `export const REAL_TAKES: RealTake[] = ${formatted(takes, 0)};\n`;
  const source = [
    ...header,
    "import { WorkoutTake } from '../workout-runs/workout-take';",
    '',
    '/** A take, and the file it was saved as. */',
    'export interface RealTake {',
    '  file: string;',
    '  take: WorkoutTake;',
    '}',
    '',
    body
  ].join('\n');
  fs.writeFileSync(FIXTURE, source);
  console.log(`Wrote ${takes.length} ${takes.length === 1 ? 'take' : 'takes'} to ${path.relative(process.cwd(), FIXTURE)}.`);
}

/** `text` as comment lines of at most 120 characters, each begun with `lead`, and after the first with `hang` too. */
function wrapped(text, lead, hang = '') {
  const lines = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const prefix = lines.length === 0 ? lead : lead + hang;
    if (line && prefix.length + line.length + 1 + word.length > 120) {
      lines.push(prefix + line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  if (line) lines.push((lines.length === 0 ? lead : lead + hang) + line);
  return lines;
}

/** JSON, but an array of numbers or strings on one line: a note Basic Pitch reported reads as a row. */
function formatted(value, depth) {
  const pad = '  '.repeat(depth + 1);
  const close = '  '.repeat(depth);
  if (Array.isArray(value)) {
    if (value.length === 0) return '[]';
    if (value.every(item => item === null || typeof item !== 'object')) return `[${value.map(item => JSON.stringify(item)).join(', ')}]`;
    return `[\n${value.map(item => pad + formatted(item, depth + 1)).join(',\n')}\n${close}]`;
  }
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value).filter(([, item]) => item !== undefined);
    if (entries.length === 0) return '{}';
    return `{\n${entries.map(([key, item]) => `${pad}${/^[A-Za-z_]\w*$/.test(key) ? key : JSON.stringify(key)}: ${formatted(item, depth + 1)}`).join(',\n')}\n${close}}`;
  }
  return JSON.stringify(value);
}

main();
```

```typescript
// src/app/services/workout-listen/real-takes.fixture.ts
/**
 * Real takes of the Mode Workout, frozen (W6): what Basic Pitch reported for each response, the marks listening gave,
 * and the marks as the player says they played - the truth. Written by `tools/workout-takes-fixture.cjs` from a folder
 * of saved takes; the audio is the player's and is not in the repository. Do not edit: write it again from the folder.
 *
 * A stand-in, not a real take: W4's synthesized mic in the browser pane, exercise 1 played with three planted mistakes
 * (a wrong note, a skipped one, one 300 ms late), saved while proving W6. Real takes replace it (W6 plan, the takes
 * task).
 *
 * - take-lydian-ex1-100bpm-2026-12-02-1521.json: lydian on guitar, exercise 1 at 100 BPM, 12 responses, 48 notes, 0
 *    corrected; an unnamed mic.
 */
import { WorkoutTake } from '../workout-runs/workout-take';

/** A take, and the file it was saved as. */
export interface RealTake {
  file: string;
  take: WorkoutTake;
}

export const REAL_TAKES: RealTake[] = [
  {
    file: "take-lydian-ex1-100bpm-2026-12-02-1521.json",
    take: {
      format: "mode-workout-take",
      version: 1,
      savedAt: "2026-12-02T20:22:45.469Z",
      run: {
        id: "ba76c2ac-bbf1-4ada-8909-2e50db520d89",
        startedAt: 1796242892279,
        exercise: 1,
        inputs: {
          modeId: "lydian",
          tonic: 9,
          instrument: "guitar",
          tuningId: "standardGuitar-6",
          tuningLabel: "Standard, 6 strings",
          tempo: 100,
          loop: [
            {
              degree: 0,
              alter: 0,
              quality: null,
              extent: 3
            },
            {
              degree: 1,
              alter: 0,
              quality: null,
              extent: 3
            },
            {
              degree: 0,
              alter: 0,
              quality: null,
              extent: 3
            },
            {
              degree: 6,
              alter: 0,
              quality: null,
              extent: 3
            }
          ],
          loopEdited: false,
          generatorVersion: 2
        }
      },
      device: null,
      sampleRate: 22050,
      bars: [
        {
          bar: 2,
          chordIndex: 0,
          attempt: 1,
          barSec: 2.4,
          fromSec: -0.3,
          toSec: 2.0999999999999996,
          expected: [
            {
              midi: 63,
              onsetSec: 0,
              windowSec: 0.21
            },
            {
              midi: 61,
              onsetSec: 0.6,
              windowSec: 0.21
            },
            {
              midi: 63,
              onsetSec: 1.2,
              windowSec: 0.20999999999999994
            },
            {
              midi: 64,
              onsetSec: 1.7999999999999998,
              windowSec: 0.21000000000000002
            }
          ],
          detected: [
            [0.6153, 63, 0.3135, 0.723],
            [1.2074, 62, 0.3251, 0.72],
            [1.8228, 63, 0.3031, 0.726],
            [2.4045, 64, 0.3251, 0.717],
            [3.0083, 63, 0.3483, 0.711]
          ],
          leadSec: 0.6,
          latencySec: 0.08671904761904514,
          backend: "webgl",
          heard: ["right", "wrong", "right", "right"],
          truth: ["right", "wrong", "right", "right"]
        },
        {
          bar: 3,
          chordIndex: 0,
          attempt: 2,
          barSec: 2.4,
          fromSec: -0.30000000000000004,
          toSec: 2.0999999999999996,
          expected: [
            {
              midi: 63,
              onsetSec: 0,
              windowSec: 0.21
            },
            {
              midi: 61,
              onsetSec: 0.6,
              windowSec: 0.21
            },
            {
              midi: 63,
              onsetSec: 1.2,
              windowSec: 0.20999999999999994
            },
            {
              midi: 64,
              onsetSec: 1.7999999999999998,
              windowSec: 0.21000000000000002
            }
          ],
          detected: [
            [0.0116, 64, 0.3251, 0.711],
            [0.6153, 63, 0.3135, 0.722],
            [1.2074, 61, 0.3251, 0.712],
            [2.4045, 64, 0.3251, 0.717],
            [3.0083, 63, 0.3483, 0.711]
          ],
          leadSec: 0.6,
          latencySec: 0.08671904761904514,
          backend: "webgl",
          heard: ["right", "right", "missed", "right"],
          truth: ["right", "right", "missed", "right"]
        },
        {
          bar: 4,
          chordIndex: 0,
          attempt: 3,
          barSec: 2.4,
          fromSec: -0.30000000000000004,
          toSec: 2.6999999999999997,
          expected: [
            {
              midi: 63,
              onsetSec: 0,
              windowSec: 0.21
            },
            {
              midi: 61,
              onsetSec: 0.6,
              windowSec: 0.21
            },
            {
              midi: 63,
              onsetSec: 1.2,
              windowSec: 0.20999999999999994
            },
            {
              midi: 64,
              onsetSec: 1.7999999999999998,
              windowSec: 0.21000000000000002
            }
          ],
          detected: [
            [0.0116, 64, 0.3251, 0.711],
            [0.6153, 63, 0.3135, 0.722],
            [1.2074, 61, 0.3251, 0.712],
            [2.1027, 63, 0.3019, 0.729],
            [2.4045, 64, 0.3135, 0.734]
          ],
          leadSec: 0.6,
          latencySec: 0.08671904761904514,
          backend: "webgl",
          heard: ["right", "right", "late", "right"],
          truth: ["right", "right", "late", "right"]
        },
        {
          bar: 6,
          chordIndex: 1,
          attempt: 1,
          barSec: 2.4,
          fromSec: -0.3,
          toSec: 2.0999999999999996,
          expected: [
            {
              midi: 63,
              onsetSec: 0,
              windowSec: 0.21
            },
            {
              midi: 61,
              onsetSec: 0.6,
              windowSec: 0.21
            },
            {
              midi: 63,
              onsetSec: 1.2,
              windowSec: 0.20999999999999994
            },
            {
              midi: 66,
              onsetSec: 1.7999999999999998,
              windowSec: 0.21000000000000002
            }
          ],
          detected: [
            [0.6153, 63, 0.3135, 0.723],
            [1.2074, 61, 0.3251, 0.713],
            [1.8228, 63, 0.3031, 0.725],
            [2.3813, 66, 0.3367, 0.712],
            [3.0083, 63, 0.3483, 0.71]
          ],
          leadSec: 0.6,
          latencySec: 0.08671904761904514,
          backend: "webgl",
          heard: ["right", "right", "right", "right"],
          truth: ["right", "right", "right", "right"]
        },
        {
          bar: 7,
          chordIndex: 1,
          attempt: 2,
          barSec: 2.4,
          fromSec: -0.30000000000000004,
          toSec: 2.0999999999999996,
          expected: [
            {
              midi: 63,
              onsetSec: 0,
              windowSec: 0.21
            },
            {
              midi: 61,
              onsetSec: 0.6,
              windowSec: 0.21
            },
            {
              midi: 63,
              onsetSec: 1.2,
              windowSec: 0.20999999999999994
            },
            {
              midi: 66,
              onsetSec: 1.7999999999999998,
              windowSec: 0.21000000000000002
            }
          ],
          detected: [
            [0.0116, 66, 0.3135, 0.726],
            [0.6153, 63, 0.3135, 0.721],
            [1.2074, 61, 0.3251, 0.712],
            [1.8228, 63, 0.3031, 0.725],
            [2.3813, 66, 0.3367, 0.712],
            [3.0083, 63, 0.3483, 0.71]
          ],
          leadSec: 0.6,
          latencySec: 0.08671904761904514,
          backend: "webgl",
          heard: ["right", "right", "right", "right"],
          truth: ["right", "right", "right", "right"]
        },
        {
          bar: 8,
          chordIndex: 1,
          attempt: 3,
          barSec: 2.4,
          fromSec: -0.30000000000000004,
          toSec: 2.6999999999999997,
          expected: [
            {
              midi: 63,
              onsetSec: 0,
              windowSec: 0.21
            },
            {
              midi: 61,
              onsetSec: 0.6,
              windowSec: 0.21
            },
            {
              midi: 63,
              onsetSec: 1.2,
              windowSec: 0.20999999999999994
            },
            {
              midi: 66,
              onsetSec: 1.7999999999999998,
              windowSec: 0.21000000000000002
            }
          ],
          detected: [
            [0.0116, 66, 0.3135, 0.726],
            [0.6153, 63, 0.3135, 0.721],
            [1.2074, 61, 0.3251, 0.712],
            [1.8228, 63, 0.3031, 0.725],
            [2.3813, 66, 0.3367, 0.712]
          ],
          leadSec: 0.6,
          latencySec: 0.08671904761904514,
          backend: "webgl",
          heard: ["right", "right", "right", "right"],
          truth: ["right", "right", "right", "right"]
        },
        {
          bar: 10,
          chordIndex: 2,
          attempt: 1,
          barSec: 2.4,
          fromSec: -0.3,
          toSec: 2.0999999999999996,
          expected: [
            {
              midi: 63,
              onsetSec: 0,
              windowSec: 0.21
            },
            {
              midi: 61,
              onsetSec: 0.6,
              windowSec: 0.21
            },
            {
              midi: 63,
              onsetSec: 1.2,
              windowSec: 0.20999999999999994
            },
            {
              midi: 64,
              onsetSec: 1.7999999999999998,
              windowSec: 0.21000000000000002
            }
          ],
          detected: [
            [0.6153, 63, 0.3135, 0.723],
            [1.2074, 61, 0.3251, 0.713],
            [1.8228, 63, 0.3031, 0.726],
            [2.4045, 64, 0.3251, 0.717],
            [3.0083, 63, 0.3483, 0.711]
          ],
          leadSec: 0.6,
          latencySec: 0.08671904761904514,
          backend: "webgl",
          heard: ["right", "right", "right", "right"],
          truth: ["right", "right", "right", "right"]
        },
        {
          bar: 11,
          chordIndex: 2,
          attempt: 2,
          barSec: 2.4,
          fromSec: -0.30000000000000004,
          toSec: 2.0999999999999996,
          expected: [
            {
              midi: 63,
              onsetSec: 0,
              windowSec: 0.21
            },
            {
              midi: 61,
              onsetSec: 0.6,
              windowSec: 0.21
            },
            {
              midi: 63,
              onsetSec: 1.2,
              windowSec: 0.20999999999999994
            },
            {
              midi: 64,
              onsetSec: 1.7999999999999998,
              windowSec: 0.21000000000000002
            }
          ],
          detected: [
            [0.0116, 64, 0.3251, 0.711],
            [0.6153, 63, 0.3135, 0.722],
            [1.2074, 61, 0.3251, 0.713],
            [1.8228, 63, 0.3031, 0.726],
            [2.4045, 64, 0.3251, 0.717],
            [3.0083, 63, 0.3483, 0.711]
          ],
          leadSec: 0.6,
          latencySec: 0.08671904761904514,
          backend: "webgl",
          heard: ["right", "right", "right", "right"],
          truth: ["right", "right", "right", "right"]
        },
        {
          bar: 12,
          chordIndex: 2,
          attempt: 3,
          barSec: 2.4,
          fromSec: -0.30000000000000004,
          toSec: 2.6999999999999997,
          expected: [
            {
              midi: 63,
              onsetSec: 0,
              windowSec: 0.21
            },
            {
              midi: 61,
              onsetSec: 0.6,
              windowSec: 0.21
            },
            {
              midi: 63,
              onsetSec: 1.2,
              windowSec: 0.20999999999999994
            },
            {
              midi: 64,
              onsetSec: 1.7999999999999998,
              windowSec: 0.21000000000000002
            }
          ],
          detected: [
            [0.0116, 64, 0.3251, 0.711],
            [0.6153, 63, 0.3135, 0.722],
            [1.2074, 61, 0.3251, 0.713],
            [1.8228, 63, 0.3031, 0.726],
            [2.4045, 64, 0.3251, 0.717]
          ],
          leadSec: 0.6,
          latencySec: 0.08671904761904514,
          backend: "webgl",
          heard: ["right", "right", "right", "right"],
          truth: ["right", "right", "right", "right"]
        },
        {
          bar: 14,
          chordIndex: 3,
          attempt: 1,
          barSec: 2.4,
          fromSec: -0.3,
          toSec: 2.0999999999999996,
          expected: [
            {
              midi: 63,
              onsetSec: 0,
              windowSec: 0.21
            },
            {
              midi: 61,
              onsetSec: 0.6,
              windowSec: 0.21
            },
            {
              midi: 63,
              onsetSec: 1.2,
              windowSec: 0.20999999999999994
            },
            {
              midi: 59,
              onsetSec: 1.7999999999999998,
              windowSec: 0.21000000000000002
            }
          ],
          detected: [
            [0.6153, 63, 0.3135, 0.723],
            [1.2074, 61, 0.3251, 0.713],
            [1.8112, 63, 0.3148, 0.722],
            [2.4045, 59, 0.3251, 0.714],
            [3.0083, 63, 0.3483, 0.711]
          ],
          leadSec: 0.6,
          latencySec: 0.08671904761904514,
          backend: "webgl",
          heard: ["right", "right", "right", "right"],
          truth: ["right", "right", "right", "right"]
        },
        {
          bar: 15,
          chordIndex: 3,
          attempt: 2,
          barSec: 2.4,
          fromSec: -0.30000000000000004,
          toSec: 2.0999999999999996,
          expected: [
            {
              midi: 63,
              onsetSec: 0,
              windowSec: 0.21
            },
            {
              midi: 61,
              onsetSec: 0.6,
              windowSec: 0.21
            },
            {
              midi: 63,
              onsetSec: 1.2,
              windowSec: 0.20999999999999994
            },
            {
              midi: 59,
              onsetSec: 1.7999999999999998,
              windowSec: 0.21000000000000002
            }
          ],
          detected: [
            [0.0116, 59, 0.3251, 0.709],
            [0.6153, 63, 0.3135, 0.723],
            [1.2074, 61, 0.3251, 0.713],
            [1.8112, 63, 0.3148, 0.722],
            [2.4045, 59, 0.3251, 0.714],
            [3.0083, 63, 0.3483, 0.711]
          ],
          leadSec: 0.6,
          latencySec: 0.08671904761904514,
          backend: "webgl",
          heard: ["right", "right", "right", "right"],
          truth: ["right", "right", "right", "right"]
        },
        {
          bar: 16,
          chordIndex: 3,
          attempt: 3,
          barSec: 2.4,
          fromSec: -0.30000000000000004,
          toSec: 2.6999999999999997,
          expected: [
            {
              midi: 63,
              onsetSec: 0,
              windowSec: 0.21
            },
            {
              midi: 61,
              onsetSec: 0.6,
              windowSec: 0.21
            },
            {
              midi: 63,
              onsetSec: 1.2,
              windowSec: 0.20999999999999994
            },
            {
              midi: 59,
              onsetSec: 1.7999999999999998,
              windowSec: 0.21000000000000002
            }
          ],
          detected: [
            [0.0116, 59, 0.3135, 0.722],
            [0.6037, 63, 0.3251, 0.72],
            [1.2074, 61, 0.3251, 0.715],
            [1.8112, 63, 0.3148, 0.719],
            [2.4045, 59, 0.3251, 0.718]
          ],
          leadSec: 0.6,
          latencySec: 0.08671904761904514,
          backend: "webgl",
          heard: ["right", "right", "right", "right"],
          truth: ["right", "right", "right", "right"]
        }
      ]
    }
  }
];
```

```diff
diff --git a/client/src/app/services/workout-listen/listen-bars.ts b/client/src/app/services/workout-listen/listen-bars.ts
index 458efc1..50e6e10 100644
--- a/client/src/app/services/workout-listen/listen-bars.ts
+++ b/client/src/app/services/workout-listen/listen-bars.ts
@@ -34,6 +34,14 @@ export interface ListenBar {
 /** The share of the gap to the next note a played note may be off and still be right. */
 export const ON_TIME_SHARE = 0.35;
 
+/**
+ * How far either side of its onset a note is on time: `ON_TIME_SHARE` of the gap to the next note's, or to the bar's
+ * end. The page's bars and the real-take specs (W6) both take it from here, so tuning it moves both.
+ */
+export function onTimeWindowSecOf(onsetSec: number, nextOnsetSec: number): number {
+  return ON_TIME_SHARE * (nextOnsetSec - onsetSec);
+}
+
 const BEATS_PER_BAR = 4;
 const SECONDS_PER_MINUTE = 60;
 
@@ -50,7 +58,7 @@ export function listenBarsOf(stage: Stage, tempo: number): ListenBar[] {
       attempt: turn.attempt,
       expected: notes.map((note, index) => {
         const nextAt = notes[index + 1]?.at ?? 1;
-        return { midi: note.midi, onsetSec: note.at * barSec, windowSec: ON_TIME_SHARE * (nextAt - note.at) * barSec };
+        return { midi: note.midi, onsetSec: note.at * barSec, windowSec: onTimeWindowSecOf(note.at * barSec, nextAt * barSec) };
       })
     });
   });
```

**Step 4: Run it to see it pass** - the same command; **4 specs pass**.

**Step 5: Commit**

```powershell
cd client; git add tools/workout-takes-fixture.cjs src/app/services/workout-listen/real-takes.fixture.ts src/app/services/workout-listen/listen-bars.ts src/app/services/workout-listen/real-takes.spec.ts
```

Commit message (never stage `client/yarn.lock`):

```
feat: Judge the Mode Workout's verdict against real takes, frozen by a fixture script

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

---

### Task 7: Verify the whole

**Step 1: Full suite and build**

```powershell
cd client; npx ng test --watch=false --browsers=ChromeHeadless
```

Expected: **4,958 specs, 0 failures** (4,932 after W5).

```powershell
cd client; npx ng build
```

Expected: no errors; the `/workout` chunk about 126 kB (117.6 kB after W5); the initial total unchanged at 823.42 kB.

**Step 2: In the browser** (`npm start`, then `/workout`), with W4's stand-in mic: paste W4's script from its plan,
`docs/plans/2026-12-01-mode-workout-w4.md`, Task 15 Step 3, then **Listen** → "Headphones on - listen" → **Calibrate**
with `fake.play([0, 1, 2, 3, 4, 5, 6, 7].map(i => ({ midi: 64, songSec: (8 + i) * 2 / 3 })))`. Each of these was
checked while proving the plan:

1. Exercise 1, ♩ = 100, Once. `const e = fake.written(100); e[1].midi += 1; e.splice(6, 1); e[9].songSec += 0.3;
   fake.play(e);` then Play. When it ends, History: one run, about 94%.
2. In the page's console: the listener's last pass held each response's audio - 79,380 samples - and its detections.
3. Open the run. The review row lists the first response's notes in the mark colours, its second note red. Choose it:
   the palette shows, **As heard** disabled.
4. **Right**: the run about 96%, the first response's cell good, and History "96% · 1 corrected" - the one check here
   not made while proving: the count was added after the browser run. Choose the note again, **As heard**: back to
   94%, and no "corrected".
5. **Save takes**: a `take-lydian-ex1-100bpm-….json` download. The browser pane saves none; check the take the page
   builds instead - twelve responses, each with its audio, detections, marks and truth, about 2.5 MB.
6. Reload the page: the run is still there and can still be corrected; Save takes is disabled, and its title says only
   the last five runs listened to since the page was loaded keep their audio.

Clear the history afterwards: what the checks made is not practice.

**Step 3:** if anything differs, stop: it is a bug in this plan's code, not in the check.

---

### Task 8: Record real takes - with the user

This is the point of W6 and only the user can do it: Claude cannot play a guitar. Ask for it; do not invent takes.

**Step 1: Play.** W4 Task 16's protocol: on guitar and on bass, through the mic the player will use, headphones on,
calibrated: exercises 1 and 10 of A Lydian at 80 and 100 BPM, once as written and once with mistakes the player calls
out as they make them - a wrong note, a skipped note, one early, one late. Eight runs an instrument.

**Step 2: Correct.** Open each run. Wherever listening marked a note otherwise than it was played, set it right. A run
with no mistakes of listening's needs none. If a note's truth is unclear even to the player, set it as best known and
say so in the note of Step 4.

**Step 3: Save takes** of each run into one folder **outside the repository** - the audio is the player's.

**Step 4: Freeze them.**

```powershell
cd client; node tools/workout-takes-fixture.cjs "<the folder>" --note "<what was played, on what guitar and bass, through what mic>"
```

The fixture is written again, the stand-in gone.

**Step 5: Judge them.**

```powershell
cd client; npx ng test --watch=false --browsers=ChromeHeadless --include="src/app/services/workout-listen/real-takes.spec.ts"
```

Every note listening got wrong fails here, by take, bar and note. That list is what Task 9 works from. Commit the
fixture as it is, failures and all - the spec is allowed to fail until Task 9:

```powershell
cd client; git add src/app/services/workout-listen/real-takes.fixture.ts
```

Commit message:

```
test: Freeze the Mode Workout's first real takes

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

---

### Task 9: Tune the verdict against the takes

Work from Task 8's failures. Group them before changing anything: notes heard late that were on time, notes heard
missed under a wrong one, octave errors, a chord's ring heard as a note. Each change is one commit, test first: the
failing take is the test.

What can be tuned, in the order to try:

1. **`ON_TIME_SHARE`** (`listen-bars.ts`): the share of the gap to the next note that counts as on time. Real timing
   is looser than the stand-in's; widen it only as far as the takes need, and never past the point where a called-out
   early or late note is marked on time.
2. **`COST`** (`verdict.ts`): what the alignment pays for a wrong note, a miss and an extra. Change one at a time.
3. **A filter before alignment**, on the frozen detections' confidence and duration (`[onsetSec, midi, durationSec,
   confidence]`): only if takes show short, faint notes - a string's ring, a fret buzz - aligned as played notes. Put it
   in `playedNotesOf` or beside it, so the listener and the spec share it.

Basic Pitch's own thresholds (onset, frame, minimum note length) are applied before the detections are frozen: they
are out of reach of the fixture and out of W6.

After each change, the full suite: no earlier spec may break - W4's real-detections spec, the listener's, the
verdict's. A note that cannot be got right without breaking another goes in `KNOWN_LIMITS` in `real-takes.spec.ts`,
its reason in words, and in the design (Task 11). Stop when every take passes, but for known limits.

Commit messages are `fix: …` naming what was misheard: e.g. `fix: Count a real note within a third of the gap as on
time, as real takes play` - each with the `Co-Authored-By` line.

---

### Task 10: Hand checks - the user's

Nothing here has been performed. A check not done is recorded as not done, never as passed.

| # | Check | How | Result |
|---|---|---|---|
| 1 | Correcting by eye | Open a real run with a mistake listening missed. Can you find the note under its chord, and does the palette say what you mean? | not performed |
| 2 | A correction counts | Correct a run that failed only through listening's mistake: does the ladder move, and does History say it was corrected? | not performed |
| 3 | Tuned, on new playing | After Task 9, play exercises not in the takes - 4 and 7 - at 90 BPM. Are they marked as played, more often than before? | not performed |
| 4 | Bass after tuning | The same on bass: low notes, longer rings. | not performed |
| 5 | Takes stay private | The take files are not in `git status`, and the fixture has no `audio`. | not performed |

---

### Task 11: Record W6 in the design

**Files:**
- Modify: `docs/plans/2026-12-01-mode-workout-design.md`

**Step 1:** Change the status line to say W6 is implemented and on main, with its date, linking this plan.

**Step 2:** Append `## What building W6 corrected`: the suite and the chunk size; what the takes were (how many, of
what, on what); each tuning change and what it fixed; the known limits and why; anything the build turned up beyond
what "What planning W6 changed" already records; and the hand checks from Task 10 - which were performed, with what
result, and which are still owed.

**Step 3: Commit and push to main** (no PR)

```powershell
git add docs/plans/2026-12-01-mode-workout-design.md
```

Commit message:

```
docs: Record Mode Workout W6 - what shipped and what building it corrected

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

Then merge the branch to main and push.
