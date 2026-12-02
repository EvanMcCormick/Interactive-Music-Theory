# Mode Workout W5: history and the tempo ladder — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Every time an exercise is played it is kept as a run - scored when the app was listening - and each exercise
climbs a tempo ladder: steps of 10 BPM from 60, a step passed at 90% or better with no response under 75%. The page
marks the step each exercise has passed, offers its next step as a button, and shows an exercise's history: every run,
a trend, and any listened run opened back on the stage with its marks.

**Architecture:** Pure-first, as W1-W4. The listener already follows every pass of the player; it now **reports each
pass** (`passes$`) once the pass is over and every verdict of it has landed. The page turns a pass into a
**`WorkoutRun`** (`workoutRunOf`: the inputs that rebuild the tab, the exercise, and each response's verdict) and
`WorkoutRunsService` keeps it in IndexedDB (`workout-runs`). The **ladder** is derived from the runs, never stored
(`workout-ladder.ts`); so is the **history** view (`run-history.ts`). A third display, **History**, lists an
exercise's runs; **Open** puts a run's workout back on the page and its verdicts on the stage, which gains a `showBar`
input to show any response while stopped.

**Tech Stack:** Angular 21 standalone OnPush components, TypeScript 5.9 strict, RxJS, IndexedDB, `Intl`,
Jasmine/Karma. No new dependencies.

**Design:** `docs/plans/2026-12-01-mode-workout-design.md`, Part 4 (Progress and the tempo ladder) and Part 5 (W5), and
its section "What planning W5 changed", which this plan writes alongside. W1-W4 are on main since 2026-12-01
(8428ad0).

**Proven first.** Every task below was run in the worktree before this plan was written, from a clean tree on 8428ad0,
in order: each spec failed first, then passed, and was committed; the branch matched the proven code file for file. The
full suite then passed - **4932 specs** - the app and the specs type-checked, the production build was clean, and
the page was driven in the browser with W4's synthesized stand-in mic (Task 10 says how, and what it showed). The code
here is that code. **No real playing has been scored**: that is Task 11, and it is the user's.

---

## Decisions

Three were the user's (2026-12-02), asked while W5 was being planned:

| Question | Decision |
|---|---|
| The design says a passed step "becomes that exercise's default tempo", but the page has one tempo for all ten. What happens to the tempo box? | **Offer a button.** The tempo stays where it was set; beside it, **Ladder ♩ 80** sets the exercise's next step in one click. Nothing changes the tempo unasked, and All ten keeps one tempo. |
| Can a pass at a higher step count straight away? | **Yes.** Any pass at a ladder tempo counts: a pass at 90 with nothing passed before is a pass at 90, and 100 opens. Only a tempo between steps - 95 - is off the ladder. |
| A run stopped part way? | **Keep it, marked stopped.** Kept with the responses that were judged - "Stopped · 5 of 12 responses" - never scored as a whole, never moving the ladder. |

The rest were settled while proving the code:

**Runs**
- **A run is one pass of one exercise**, as the listener already counts passes: from the start until the loop comes
  round, Stop, the end, another exercise or tempo (All ten moving on included), or the page is left. A pause and a
  resume are one pass. A pass that never reached its first response is not a run.
- **The listener reports each pass** (`ListenedPass`: the bars it was given, when it began, how far it played, whether
  listening was on as its first response began, and every verdict) only once none of its verdicts is pending - the
  last response's verdict lands a beat after the score ends. Leaving the page flushes what is still waiting, each
  missing verdict left unavailable with its reason.
- **The page knows which exercise a pass was** by the bars array it handed the listener (a `WeakMap`): by the time a
  pass is reported, the page may be on another exercise.
- **A run keeps its inputs, not its tab:** mode, key, instrument, tuning (its id and label), tempo, the loop played and
  whether it was edited, and `MODE_WORKOUT_GENERATOR_VERSION`. With the version unchanged they rebuild its tab exactly.
- **Scored only when it can be:** listened, played to the end (within a beat of the last response's end, as the
  listener judges a bar), and every one of the twelve responses judged. The score is right notes over all notes - a bar
  of sixteenths weighs more than a bar of quarters. Timing is the mean offset of every note played at the right pitch.
- **A run without listening is practised:** kept, with its time played, no attempts and no score.
- **A response paused part way is unavailable** (W4's rule), so a run paused mid-response is kept but not scored.
- **Records are checked on the way out** (`workoutRunRecordOf`); one that is not a run is left out and logged.

**The ladder**
- **Derived from the runs, never stored.** So a generator change carries every step over - a step is only a tempo - and
  clearing an exercise's history clears its ladder; the confirmation says so.
- **A pass** is a run at a ladder tempo, scored 90% or better, with every response 75% or better.
- **The finale's stand-in moves nothing.** Over an edited loop, exercise 10 is triad pairs standing in for the finale;
  passing it is not passing the finale. Other stand-ins are the same in every key and count for their slot.
- **The top step is 400** - the page's highest tempo - and stays the next step once passed.

**The page**
- **The exercise list** shows each exercise's highest step passed: `✓100`.
- **Ladder ♩ 110** beside the tempo box sets the exercise's next step; it is lit when the tempo is already there.
  "between ladder steps" shows beside a tempo off the ladder.
- **History is a third display**, Stage | Tab | History, for the exercise on screen: its ladder, minutes played
  (practised runs too), an accuracy trend of the latest 20 scored runs drawn from 50% to 100% with the 90% line dashed,
  and every run newest first - when, key, tempo (`*` off the ladder), result (`86%` ✓, `Practised`, `Stopped · 5 of 12
  responses`, `Not scored: 1 response had no verdict`) and timing (`12 ms late`, `On time`).
- **Open** puts the run's workout back on the page - mode, key, instrument, tuning, tempo, loop, exercise - on the
  stage, and its verdicts on it: a row over the stage shows each response as a cell under its chord, graded on the
  ladder's lines, and clicking one shows that bar with its dots, circles and verdict line. Play, Close, or another
  exercise ends the review. A run from an earlier generator shows its numbers only.
- **Clear this exercise's history** or **Clear all ten** - of this mode on this instrument, not every mode - asks
  first, says it cannot be undone, and says the ladder goes with it.
- **Dates are formatted with `Intl`** (`2 Dec, 09:14`), not Angular's `DatePipe`: nothing else in the app formats a
  date, and the pipe put 9 kB into the first bundle every page loads.

## Corrections to the design (Task 12 writes the build's own into it; the planning ones are in it now)

1. **The ladder offers its step; it does not set the tempo** (the user's decision). Part 4 said a passed step
   "becomes that exercise's default tempo".
2. **Any step counts** (the user's decision): Part 4's "the next step opens" read as climbing one step at a time.
3. **Stopped runs are kept, never scored** (the user's decision); Part 4 did not say.
4. **The ladder is derived from the runs,** so Clear history clears it - Part 4 had it carry over generator changes,
   which deriving keeps, but did not say what clearing does.
5. **"Clear all" is all ten exercises of the mode and instrument on screen,** not every mode's history.
6. **The finale's stand-in moves no ladder.**
7. **A run's inputs carry the tuning's id and whether the loop was edited,** beside Part 4's list, so opening it puts
   the page back exactly.

## Measured while proving (the browser pane, W4's synthesized stand-in mic)

- Calibration measured 98 ms (80 ms injected). Calibrating made no run.
- Exercise 1 at 100 BPM played as written: one run, 12 of 12 responses at 100%, finished; `✓100` in the list and
  **Ladder ♩ 110**, the tempo box left at 100.
- **Ladder ♩ 110** set the tempo. Played with the first response's first two notes a semitone off: 96% overall, but that
  response at 50%, so not a pass - the ladder stayed at 100, next 110.
- Reloaded: both runs came back from IndexedDB, with `✓100` and the ladder; the tempo stayed the page's default.
- Listening off, stopped 15 s in at 60 BPM: kept as "Practised · stopped, 2 of 12 responses".
- History, Open on the 96% run: the page went to 110 BPM on the stage; the first response's two wrong notes red, its
  circle poor, its cell red; B Maj's second attempt showed "Attempt 2: 4 of 4 right". Play ended the review.
- Clear: refused, nothing changed; confirmed, the exercise's runs, its `✓` and its ladder went.
- All ten at 200 BPM, stopped in exercise 2: two runs - exercise 1 finished at 20.4 s, exercise 2 stopped at 9.5 s.
  Loop at 200 BPM: one run per pass round, then the stopped one.
- Build: the `/workout` chunk is 117.6 kB (93.8 kB after W4); the first bundle is unchanged at 823.42 kB.

---

### Task 1: Report each pass once its verdicts are in

The listener already follows passes - a jump back closes one, Stop and the end included - to know which verdicts
to keep. It now keeps a record of each: the bars, when it began (again, if it is started afresh before its first
response), how far it played, whether listening was on as its first response began, and each response's verdict as it
lands. When a pass is over and none of its verdicts is pending, `passes$` reports it.

Three gaps close with it, each of which would leave a pass waiting forever: `stop()` (listening turned off) leaves a
response being played unavailable, "Listening was turned off.", and settles slices still on their way; a bar whose
range cannot be fixed - no clock - is unavailable, "The player's clock was lost."; and `listenTo` closes the old bars'
pass before taking new ones, so All ten moving on ends the exercise before. `flushPasses()` is for the page to call as
it is left. Calibration is not a pass: `beginCalibration` ends the one playing, and nothing is recorded while it plays.

**Files:**
- Modify: `client/src/app/services/workout-listen/workout-listener.service.ts`
- Test: `client/src/app/services/workout-listen/workout-listener.service.spec.ts`

**Step 1: Write the failing test**

```diff
diff --git a/client/src/app/services/workout-listen/workout-listener.service.spec.ts b/client/src/app/services/workout-listen/workout-listener.service.spec.ts
index f76d769..6c28655 100644
--- a/client/src/app/services/workout-listen/workout-listener.service.spec.ts
+++ b/client/src/app/services/workout-listen/workout-listener.service.spec.ts
@@ -3,7 +3,7 @@ import { Subject } from 'rxjs';
 import { PlaybackClock } from '../workout-stage';
 import { Calibration } from './calibration';
 import { ListenBar } from './listen-bars';
-import { CALIBRATION_STORAGE_KEY, WorkoutListenerService } from './workout-listener.service';
+import { CALIBRATION_STORAGE_KEY, ListenedPass, WorkoutListenerService } from './workout-listener.service';
 
 /**
  * The listener's own decisions: what it says when the mic is refused, whether it asks for calibration, and when a bar
@@ -127,5 +127,96 @@ describe('WorkoutListenerService', () => {
       expect(listener.snapshot.verdicts).toEqual({});
       expect(listener.snapshot.live).toEqual({});
     });
+
+    describe('reporting each pass (W5)', () => {
+      let bars: ListenBar[];
+      let passes: ListenedPass[];
+
+      beforeEach(() => {
+        bars = [bar];
+        listener.listenTo(bars);
+        passes = [];
+        listener.passes$.subscribe(pass => passes.push(pass));
+      });
+
+      /** Stop: the player puts itself back at the start, then says it has stopped. */
+      const stop = (): void => {
+        clock$.next(at(0));
+        clock$.next(at(0, false));
+      };
+
+      it('reports a pass once it is over, with the bars it was given, how far it played and what was heard', () => {
+        clock$.next(at(0));
+        clock$.next(at(4600));
+        clock$.next(at(5500));
+        expect(passes).toEqual([]);
+        stop();
+        expect(passes.length).toBe(1);
+        expect(passes[0].bars).toBe(bars);
+        expect(passes[0].reachedSec).toBeCloseTo(5.5, 6);
+        expect(passes[0].listened).toBeTrue();
+        expect(passes[0].verdicts).toEqual({ 2: { state: 'unavailable', reason: 'Stopped before the bar ended.' } });
+      });
+
+      it('does not report a pass that never reached its first response', () => {
+        clock$.next(at(0));
+        clock$.next(at(3000));
+        stop();
+        expect(passes).toEqual([]);
+      });
+
+      it('takes a pause and a resume as one pass', () => {
+        clock$.next(at(0));
+        clock$.next(at(4600));
+        clock$.next(at(5000, false));
+        clock$.next(at(5000));
+        clock$.next(at(6000));
+        expect(passes).toEqual([]);
+        stop();
+        expect(passes.length).toBe(1);
+      });
+
+      it('reports a pass played with listening off as not listened, with nothing heard', () => {
+        listener.stop();
+        clock$.next(at(0));
+        clock$.next(at(4600));
+        clock$.next(at(7000));
+        stop();
+        expect(passes.length).toBe(1);
+        expect(passes[0].listened).toBeFalse();
+        expect(passes[0].verdicts).toEqual({});
+      });
+
+      it('ends the pass of the bars before when the bars change', () => {
+        clock$.next(at(0));
+        clock$.next(at(4600));
+        clock$.next(at(5000));
+        listener.listenTo([{ ...bar }]);
+        expect(passes.length).toBe(1);
+        expect(passes[0].bars).toBe(bars);
+      });
+
+      it('waits for a verdict still to come, and leaves it unavailable when the page is left first', () => {
+        clock$.next(at(0));
+        clock$.next(at(4600));
+        // Within a beat of the bar's end: it is judged, once its slice has been recorded.
+        clock$.next(at(7000));
+        stop();
+        expect(passes).toEqual([]);
+        listener.flushPasses();
+        expect(passes.length).toBe(1);
+        expect(passes[0].verdicts[2]).toEqual({ state: 'unavailable', reason: 'The page was left before its verdict came back.' });
+      });
+
+      it('leaves a response being played unavailable when listening is turned off', () => {
+        clock$.next(at(0));
+        clock$.next(at(4600));
+        listener.stop();
+        clock$.next(at(7500));
+        stop();
+        expect(passes.length).toBe(1);
+        expect(passes[0].verdicts[2]).toEqual({ state: 'unavailable', reason: 'Listening was turned off.' });
+      });
+    });
   });
 });
```

**Step 2: Run it to see it fail**

```powershell
cd client; npx ng test --watch=false --browsers=ChromeHeadless --include="src/app/services/workout-listen/workout-listener.service.spec.ts"
```

Expected: compile errors - no `ListenedPass`, no `passes$`, no `flushPasses`.

**Step 3: Implement**

```diff
diff --git a/client/src/app/services/workout-listen/workout-listener.service.ts b/client/src/app/services/workout-listen/workout-listener.service.ts
index 0049902..1b65d94 100644
--- a/client/src/app/services/workout-listen/workout-listener.service.ts
+++ b/client/src/app/services/workout-listen/workout-listener.service.ts
@@ -1,5 +1,5 @@
 import { Injectable, NgZone, OnDestroy, inject } from '@angular/core';
-import { BehaviorSubject, Observable, Subscription } from 'rxjs';
+import { BehaviorSubject, Observable, Subject, Subscription } from 'rxjs';
 import { DetectedNote } from '../../models/transcription.model';
 import { DETECTION_SAMPLE_RATE } from '../note-detector';
 import { WorkerDetector } from '../worker-detector';
@@ -26,6 +26,10 @@ import { BarVerdict, barVerdictOf } from './verdict';
  *
  * Calibration is per device and kept in `localStorage`: without it there is no latency to take off, so nothing is
  * marked until it is done.
+ *
+ * **Every pass is reported** (W5), listening or not: once a pass is over - the loop coming round, Stop, the end, the
+ * exercise changing, the page left - and every verdict of it has landed, `passes$` says how far it played and what was
+ * heard. The page keeps it as a run.
  */
 
 export type ListenStatus = 'off' | 'starting' | 'needsCalibration' | 'calibrating' | 'listening' | 'denied' | 'failed';
@@ -56,6 +60,34 @@ export interface ListenState {
   backend: string | null;
 }
 
+/**
+ * One pass of the bars listened to, once it is over and its verdicts are in (W5): what a run is made of. A pass is the
+ * exercise from its start until the loop comes round, Stop, its end, another exercise or tempo, or the page is left;
+ * a pause and a resume are one pass.
+ */
+export interface ListenedPass {
+  /** The bars `listenTo` was given: the same array, so the page can tell which exercise it was. */
+  bars: ListenBar[];
+  /** `Date.now()` when it began to play. A pass that never reached its first response is not reported. */
+  startedAt: number;
+  /** The furthest it played, in song time. */
+  reachedSec: number;
+  /** Listening was on, and calibrated, as its first response began. */
+  listened: boolean;
+  /** By view bar: each response begun while listening, and what was heard. None is pending. */
+  verdicts: Record<number, AttemptVerdict>;
+}
+
+/** A pass being played, or over and waiting on its verdicts. */
+interface PassRecord {
+  bars: ListenBar[];
+  startedAt: number | null;
+  reachedSec: number;
+  /** Decided as its first response begins: null before. */
+  listened: boolean | null;
+  verdicts: Record<number, AttemptVerdict>;
+}
+
 const OFF: ListenState = {
   status: 'off',
   message: null,
@@ -110,7 +142,14 @@ export class WorkoutListenerService implements OnDestroy {
   /** Bars begun this pass and not yet sent for a verdict. */
   private open = new Set<number>();
   private nextSliceId = 0;
-  private readonly slices = new Map<number, (audio: Float32Array) => void>();
+  private readonly slices = new Map<number, (audio: Float32Array | null) => void>();
+  /** The pass being played. */
+  private record: PassRecord = passRecordOf([]);
+  /** Passes over and waiting on verdicts, by pass. */
+  private readonly closing = new Map<number, PassRecord>();
+  private readonly passesSubject = new Subject<ListenedPass>();
+  /** Each pass, once it is over and every verdict of it has landed. */
+  readonly passes$: Observable<ListenedPass> = this.passesSubject.asObservable();
 
   private calibrationPlan: CalibrationPlan | null = null;
   private calibrationHops: TrackedHop[] = [];
@@ -177,8 +216,12 @@ export class WorkoutListenerService implements OnDestroy {
     });
   }
 
-  /** Lets go of the mic. */
+  /** Lets go of the mic. A response being played is left without a verdict, and says why. */
   stop(): void {
+    for (const bar of this.bars) {
+      if (this.open.has(bar.bar)) this.land(bar, this.pass, { state: 'unavailable', reason: 'Listening was turned off.' });
+    }
+    this.slices.forEach(resolve => resolve(null));
     this.stream?.getTracks().forEach(track => track.stop());
     this.stream = null;
     void this.context?.close();
@@ -197,17 +240,40 @@ export class WorkoutListenerService implements OnDestroy {
     this.clockSubscription = clock$.subscribe(clock => this.onClock(clock));
   }
 
-  /** The bars to listen to: the exercise on screen's responses. Clears the marks. */
+  /** The bars to listen to: the exercise on screen's responses. Clears the marks, and ends the pass of the bars before. */
   listenTo(bars: ListenBar[]): void {
+    this.closeBars(this.lastSongSec);
     this.bars = bars;
     this.barPass.clear();
     this.newPass();
+    // The new bars play from their own start: that is not a jump back from wherever the old ones were.
+    this.lastSongSec = 0;
     this.update({ live: {}, verdicts: {} });
   }
 
+  /**
+   * Ends the pass being played and reports every pass still waiting, now: a verdict not in yet is left unavailable.
+   * For the page to call as it is left, while it still hears `passes$`.
+   */
+  flushPasses(): void {
+    this.closeBars(this.lastSongSec);
+    this.newPass();
+    for (const [pass, record] of this.closing) {
+      for (const bar of Object.keys(record.verdicts).map(Number)) {
+        if (record.verdicts[bar].state === 'pending') {
+          record.verdicts[bar] = { state: 'unavailable', reason: 'The page was left before its verdict came back.' };
+        }
+      }
+      this.settle(pass);
+    }
+  }
+
   /** Calibration begins: the page plays `plan.view`, and calls `finishCalibration` when it has played out. */
   beginCalibration(plan: CalibrationPlan): void {
     if (!this.context) return;
+    // Whatever was playing ends here: the calibration is not a pass of the exercise.
+    this.closeBars(this.lastSongSec);
+    this.newPass();
     this.calibrationPlan = plan;
     this.calibrationHops = [];
     this.calibrationNotes = [];
@@ -323,6 +389,7 @@ export class WorkoutListenerService implements OnDestroy {
     if (jumpedBack) this.newPass();
     if (jumpedBack && this.calibrationPlan) this.calibrationPlayed = true;
     if (clock.playing) this.lastSongSec = songSec;
+    if (clock.playing && !this.calibrationPlan) this.followPass(songSec, !wasPlaying);
 
     if (!this.context || !clock.playing) return;
     this.songClock.note(clock, { contextTime: this.context.currentTime, performanceTime: performance.now() });
@@ -330,6 +397,20 @@ export class WorkoutListenerService implements OnDestroy {
     if (this.state.value.status === 'listening') this.followBars(songSec);
   }
 
+  /**
+   * Keeps the pass's record: when it began - again, if it is started afresh before its first response - how far it
+   * has played, and whether listening was on as its first response began.
+   */
+  private followPass(songSec: number, started: boolean): void {
+    const record = this.record;
+    const first = record.bars[0];
+    if (!first) return;
+    const firstFrom = first.startSec + first.fromSec;
+    if (record.startedAt === null || (started && record.reachedSec < firstFrom)) record.startedAt = Date.now();
+    record.reachedSec = Math.max(record.reachedSec, songSec);
+    if (record.listened === null && songSec >= firstFrom) record.listened = this.state.value.status === 'listening';
+  }
+
   /** Clears each bar's marks as it begins, and sends it for its verdict once a beat past its end has been recorded. */
   private followBars(songSec: number): void {
     const latency = this.state.value.calibration?.latencySec ?? 0;
@@ -339,6 +420,7 @@ export class WorkoutListenerService implements OnDestroy {
       if (songSec >= bar.startSec + bar.fromSec && songSec < end && this.barPass.get(bar.bar) !== this.pass) {
         this.barPass.set(bar.bar, this.pass);
         this.open.add(bar.bar);
+        this.record.verdicts[bar.bar] = { state: 'pending' };
         this.update({
           live: { ...this.state.value.live, [bar.bar]: liveMarksOf(bar.expected.length) },
           verdicts: { ...this.state.value.verdicts, [bar.bar]: { state: 'pending' } }
@@ -377,14 +459,18 @@ export class WorkoutListenerService implements OnDestroy {
     const from = this.songClock.contextTimeOf(bar.startSec - beatSec);
     const to = this.songClock.contextTimeOf(bar.startSec + bar.barSec + beatSec);
     const pass = this.pass;
-    if (from === null || to === null) return;
+    if (from === null || to === null) {
+      this.land(bar, pass, { state: 'unavailable', reason: "The player's clock was lost." });
+      return;
+    }
     setTimeout(() => void this.judge(bar, pass, { fromSec: from + latency, toSec: to + latency }), waitMs);
   }
 
   private async judge(bar: ListenBar, pass: number, range: MicRange): Promise<void> {
     const detected = await this.detectRange(range);
     if (!detected) {
-      this.land(bar, pass, { state: 'unavailable', reason: this.detectorBroken ?? 'The detector could not run.' });
+      const reason = this.worker ? (this.detectorBroken ?? 'The detector could not run.') : 'Listening was turned off.';
+      this.land(bar, pass, { state: 'unavailable', reason });
       return;
     }
     // The slice began a beat before the bar.
@@ -393,8 +479,16 @@ export class WorkoutListenerService implements OnDestroy {
     this.land(bar, pass, { state: 'done', verdict: barVerdictOf(bar, played) });
   }
 
-  /** A verdict for the bar as played in `pass`: kept unless the bar has been played again since. */
+  /**
+   * A verdict for the bar as played in `pass`: kept in that pass's record, and shown unless the bar has been played
+   * again since.
+   */
   private land(bar: ListenBar, pass: number, verdict: AttemptVerdict): void {
+    const record = pass === this.pass ? this.record : this.closing.get(pass);
+    if (record) {
+      record.verdicts[bar.bar] = verdict;
+      this.settle(pass);
+    }
     if (this.barPass.get(bar.bar) !== pass) return;
     this.update({ verdicts: { ...this.state.value.verdicts, [bar.bar]: verdict } });
   }
@@ -427,12 +521,33 @@ export class WorkoutListenerService implements OnDestroy {
     });
   }
 
+  /** Ends the pass being played - it waits on its verdicts, if it reached its first response - and begins the next. */
   private newPass(): void {
+    const first = this.record.bars[0];
+    if (this.record.startedAt !== null && first && this.record.reachedSec >= first.startSec + first.fromSec) {
+      this.closing.set(this.pass, this.record);
+      this.settle(this.pass);
+    }
     this.pass++;
+    this.record = passRecordOf(this.bars);
     this.songClock.reset();
     this.open = new Set();
   }
 
+  /** Reports a pass that is over, once none of its verdicts is pending. */
+  private settle(pass: number): void {
+    const record = this.closing.get(pass);
+    if (!record || Object.values(record.verdicts).some(verdict => verdict.state === 'pending')) return;
+    this.closing.delete(pass);
+    this.passesSubject.next({
+      bars: record.bars,
+      startedAt: record.startedAt ?? Date.now(),
+      reachedSec: record.reachedSec,
+      listened: record.listened ?? false,
+      verdicts: { ...record.verdicts }
+    });
+  }
+
   private onReply(reply: ListenReply): void {
     if (reply.type === 'slice') {
       this.slices.get(reply.id)?.(reply.audio);
@@ -467,6 +582,10 @@ export class WorkoutListenerService implements OnDestroy {
   }
 }
 
+function passRecordOf(bars: ListenBar[]): PassRecord {
+  return { bars, startedAt: null, reachedSec: 0, listened: null, verdicts: {} };
+}
+
 function storedCalibrationsOf(): Record<string, Calibration> {
   try {
     const parsed: unknown = JSON.parse(localStorage.getItem(CALIBRATION_STORAGE_KEY) ?? '{}');
```

**Step 4: Run it to see it pass** - the same command; 15 specs pass (8 before).

**Step 5: Commit**

```powershell
cd client; git add src/app/services/workout-listen/workout-listener.service.ts src/app/services/workout-listen/workout-listener.service.spec.ts
```

Commit message (never stage `client/yarn.lock`):

```
feat: Report each pass of the Mode Workout once its verdicts are in

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

---

### Task 2: Keep a run

`workoutRunOf(start, pass, id)`: a pass of an exercise as a run - its inputs and exercise (`RunStart`, from the
page), how far it got, each response begun as an attempt (its chord and attempt number, its verdict or why there is
none), and the score when there can be one. `rebuildableRun` says whether its tab can be rebuilt;
`workoutRunRecordOf` checks a stored value.

The spec helper builds an exercise's twelve responses, verdicts and runs for this task's spec and the ones after it.

**Files:**
- Create: `client/src/app/services/workout-runs/workout-run.ts`
- Create: `client/src/app/services/workout-runs/workout-runs.spec-helper.ts`
- Test: `client/src/app/services/workout-runs/workout-run.spec.ts`

**Step 1: Write the failing test**

```typescript
// src/app/services/workout-runs/workout-run.spec.ts
import { AttemptVerdict, ListenedPass } from '../workout-listen/workout-listener.service';
import { MODE_WORKOUT_GENERATOR_VERSION } from '../../models/mode-workout.model';
import { rebuildableRun, workoutRunOf, workoutRunRecordOf } from './workout-run';
import { RESPONSE_BARS, exerciseBarsAt, runInputsOf, runStartOf, scoredRunOf, verdictWith } from './workout-runs.spec-helper';

describe('workoutRunOf', () => {
  // 100 BPM: a 2.4-second bar; the last response, bar 16, ends at 40.8 s.
  const bars = exerciseBarsAt(100);
  const every = (verdict: (bar: number) => AttemptVerdict): Record<number, AttemptVerdict> =>
    Object.fromEntries(RESPONSE_BARS.map(bar => [bar, verdict(bar)]));
  const passOf = (partial: Partial<ListenedPass>): ListenedPass => ({
    bars,
    startedAt: 5_000,
    reachedSec: 40.8,
    listened: true,
    verdicts: every(() => ({ state: 'done', verdict: verdictWith(4) })),
    ...partial
  });

  it('scores a listened run played to its end: right notes over all the notes, every response together', () => {
    const verdicts = every(bar => ({ state: 'done', verdict: verdictWith(bar === 2 ? 2 : 4, 4, 20) }));
    const run = workoutRunOf(runStartOf({}, 3), passOf({ verdicts }), 'id-1');
    expect(run).toEqual(
      jasmine.objectContaining({ id: 'id-1', startedAt: 5_000, exercise: 3, listened: true, ended: 'finished', responses: 12, responsesBegun: 12 })
    );
    expect(run?.accuracy).toBeCloseTo(46 / 48, 6);
    expect(run?.meanOffsetMs).toBe(20);
    expect(run?.inputs).toEqual(runInputsOf());
  });

  it('says which chord and attempt each response answers', () => {
    const run = workoutRunOf(runStartOf(), passOf({}), 'id');
    expect(run?.attempts.map(attempt => [attempt.bar, attempt.chordIndex, attempt.attempt])).toEqual([
      [2, 0, 1], [3, 0, 2], [4, 0, 3], [6, 1, 1], [7, 1, 2], [8, 1, 3],
      [10, 2, 1], [11, 2, 2], [12, 2, 3], [14, 3, 1], [15, 3, 2], [16, 3, 3]
    ]);
  });

  it('counts a run played to within a beat of its end as finished, and one stopped before as stopped', () => {
    expect(workoutRunOf(runStartOf(), passOf({ reachedSec: 40.3 }), 'id')?.ended).toBe('finished');
    const stopped = workoutRunOf(runStartOf(), passOf({ reachedSec: 16 }), 'id');
    expect(stopped?.ended).toBe('stopped');
    // Bars 2, 3, 4 and 6 had begun by 16 s; 7 is heard from half a beat before it, 16.5.
    expect(stopped?.responsesBegun).toBe(4);
    expect(stopped?.attempts.length).toBe(4);
    expect(stopped?.accuracy).toBeNull();
  });

  it('keeps a run with a response unheard, but does not score it', () => {
    const verdicts = every(bar =>
      bar === 7 ? { state: 'unavailable', reason: 'The detector could not run.' } : { state: 'done', verdict: verdictWith(4) }
    );
    const run = workoutRunOf(runStartOf(), passOf({ verdicts }), 'id');
    expect(run?.accuracy).toBeNull();
    expect(run?.meanOffsetMs).toBeNull();
    expect(run?.attempts[4]).toEqual({ bar: 7, chordIndex: 1, attempt: 2, verdict: null, reason: 'The detector could not run.' });
  });

  it('says why a response begun before listening was on has no verdict', () => {
    const verdicts = every(() => ({ state: 'done', verdict: verdictWith(4) }));
    delete verdicts[2];
    const run = workoutRunOf(runStartOf(), passOf({ verdicts }), 'id');
    expect(run?.attempts[0].reason).toBe('Not heard: listening was not on as it began.');
    expect(run?.accuracy).toBeNull();
  });

  it('keeps a run played without listening as practised: no attempts, no score', () => {
    const run = workoutRunOf(runStartOf(), passOf({ listened: false, verdicts: {} }), 'id');
    expect(run?.listened).toBeFalse();
    expect(run?.attempts).toEqual([]);
    expect(run?.accuracy).toBeNull();
    expect(run?.playedSec).toBe(40.8);
  });

  it('keeps nothing of a pass that never reached a response', () => {
    expect(workoutRunOf(runStartOf(), passOf({ reachedSec: 4 }), 'id')).toBeNull();
    expect(workoutRunOf(runStartOf(), passOf({ bars: [] }), 'id')).toBeNull();
  });

  it("says a run's tab can be rebuilt only while the generator is the same", () => {
    expect(rebuildableRun(scoredRunOf(4))).toBeTrue();
    expect(rebuildableRun(scoredRunOf(4, { inputs: runInputsOf({ generatorVersion: MODE_WORKOUT_GENERATOR_VERSION - 1 }) }))).toBeFalse();
  });
});

describe('workoutRunRecordOf', () => {
  it('takes a stored run as it is', () => {
    const run = scoredRunOf(4);
    expect(workoutRunRecordOf(JSON.parse(JSON.stringify(run)))).toEqual(run);
  });

  it('refuses what is not a run', () => {
    expect(workoutRunRecordOf(null)).toBeNull();
    expect(workoutRunRecordOf('run')).toBeNull();
    expect(workoutRunRecordOf({ ...scoredRunOf(4), ended: 'later' })).toBeNull();
    expect(workoutRunRecordOf({ ...scoredRunOf(4), inputs: { modeId: 'lydian' } })).toBeNull();
  });
});
```

And the helper it uses:

```typescript
// src/app/services/workout-runs/workout-runs.spec-helper.ts
import { MODE_WORKOUT_GENERATOR_VERSION } from '../../models/mode-workout.model';
import { ListenBar } from '../workout-listen/listen-bars';
import { BarVerdict, NoteMark } from '../workout-listen/verdict';
import { RunAttempt, RunInputs, RunStart, WorkoutRun } from './workout-run';

/** The view bars of an exercise's twelve responses: three after each of the calls at 1, 5, 9 and 13. */
export const RESPONSE_BARS: readonly number[] = [2, 3, 4, 6, 7, 8, 10, 11, 12, 14, 15, 16];

/** An exercise's twelve responses at `tempo`, four quarters each, as `listenBarsOf` would give them. */
export function exerciseBarsAt(tempo = 100): ListenBar[] {
  const barSec = 240 / tempo;
  const beatSec = barSec / 4;
  return RESPONSE_BARS.map(bar => ({
    bar,
    attempt: (bar - 1) % 4,
    startSec: bar * barSec,
    barSec,
    expected: [64, 66, 68, 69].map((midi, index) => ({ midi, onsetSec: index * beatSec, windowSec: 0.35 * beatSec })),
    fromSec: -beatSec / 2,
    toSec: barSec + beatSec / 2
  }));
}

/** A verdict on four notes with `right` of them right and the rest missed, landing `offsetMs` off. */
export function verdictWith(right: number, of = 4, offsetMs = 0): BarVerdict {
  const notes = Array.from({ length: of }, (_, index) => {
    const mark: NoteMark = index < right ? 'right' : 'missed';
    return { mark, offsetMs: mark === 'missed' ? null : offsetMs, playedMidi: mark === 'missed' ? null : 64 };
  });
  return { notes, extras: 0, accuracy: right / of, meanOffsetMs: right ? offsetMs : null };
}

export function runInputsOf(partial: Partial<RunInputs> = {}): RunInputs {
  return {
    modeId: 'lydian',
    tonic: 9,
    instrument: 'guitar',
    tuningId: 'standardGuitar-6',
    tuningLabel: 'Standard',
    tempo: 100,
    loop: [
      { degree: 0, alter: 0, quality: null, extent: 3 },
      { degree: 1, alter: 0, quality: null, extent: 3 },
      { degree: 0, alter: 0, quality: null, extent: 3 },
      { degree: 6, alter: 0, quality: null, extent: 3 }
    ],
    loopEdited: false,
    generatorVersion: MODE_WORKOUT_GENERATOR_VERSION,
    ...partial
  };
}

export function runStartOf(partial: Partial<RunInputs> = {}, exercise = 1): RunStart {
  return { inputs: runInputsOf(partial), exercise, replaces: null };
}

/**
 * A listened, finished run whose twelve responses each got `right` of four right - or, with an array, each its own -
 * and whatever else `partial` says.
 */
export function scoredRunOf(right: number | readonly number[], partial: Partial<WorkoutRun> = {}): WorkoutRun {
  const rights = typeof right === 'number' ? RESPONSE_BARS.map(() => right) : right;
  const attempts: RunAttempt[] = RESPONSE_BARS.map((bar, index) => ({
    bar,
    chordIndex: Math.floor((bar - 1) / 4),
    attempt: (bar - 1) % 4,
    verdict: verdictWith(rights[index]),
    reason: null
  }));
  const total = rights.reduce((sum, count) => sum + count, 0);
  return {
    id: `run-${Math.random()}`,
    startedAt: 1_000,
    inputs: runInputsOf(),
    exercise: 1,
    replaces: null,
    listened: true,
    ended: 'finished',
    playedSec: 40.8,
    responses: 12,
    responsesBegun: 12,
    attempts,
    accuracy: total / 48,
    meanOffsetMs: 0,
    ...partial
  };
}
```

**Step 2: Run it to see it fail**

```powershell
cd client; npx ng test --watch=false --browsers=ChromeHeadless --include="src/app/services/workout-runs/workout-run.spec.ts"
```

Expected: compile error - no `workout-run`.

**Step 3: Implement**

```typescript
// src/app/services/workout-runs/workout-run.ts
import { ExerciseKind, LoopChord, MODE_WORKOUT_GENERATOR_VERSION, WorkoutInstrument } from '../../models/mode-workout.model';
import { ListenBar } from '../workout-listen/listen-bars';
import { BarVerdict } from '../workout-listen/verdict';
import { AttemptVerdict, ListenedPass } from '../workout-listen/workout-listener.service';

/**
 * A run (W5, design Part 4): one exercise played through once - to its end, or stopped part way - with what listening
 * heard in each response. Pure: built from what the page was playing and the pass the listener reports.
 *
 * A workout is derived from its inputs, never stored, so a run keeps only those inputs and the verdicts. While the
 * generator is the same version, the inputs rebuild the run's tab exactly and its marks go back on it.
 */

/** What a run was played with: enough to rebuild its tab exactly while `generatorVersion` is the generator's own. */
export interface RunInputs {
  modeId: string;
  /** 0-11: progress is per mode, not per key, but each run says which key it was in. */
  tonic: number;
  instrument: WorkoutInstrument;
  /** A `WorkoutTuning.id`, to put the page back on it. */
  tuningId: string;
  tuningLabel: string;
  tempo: number;
  /** The loop played. */
  loop: LoopChord[];
  /** Whether that loop was edited from the mode's shipped one: opening the run sets the page's loop only then. */
  loopEdited: boolean;
  generatorVersion: number;
}

/** One response as it was heard. */
export interface RunAttempt {
  /** The view bar. */
  bar: number;
  /** The loop chord whose call it answers: 0-3. */
  chordIndex: number;
  /** 1-3. */
  attempt: number;
  /** Basic Pitch's verdict; null with a `reason` when there is none. */
  verdict: BarVerdict | null;
  reason: string | null;
}

export interface WorkoutRun {
  id: string;
  /** `Date.now()` when it began to play. */
  startedAt: number;
  inputs: RunInputs;
  /** 1-10. */
  exercise: number;
  /** The exercise its slot names, when another stood in for it: a run of the finale's stand-in never moves the ladder. */
  replaces: ExerciseKind | null;
  /** Listening was on and calibrated as it began. A run without it is "practised": no attempts, no score. */
  listened: boolean;
  /** Played to the end of its last response, or stopped before. */
  ended: 'finished' | 'stopped';
  /** How long it played, in seconds of the exercise. */
  playedSec: number;
  /** The exercise's responses, and how many of them were begun. */
  responses: number;
  responsesBegun: number;
  /** Each response begun, while listening. */
  attempts: RunAttempt[];
  /** The share of notes right across the whole exercise - only for a listened run, finished, with every response judged. */
  accuracy: number | null;
  /** The mean offset of every note played at the right pitch, + late; null with `accuracy`, or when none were. */
  meanOffsetMs: number | null;
}

/** What the page was playing when it began to listen for an exercise: the run's half that the pass does not know. */
export interface RunStart {
  inputs: RunInputs;
  exercise: number;
  replaces: ExerciseKind | null;
}

/** The run a pass of an exercise makes; null when the pass never reached the first response - nothing to keep. */
export function workoutRunOf(start: RunStart, pass: ListenedPass, id: string): WorkoutRun | null {
  const bars = [...pass.bars].sort((a, b) => a.bar - b.bar);
  if (bars.length === 0) return null;
  // Begun as the listener opens a response: from the start of its stretch of time, just before the bar.
  const begun = bars.filter(bar => pass.reachedSec >= bar.startSec + bar.fromSec);
  if (begun.length === 0) return null;

  const last = bars[bars.length - 1];
  const beatSec = last.barSec / 4;
  // As the listener judges a bar: played to within a beat of its end.
  const finished = pass.reachedSec >= last.startSec + last.barSec - beatSec;
  const attempts = pass.listened ? begun.map(bar => attemptOf(bar, pass.verdicts[bar.bar])) : [];
  const judged = attempts.flatMap(attempt => (attempt.verdict ? [attempt.verdict] : []));
  const scored = pass.listened && finished && judged.length === bars.length;

  return {
    id,
    startedAt: pass.startedAt,
    inputs: start.inputs,
    exercise: start.exercise,
    replaces: start.replaces,
    listened: pass.listened,
    ended: finished ? 'finished' : 'stopped',
    playedSec: Math.round(pass.reachedSec * 10) / 10,
    responses: bars.length,
    responsesBegun: begun.length,
    attempts,
    accuracy: scored ? accuracyOf(judged) : null,
    meanOffsetMs: scored ? meanOffsetOf(judged) : null
  };
}

function attemptOf(bar: ListenBar, verdict: AttemptVerdict | undefined): RunAttempt {
  const base = { bar: bar.bar, chordIndex: Math.floor((bar.bar - bar.attempt - 1) / 4), attempt: bar.attempt };
  if (verdict?.state === 'done') return { ...base, verdict: verdict.verdict, reason: null };
  if (verdict?.state === 'unavailable') return { ...base, verdict: null, reason: verdict.reason };
  return { ...base, verdict: null, reason: 'Not heard: listening was not on as it began.' };
}

/** Right notes over expected notes, every bar together: a bar of sixteenths weighs more than a bar of quarters. */
function accuracyOf(verdicts: readonly BarVerdict[]): number {
  const right = verdicts.reduce((sum, verdict) => sum + verdict.notes.filter(note => note.mark === 'right').length, 0);
  const expected = verdicts.reduce((sum, verdict) => sum + verdict.notes.length, 0);
  return expected ? right / expected : 0;
}

function meanOffsetOf(verdicts: readonly BarVerdict[]): number | null {
  const offsets = verdicts.flatMap(verdict =>
    verdict.notes.filter(note => note.mark !== 'missed' && note.mark !== 'wrong' && note.offsetMs !== null).map(note => note.offsetMs ?? 0)
  );
  return offsets.length ? Math.round(offsets.reduce((sum, offset) => sum + offset, 0) / offsets.length) : null;
}

/** Whether a run's tab can be rebuilt as it was: the generator has not changed since. */
export function rebuildableRun(run: WorkoutRun): boolean {
  return run.inputs.generatorVersion === MODE_WORKOUT_GENERATOR_VERSION;
}

/**
 * A stored value as a run, or null when it is not one. Records come back from IndexedDB, which a bug or another
 * version of the page may have written: what is read is checked before anything relies on it.
 */
export function workoutRunRecordOf(value: unknown): WorkoutRun | null {
  if (typeof value !== 'object' || value === null) return null;
  const run = value as Partial<WorkoutRun>;
  const inputs = run.inputs as Partial<RunInputs> | undefined;
  const fine =
    typeof run.id === 'string' &&
    typeof run.startedAt === 'number' &&
    typeof run.exercise === 'number' &&
    typeof run.listened === 'boolean' &&
    (run.ended === 'finished' || run.ended === 'stopped') &&
    Array.isArray(run.attempts) &&
    (run.accuracy === null || typeof run.accuracy === 'number') &&
    typeof inputs === 'object' &&
    inputs !== null &&
    typeof inputs.modeId === 'string' &&
    typeof inputs.tonic === 'number' &&
    (inputs.instrument === 'guitar' || inputs.instrument === 'bass') &&
    typeof inputs.tempo === 'number' &&
    typeof inputs.generatorVersion === 'number' &&
    Array.isArray(inputs.loop);
  return fine ? (run as WorkoutRun) : null;
}
```

**Step 4: Run it to see it pass** - the same command; 10 specs pass.

**Step 5: Commit**

```powershell
cd client; git add src/app/services/workout-runs/workout-run.ts src/app/services/workout-runs/workout-runs.spec-helper.ts src/app/services/workout-runs/workout-run.spec.ts
```

Commit message (never stage `client/yarn.lock`):

```
feat: Keep a Mode Workout run - what was played, and what listening heard

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

---

### Task 3: The tempo ladder

Steps of 10 BPM from 60 to 400. `runPassesStep`: 90% or better, no response under 75%, at a ladder tempo, and not
the finale's stand-in. `exerciseLadderOf`: the highest step passed - any step counts - and the next. `laddersOf`: all
ten.

**Files:**
- Create: `client/src/app/services/workout-runs/workout-ladder.ts`
- Test: `client/src/app/services/workout-runs/workout-ladder.spec.ts`

**Step 1: Write the failing test**

```typescript
// src/app/services/workout-runs/workout-ladder.spec.ts
import { LADDER_FIRST, LADDER_LAST, exerciseLadderOf, laddersOf, onLadder, runPassesStep } from './workout-ladder';
import { runInputsOf, scoredRunOf } from './workout-runs.spec-helper';

describe('the tempo ladder', () => {
  const at = (tempo: number, right: number | readonly number[] = 4) => scoredRunOf(right, { inputs: runInputsOf({ tempo }) });

  it('steps by 10 BPM from 60, up to the page\'s highest tempo', () => {
    expect(LADDER_FIRST).toBe(60);
    expect(LADDER_LAST).toBe(400);
    expect([60, 70, 150, 400].every(onLadder)).toBeTrue();
    expect([50, 65, 95, 410, 72.5].some(onLadder)).toBeFalse();
  });

  it('passes a step at 90% or better over the whole exercise, with no response under 75%', () => {
    // Every response 4 of 4: 100%.
    expect(runPassesStep(at(80))).toBeTrue();
    // 44 of 48 is 91.7%, and no response under 3 of 4.
    expect(runPassesStep(at(80, [4, 4, 4, 4, 4, 4, 4, 4, 3, 3, 3, 3]))).toBeTrue();
    // 43 of 48 is 89.6%.
    expect(runPassesStep(at(80, [4, 4, 4, 4, 4, 4, 4, 3, 3, 3, 3, 3]))).toBeFalse();
    // 46 of 48 is 95.8%, but one response is 2 of 4.
    expect(runPassesStep(at(80, [4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 2]))).toBeFalse();
  });

  it('moves nothing for a run off the ladder, unscored, or of the finale\'s stand-in', () => {
    expect(runPassesStep(at(95))).toBeFalse();
    expect(runPassesStep(scoredRunOf(4, { accuracy: null }))).toBeFalse();
    expect(runPassesStep(scoredRunOf(4, { exercise: 10, replaces: 'finale' }))).toBeFalse();
    expect(runPassesStep(scoredRunOf(4, { exercise: 8, replaces: 'substitutePentatonic' }))).toBeTrue();
  });

  it('opens the first step before anything is passed', () => {
    expect(exerciseLadderOf([])).toEqual({ passed: null, next: 60 });
    expect(exerciseLadderOf([at(60, 2)])).toEqual({ passed: null, next: 60 });
  });

  it('counts a pass at any step, not only the next: the highest passed opens the one above it', () => {
    expect(exerciseLadderOf([at(90)])).toEqual({ passed: 90, next: 100 });
    expect(exerciseLadderOf([at(60), at(90), at(70), at(100, 2)])).toEqual({ passed: 90, next: 100 });
  });

  it('stays at the top once the top is passed', () => {
    expect(exerciseLadderOf([at(400)])).toEqual({ passed: 400, next: 400 });
  });

  it('keeps a ladder for each exercise apart', () => {
    const ladders = laddersOf([at(80), scoredRunOf(4, { exercise: 3, inputs: runInputsOf({ tempo: 120 }) })]);
    expect(Object.keys(ladders).length).toBe(10);
    expect(ladders[1]).toEqual({ passed: 80, next: 90 });
    expect(ladders[3]).toEqual({ passed: 120, next: 130 });
    expect(ladders[2]).toEqual({ passed: null, next: 60 });
  });
});
```

**Step 2: Run it to see it fail**

```powershell
cd client; npx ng test --watch=false --browsers=ChromeHeadless --include="src/app/services/workout-runs/workout-ladder.spec.ts"
```

Expected: compile error - no `workout-ladder`.

**Step 3: Implement**

```typescript
// src/app/services/workout-runs/workout-ladder.ts
import { MAX_TEMPO_BPM } from '../beat-grid-edit';
import { WorkoutRun } from './workout-run';

/**
 * The tempo ladder (W5, design Part 4). Pure, and derived from the runs kept - never stored - so clearing an exercise's
 * history clears its ladder, and a generator change carries every step over: a step is only a tempo.
 *
 * - Steps of 10 BPM from 60.
 * - **A step is passed** by a run at that tempo that scores 90% or better over the whole exercise, with no response
 *   under 75%.
 * - **Any step counts, not only the next one** (the user's decision, 2026-12-02): a pass at 90 with nothing passed
 *   before is a pass at 90, and 100 opens. Only a tempo between steps - 95 - is off the ladder: kept and scored, but it
 *   moves nothing.
 * - The ladder never sets the tempo itself: the page offers its next step as a button (the user's decision).
 */

export const LADDER_FIRST = 60;
export const LADDER_STEP = 10;
/** The highest step: the page's highest tempo, or the step below it. */
export const LADDER_LAST = LADDER_FIRST + Math.floor((MAX_TEMPO_BPM - LADDER_FIRST) / LADDER_STEP) * LADDER_STEP;

/** A whole exercise at this share right or better passes its step... */
export const PASS_ACCURACY = 0.9;
/** ...with no response under this. */
export const PASS_FLOOR = 0.75;

/** Where one exercise stands on its ladder. */
export interface ExerciseLadder {
  /** The highest step passed, or null before any. */
  passed: number | null;
  /** The step to play next: the one above `passed`, or the first. At the top, the top. */
  next: number;
}

export function onLadder(tempo: number): boolean {
  return Number.isInteger(tempo) && tempo >= LADDER_FIRST && tempo <= LADDER_LAST && (tempo - LADDER_FIRST) % LADDER_STEP === 0;
}

/** Whether `run` passes its step. A run of the finale's stand-in, over an edited loop, is not the finale. */
export function runPassesStep(run: WorkoutRun): boolean {
  return (
    run.accuracy !== null &&
    run.accuracy >= PASS_ACCURACY &&
    run.attempts.every(attempt => (attempt.verdict?.accuracy ?? 0) >= PASS_FLOOR) &&
    onLadder(run.inputs.tempo) &&
    run.replaces !== 'finale'
  );
}

/** One exercise's ladder, from its runs. */
export function exerciseLadderOf(runs: readonly WorkoutRun[]): ExerciseLadder {
  const passed = runs.filter(runPassesStep).reduce<number | null>((top, run) => Math.max(top ?? 0, run.inputs.tempo), null);
  return { passed, next: passed === null ? LADDER_FIRST : Math.min(passed + LADDER_STEP, LADDER_LAST) };
}

/** Every exercise's ladder, 1-10, from the runs of one mode on one instrument. */
export function laddersOf(runs: readonly WorkoutRun[], exercises = 10): Record<number, ExerciseLadder> {
  const ladders: Record<number, ExerciseLadder> = {};
  for (let exercise = 1; exercise <= exercises; exercise++) {
    ladders[exercise] = exerciseLadderOf(runs.filter(run => run.exercise === exercise));
  }
  return ladders;
}
```

**Step 4: Run it to see it pass** - the same command; 7 specs pass.

**Step 5: Commit**

```powershell
cd client; git add src/app/services/workout-runs/workout-ladder.ts src/app/services/workout-runs/workout-ladder.spec.ts
```

Commit message (never stage `client/yarn.lock`):

```
feat: Climb the Mode Workout's tempo ladder - steps of 10 BPM, passed at 90% with no response under 75%

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

---

### Task 4: Keep runs in IndexedDB

`WorkoutRunsService`: the database `workout-runs` behind the `WORKOUT_RUNS_DB` token (so specs use their own and
delete it), one store `runs` keyed by id, and one index, `progress`, on `[inputs.modeId, inputs.instrument,
exercise]`: progress is per mode, exercise and instrument, not per key. Built as the song library is - one database
promise, let go on `versionchange`, every write settled on its commit.

`show(mode, instrument)` reads that history; `record(run)` keeps a run and adds it to what is shown when it belongs
there; `clear(exercise | null)` deletes one exercise's runs, or all ten's. `progress$` publishes the runs, oldest
first, and the ten ladders. A failure goes in `error`, never thrown at the page.

**Files:**
- Create: `client/src/app/services/workout-runs/workout-runs.service.ts`
- Test: `client/src/app/services/workout-runs/workout-runs.service.spec.ts`

**Step 1: Write the failing test**

```typescript
// src/app/services/workout-runs/workout-runs.service.spec.ts
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, filter } from 'rxjs';
import { WORKOUT_RUNS_DB, WorkoutRunsService } from './workout-runs.service';
import { runInputsOf, scoredRunOf } from './workout-runs.spec-helper';

/**
 * Against a real IndexedDB, under a database name of the spec's own (`WORKOUT_RUNS_DB`), deleted after it, so nothing
 * here touches the history a browser already holds.
 */
describe('WorkoutRunsService', () => {
  let service: WorkoutRunsService;
  let dbName: string;

  beforeEach(() => {
    dbName = `workout-runs-spec-${Math.random().toString(36).slice(2)}`;
    TestBed.configureTestingModule({ providers: [{ provide: WORKOUT_RUNS_DB, useValue: dbName }] });
    service = TestBed.inject(WorkoutRunsService);
  });

  afterEach(async () => {
    TestBed.resetTestingModule();
    await new Promise<void>(resolve => {
      const request = indexedDB.deleteDatabase(dbName);
      request.onsuccess = request.onerror = request.onblocked = () => resolve();
    });
  });

  const bass = runInputsOf({ instrument: 'bass', tuningId: 'standard-4' });

  it('keeps runs, and shows those of one mode on one instrument, oldest first, with their ladders', async () => {
    await service.show('lydian', 'guitar');
    await service.record(scoredRunOf(4, { startedAt: 2, inputs: runInputsOf({ tempo: 90 }) }));
    await service.record(scoredRunOf(4, { startedAt: 1, exercise: 2, inputs: runInputsOf({ tonic: 2 }) }));
    await service.record(scoredRunOf(4, { startedAt: 3, inputs: bass }));
    await service.record(scoredRunOf(4, { startedAt: 4, inputs: runInputsOf({ modeId: 'dorian' }) }));

    expect(service.snapshot.runs.map(run => run.startedAt)).toEqual([1, 2]);
    expect(service.snapshot.ladders[1]).toEqual({ passed: 90, next: 100 });
    expect(service.snapshot.ladders[2]).toEqual({ passed: 100, next: 110 });

    // Read afresh, from the database: keys count together, instruments and modes apart.
    await service.show('lydian', 'bass');
    expect(service.snapshot.runs.map(run => run.startedAt)).toEqual([3]);
    await service.show('lydian', 'guitar');
    expect(service.snapshot.runs.map(run => run.startedAt)).toEqual([1, 2]);
    expect(service.snapshot.loading).toBeFalse();
    expect(service.snapshot.error).toBeNull();
  });

  it('clears one exercise, or all ten, of the mode and instrument shown - and nothing else', async () => {
    await service.show('lydian', 'guitar');
    await service.record(scoredRunOf(4, { startedAt: 1 }));
    await service.record(scoredRunOf(4, { startedAt: 2 }));
    await service.record(scoredRunOf(4, { startedAt: 3, exercise: 2 }));
    await service.record(scoredRunOf(4, { startedAt: 4, inputs: bass }));

    await service.clear(1);
    expect(service.snapshot.runs.map(run => run.startedAt)).toEqual([3]);
    expect(service.snapshot.ladders[1]).toEqual({ passed: null, next: 60 });

    await service.clear(null);
    expect(service.snapshot.runs).toEqual([]);
    await service.show('lydian', 'bass');
    expect(service.snapshot.runs.length).toBe(1);
  });

  it('leaves out a stored record that is not a run', async () => {
    await service.show('lydian', 'guitar');
    await service.record(scoredRunOf(4, { startedAt: 1 }));
    await service.record({ ...scoredRunOf(4, { startedAt: 2 }), ended: 'later' } as never);
    const logged = spyOn(console, 'error');
    await service.show('lydian', 'bass');
    await service.show('lydian', 'guitar');
    expect(service.snapshot.runs.map(run => run.startedAt)).toEqual([1]);
    expect(logged).toHaveBeenCalled();
  });

  it('publishes each change', async () => {
    const shown = firstValueFrom(service.progress$.pipe(filter(progress => progress.runs.length === 1)));
    await service.show('lydian', 'guitar');
    await service.record(scoredRunOf(4));
    expect((await shown).modeId).toBe('lydian');
  });
});
```

**Step 2: Run it to see it fail**

```powershell
cd client; npx ng test --watch=false --browsers=ChromeHeadless --include="src/app/services/workout-runs/workout-runs.service.spec.ts"
```

Expected: compile error - no `workout-runs.service`.

**Step 3: Implement**

```typescript
// src/app/services/workout-runs/workout-runs.service.ts
import { Injectable, InjectionToken, NgZone, inject } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import { WorkoutInstrument } from '../../models/mode-workout.model';
import { messageOf } from '../error-message';
import { committed } from '../indexed-db';
import { ExerciseLadder, laddersOf } from './workout-ladder';
import { WorkoutRun, workoutRunRecordOf } from './workout-run';

/**
 * The IndexedDB database runs are kept in: `workout-runs`. A token, as `SONG_LIBRARY_DB` is, so each spec opens a
 * database of its own and deletes it after, rather than share - or clear - the history a browser already holds.
 */
export const WORKOUT_RUNS_DB = new InjectionToken<string>('WORKOUT_RUNS_DB', {
  providedIn: 'root',
  factory: () => 'workout-runs'
});

const DB_VERSION = 1;
const STORE_NAME = 'runs';
/** Runs by mode, instrument and exercise: progress is per mode, exercise and instrument, not per key (design Part 4). */
const BY_PROGRESS = 'progress';
const PROGRESS_KEY_PATH = ['inputs.modeId', 'inputs.instrument', 'exercise'];
const EXERCISES = 10;

const ABANDONED = 'The browser abandoned the change.';
const ABANDONED_READ = 'The browser abandoned the read.';

/** The history and ladders of the mode and instrument on screen. */
export interface WorkoutProgress {
  modeId: string | null;
  instrument: WorkoutInstrument | null;
  /** Every run kept for them, oldest first. */
  runs: WorkoutRun[];
  /** By exercise, 1-10. */
  ladders: Record<number, ExerciseLadder>;
  loading: boolean;
  /** Why the history could not be read or written, as the page shows it; null when it could. */
  error: string | null;
}

const NOTHING: WorkoutProgress = { modeId: null, instrument: null, runs: [], ladders: laddersOf([]), loading: false, error: null };

/**
 * Every run of the workout (W5, design Part 4), kept in IndexedDB, and the history and ladders of the mode and
 * instrument on screen derived from them.
 *
 * Built as the song library is: one database promise, let go on a `versionchange`, and every write settled on its
 * commit (`committed`), never on its request. Records are checked on the way out (`workoutRunRecordOf`); one that
 * fails is left out and logged - a run is a line of history, not work the user would lose.
 *
 * Nothing here throws at the page: a failure is put in `progress$`'s `error`, and the workout plays on.
 */
@Injectable({ providedIn: 'root' })
export class WorkoutRunsService {
  private readonly dbName: string = inject(WORKOUT_RUNS_DB);
  private readonly ngZone = inject(NgZone);
  private readonly progressSubject = new BehaviorSubject<WorkoutProgress>(NOTHING);
  private readyPromise: Promise<IDBDatabase> | null = null;
  /** The newest read started, so an older one finishing after it cannot replace its result. */
  private reads = 0;

  readonly progress$: Observable<WorkoutProgress> = this.progressSubject.asObservable();

  get snapshot(): WorkoutProgress {
    return this.progressSubject.value;
  }

  /** Reads the history of `modeId` on `instrument`, unless it is the one shown already. */
  async show(modeId: string, instrument: WorkoutInstrument): Promise<void> {
    const shown = this.snapshot;
    if (shown.modeId === modeId && shown.instrument === instrument) return;
    await this.read(modeId, instrument);
  }

  /** Keeps `run`, and adds it to the history shown when it is of the same mode and instrument. */
  async record(run: WorkoutRun): Promise<void> {
    try {
      const transaction = (await this.database()).transaction(STORE_NAME, 'readwrite');
      transaction.objectStore(STORE_NAME).add(run);
      await committed(transaction, ABANDONED);
    } catch (error) {
      this.publish({ ...this.snapshot, error: `This run could not be kept: ${messageOf(error)}` });
      return;
    }
    const shown = this.snapshot;
    if (shown.modeId !== run.inputs.modeId || shown.instrument !== run.inputs.instrument) return;
    const runs = [...shown.runs, run].sort((a, b) => a.startedAt - b.startedAt);
    this.publish({ ...shown, runs, ladders: laddersOf(runs, EXERCISES), error: null });
  }

  /**
   * Deletes the history of one exercise of the mode and instrument shown - or of all ten, with `exercise` null - and
   * with it their ladders. Cannot be undone: the page asks first.
   */
  async clear(exercise: number | null): Promise<void> {
    const { modeId, instrument } = this.snapshot;
    if (modeId === null || instrument === null) return;
    const range =
      exercise === null
        ? IDBKeyRange.bound([modeId, instrument, 1], [modeId, instrument, EXERCISES])
        : IDBKeyRange.only([modeId, instrument, exercise]);
    try {
      const transaction = (await this.database()).transaction(STORE_NAME, 'readwrite');
      const cursor = transaction.objectStore(STORE_NAME).index(BY_PROGRESS).openKeyCursor(range);
      const store = transaction.objectStore(STORE_NAME);
      cursor.onsuccess = () => {
        const at = cursor.result;
        if (!at) return;
        store.delete(at.primaryKey);
        at.continue();
      };
      await committed(transaction, ABANDONED);
    } catch (error) {
      this.publish({ ...this.snapshot, error: `The history could not be cleared: ${messageOf(error)}` });
      return;
    }
    await this.read(modeId, instrument);
  }

  private async read(modeId: string, instrument: WorkoutInstrument): Promise<void> {
    const ticket = ++this.reads;
    this.publish({ ...NOTHING, modeId, instrument, loading: true });
    const runs: WorkoutRun[] = [];
    let error: string | null = null;
    try {
      const transaction = (await this.database()).transaction(STORE_NAME, 'readonly');
      const range = IDBKeyRange.bound([modeId, instrument, 1], [modeId, instrument, EXERCISES]);
      const request = transaction.objectStore(STORE_NAME).index(BY_PROGRESS).getAll(range);
      request.onsuccess = () => {
        for (const value of request.result) {
          const run = workoutRunRecordOf(value);
          if (run) runs.push(run);
          else console.error('A stored workout run could not be read, and is left out:', value);
        }
      };
      await committed(transaction, ABANDONED_READ);
    } catch (failure) {
      error = `The history could not be read: ${messageOf(failure)}`;
    }
    if (ticket !== this.reads) return;
    runs.sort((a, b) => a.startedAt - b.startedAt);
    this.publish({ modeId, instrument, runs, ladders: laddersOf(runs, EXERCISES), loading: false, error });
  }

  /** IndexedDB's callbacks run outside Angular's zone. */
  private publish(progress: WorkoutProgress): void {
    this.ngZone.run(() => this.progressSubject.next(progress));
  }

  /** Opens the database once; a failed open, or a connection let go, is opened again by the next call. */
  private database(): Promise<IDBDatabase> {
    if (this.readyPromise) return this.readyPromise;

    const opening = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(this.dbName, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' }).createIndex(BY_PROGRESS, PROGRESS_KEY_PATH);
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        const letGo = (): void => {
          if (this.readyPromise === opening) this.readyPromise = null;
        };
        // A delete, or another tab's upgrade, waits for every connection to close: this one must not hold it up.
        db.onversionchange = () => {
          db.close();
          letGo();
        };
        db.onclose = letGo;
        resolve(db);
      };
      request.onerror = () => {
        if (this.readyPromise === opening) this.readyPromise = null;
        reject(request.error ?? new Error('The browser refused to open it.'));
      };
    });

    this.readyPromise = opening;
    return opening;
  }
}
```

**Step 4: Run it to see it pass** - the same command; 4 specs pass.

**Step 5: Commit**

```powershell
cd client; git add src/app/services/workout-runs/workout-runs.service.ts src/app/services/workout-runs/workout-runs.service.spec.ts
```

Commit message (never stage `client/yarn.lock`):

```
feat: Keep Mode Workout runs in IndexedDB, with each exercise's ladder

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

---

### Task 5: The history, as lines, a trend and a review

`historyRowsOf`: an exercise's runs newest first, each with when (`2 Dec, 09:14`, by `Intl` - see Decisions),
key, tempo, off-ladder, result, timing, passed, and whether it can be opened. `accuracyTrendOf`: the latest 20 scored
runs as polyline points, 50% to 100%. `runReviewOf`: a run's verdicts by view bar, for the stage, and its responses as
graded cells.

**Files:**
- Create: `client/src/app/services/workout-runs/run-history.ts`
- Test: `client/src/app/services/workout-runs/run-history.spec.ts`

**Step 1: Write the failing test**

```typescript
// src/app/services/workout-runs/run-history.spec.ts
import { MODE_WORKOUT_GENERATOR_VERSION } from '../../models/mode-workout.model';
import { accuracyTrendOf, historyRowsOf, runReviewOf, runTimeOf, trendYOf } from './run-history';
import { runInputsOf, scoredRunOf, verdictWith } from './workout-runs.spec-helper';

describe('the run history', () => {
  const names = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];

  it('lists runs newest first, with their key, tempo and result', () => {
    const older = scoredRunOf(4, { startedAt: 1 });
    const newer = scoredRunOf(3, { startedAt: 2, inputs: runInputsOf({ tonic: 4, tempo: 95 }) });
    const rows = historyRowsOf([older, newer], names);
    expect(rows.map(row => row.run)).toEqual([newer, older]);
    expect(rows[0]).toEqual(jasmine.objectContaining({ key: 'E', tempo: 95, offLadder: true, result: '75%', passed: false }));
    expect(rows[1]).toEqual(jasmine.objectContaining({ key: 'A', tempo: 100, offLadder: false, result: '100%', passed: true }));
  });

  it('says when a run was played, in the viewer\'s own time', () => {
    expect(runTimeOf(new Date(2026, 11, 2, 9, 14).getTime())).toBe('2 Dec, 09:14');
  });

  it('says what became of a run that was not scored', () => {
    const result = (partial: Parameters<typeof scoredRunOf>[1]) => historyRowsOf([scoredRunOf(4, partial)], names)[0].result;
    expect(result({ listened: false, attempts: [], accuracy: null })).toBe('Practised');
    expect(result({ listened: false, attempts: [], accuracy: null, ended: 'stopped', responsesBegun: 5 })).toBe('Practised · stopped, 5 of 12 responses');
    expect(result({ accuracy: null, ended: 'stopped', responsesBegun: 7 })).toBe('Stopped · 7 of 12 responses');
    const unheard = scoredRunOf(4);
    unheard.attempts[3] = { ...unheard.attempts[3], verdict: null, reason: 'The detector could not run.' };
    expect(historyRowsOf([{ ...unheard, accuracy: null }], names)[0].result).toBe('Not scored: 1 response had no verdict');
  });

  it('says how the timing leaned, or that it was on time', () => {
    const timing = (meanOffsetMs: number | null) => historyRowsOf([scoredRunOf(4, { meanOffsetMs })], names)[0].timing;
    expect(timing(32)).toBe('32 ms late');
    expect(timing(-15)).toBe('15 ms early');
    expect(timing(6)).toBe('On time');
    expect(timing(null)).toBe('');
  });

  it('opens a listened run, and says why one from an earlier generator shows only its numbers', () => {
    const [current] = historyRowsOf([scoredRunOf(4)], names);
    expect(current.openable).toBeTrue();
    expect(current.note).toBeNull();
    const [earlier] = historyRowsOf([scoredRunOf(4, { inputs: runInputsOf({ generatorVersion: MODE_WORKOUT_GENERATOR_VERSION - 1 }) })], names);
    expect(earlier.openable).toBeFalse();
    expect(earlier.note).toContain('earlier generator');
    const [practised] = historyRowsOf([scoredRunOf(4, { listened: false, attempts: [], accuracy: null })], names);
    expect(practised.openable).toBeFalse();
    expect(practised.note).toBeNull();
  });

  it('draws the trend from the scored runs only, oldest first, from 50% at the bottom to 100% at the top', () => {
    const runs = [
      scoredRunOf(2, { startedAt: 3 }),
      scoredRunOf(4, { startedAt: 1 }),
      scoredRunOf(4, { startedAt: 2, accuracy: null }),
      scoredRunOf(3, { startedAt: 4 })
    ];
    expect(accuracyTrendOf(runs, 100, 40)).toBe('0,0 50,40 100,20');
    expect(accuracyTrendOf(runs.slice(0, 1), 100, 40)).toBe('');
    expect(trendYOf(0.9, 40)).toBe(8);
    expect(trendYOf(0.2, 40)).toBe(40);
  });

  it('puts a run back as verdicts by bar, and grades each response on the ladder\'s lines', () => {
    const run = scoredRunOf([4, 3, 2, 4, 4, 4, 4, 4, 4, 4, 4, 4]);
    run.attempts[11] = { ...run.attempts[11], verdict: null, reason: 'Stopped before the bar ended.' };
    const review = runReviewOf(run);
    expect(review.verdicts[2]).toEqual({ state: 'done', verdict: verdictWith(4) });
    expect(review.verdicts[16]).toEqual({ state: 'unavailable', reason: 'Stopped before the bar ended.' });
    expect(review.cells.slice(0, 3).map(cell => cell.grade)).toEqual(['good', 'fair', 'poor']);
    expect(review.cells[11]).toEqual({ bar: 16, chordIndex: 3, attempt: 3, grade: 'unavailable', title: 'Attempt 3: Stopped before the bar ended.' });
    expect(review.cells[1].title).toBe('Attempt 2: 75%');
    expect(review.caption).toBe(`${runTimeOf(run.startedAt)} · ${Math.round((run.accuracy ?? 0) * 100)}%`);
    expect(runReviewOf({ ...run, accuracy: null }).caption).toContain('not scored');
  });
});
```

**Step 2: Run it to see it fail**

```powershell
cd client; npx ng test --watch=false --browsers=ChromeHeadless --include="src/app/services/workout-runs/run-history.spec.ts"
```

Expected: compile error - no `run-history`.

**Step 3: Implement**

```typescript
// src/app/services/workout-runs/run-history.ts
import { AttemptVerdict } from '../workout-listen/workout-listener.service';
import { PASS_ACCURACY, PASS_FLOOR, onLadder, runPassesStep } from './workout-ladder';
import { WorkoutRun, rebuildableRun } from './workout-run';

/**
 * What the History view shows of an exercise's runs (W5, design Part 4), and what opening one puts back on the stage.
 * Pure.
 */

/** One run as a line of the history. */
export interface HistoryRow {
  run: WorkoutRun;
  /** When it was played: `2 Dec, 09:14`. */
  when: string;
  /** The key it was played in: `A`. */
  key: string;
  tempo: number;
  /** A tempo between the ladder's steps: kept and scored, but it moves no ladder. */
  offLadder: boolean;
  /** `86%`, `Practised`, `Stopped · 5 of 12 responses`, `Not scored: 2 responses had no verdict`. */
  result: string;
  /** `12 ms late`, `On time`, or ''. */
  timing: string;
  /** It passed its step. */
  passed: boolean;
  /** Its marks can go back on its tab: it was listened to, and the generator has not changed since. */
  openable: boolean;
  /** Why a listened run cannot be opened; null when it can, or was never listened to. */
  note: string | null;
}

/**
 * Built once. `Intl`, not Angular's `DatePipe`: nothing else in the app formats a date, and the pipe would pull its
 * formatting code into the first bundle every page loads.
 */
const WHEN = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** When a run was played, in the viewer's own time zone: `2 Dec, 09:14`. */
export function runTimeOf(startedAt: number): string {
  return WHEN.format(startedAt);
}

/** Within this, either way, a run's mean offset reads as on time. */
const ON_TIME_MS = 10;
/** How many scored runs the trend draws, the latest. */
export const TREND_RUNS = 20;
/**
 * The trend's bottom. Runs worth practising lie between here and 100%, and on a scale from 0 the step between 88% and a
 * pass at 92% would be a pixel or two; anything lower sits on the bottom.
 */
export const TREND_FLOOR = 0.5;

/** An exercise's runs as history lines, newest first. `tonicNames` names the keys as the page does, 0-11. */
export function historyRowsOf(runs: readonly WorkoutRun[], tonicNames: readonly string[]): HistoryRow[] {
  return [...runs]
    .sort((a, b) => b.startedAt - a.startedAt)
    .map(run => {
      const rebuildable = rebuildableRun(run);
      return {
        run,
        when: runTimeOf(run.startedAt),
        key: tonicNames[run.inputs.tonic] ?? `${run.inputs.tonic}`,
        tempo: run.inputs.tempo,
        offLadder: !onLadder(run.inputs.tempo),
        result: resultOf(run),
        timing: timingOf(run.meanOffsetMs),
        passed: runPassesStep(run),
        openable: run.attempts.length > 0 && rebuildable,
        note: run.attempts.length > 0 && !rebuildable ? 'Made by an earlier generator: its tab cannot be rebuilt, so only its numbers are shown.' : null
      };
    });
}

function resultOf(run: WorkoutRun): string {
  const stopped = `${run.responsesBegun} of ${run.responses} responses`;
  if (!run.listened) return run.ended === 'finished' ? 'Practised' : `Practised · stopped, ${stopped}`;
  if (run.accuracy !== null) return `${Math.round(run.accuracy * 100)}%`;
  if (run.ended === 'stopped') return `Stopped · ${stopped}`;
  const unheard = run.responses - run.attempts.filter(attempt => attempt.verdict !== null).length;
  return `Not scored: ${unheard} ${unheard === 1 ? 'response' : 'responses'} had no verdict`;
}

function timingOf(meanOffsetMs: number | null): string {
  if (meanOffsetMs === null) return '';
  if (Math.abs(meanOffsetMs) < ON_TIME_MS) return 'On time';
  return `${Math.abs(meanOffsetMs)} ms ${meanOffsetMs < 0 ? 'early' : 'late'}`;
}

/** Where `accuracy` falls in a trend `height` high: 100% at the top, `TREND_FLOOR` and below at the bottom. */
export function trendYOf(accuracy: number, height: number): number {
  const share = (Math.min(1, Math.max(TREND_FLOOR, accuracy)) - TREND_FLOOR) / (1 - TREND_FLOOR);
  return round(height - share * height);
}

/** The accuracy trend: the latest scored runs, oldest first, as polyline points in a `width` x `height` box. */
export function accuracyTrendOf(runs: readonly WorkoutRun[], width: number, height: number): string {
  const scored = [...runs]
    .filter(run => run.accuracy !== null)
    .sort((a, b) => a.startedAt - b.startedAt)
    .slice(-TREND_RUNS);
  if (scored.length < 2) return '';
  const step = width / (scored.length - 1);
  return scored.map((run, index) => `${round(index * step)},${trendYOf(run.accuracy ?? 0, height)}`).join(' ');
}

function round(value: number): number {
  return Math.round(value * 10) / 10;
}

/** One response on the review's grid. */
export interface ReviewCell {
  bar: number;
  chordIndex: number;
  attempt: number;
  grade: 'good' | 'fair' | 'poor' | 'unavailable';
  /** `Attempt 2: 83%`, or why it has no verdict. */
  title: string;
}

/** A run opened on the stage: its verdicts by view bar, for the stage's marks, and its responses as a grid. */
export interface RunReview {
  run: WorkoutRun;
  /** `2 Dec, 09:14 · 86%`, or `not scored`. */
  caption: string;
  verdicts: Record<number, AttemptVerdict>;
  cells: ReviewCell[];
}

export function runReviewOf(run: WorkoutRun): RunReview {
  const verdicts: Record<number, AttemptVerdict> = {};
  const cells = run.attempts.map(attempt => {
    const verdict = attempt.verdict;
    verdicts[attempt.bar] = verdict ? { state: 'done', verdict } : { state: 'unavailable', reason: attempt.reason ?? 'No verdict.' };
    const grade: ReviewCell['grade'] = !verdict
      ? 'unavailable'
      : verdict.accuracy >= PASS_ACCURACY
        ? 'good'
        : verdict.accuracy >= PASS_FLOOR
          ? 'fair'
          : 'poor';
    const title = verdict ? `Attempt ${attempt.attempt}: ${Math.round(verdict.accuracy * 100)}%` : `Attempt ${attempt.attempt}: ${attempt.reason ?? 'no verdict'}`;
    return { bar: attempt.bar, chordIndex: attempt.chordIndex, attempt: attempt.attempt, grade, title };
  });
  const result = run.accuracy === null ? 'not scored' : `${Math.round(run.accuracy * 100)}%`;
  return { run, caption: `${runTimeOf(run.startedAt)} · ${result}`, verdicts, cells };
}
```

**Step 4: Run it to see it pass** - the same command; 7 specs pass.

**Step 5: Commit**

```powershell
cd client; git add src/app/services/workout-runs/run-history.ts src/app/services/workout-runs/run-history.spec.ts
```

Commit message (never stage `client/yarn.lock`):

```
feat: Show a Mode Workout run as a line of history, a trend and a review

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

---

### Task 6: Open a kept run, and say what a run is played with

`WorkoutService.openRun(inputs, exercise)` puts a run's workout back on screen, on the stage, and refuses - changing
nothing - a mode, tuning or exercise the page no longer offers. `runStart()` is what a run of the exercise on screen is
played with; null for Hear it. `WorkoutPageState.display` gains `'history'`.

**Files:**
- Modify: `client/src/app/services/workout.service.ts`
- Modify: `client/src/app/services/workout-page.ts`
- Test: `client/src/app/services/workout.service.spec.ts`

**Step 1: Write the failing test**

```diff
diff --git a/client/src/app/services/workout.service.spec.ts b/client/src/app/services/workout.service.spec.ts
index eaa5232..8f87587 100644
--- a/client/src/app/services/workout.service.spec.ts
+++ b/client/src/app/services/workout.service.spec.ts
@@ -1,6 +1,7 @@
 import { TestBed } from '@angular/core/testing';
 import { modeWorkoutDataOf } from './mode-workout.data';
 import { WorkoutService } from './workout.service';
+import { runInputsOf } from './workout-runs/workout-runs.spec-helper';
 
 describe('WorkoutService', () => {
   let service: WorkoutService;
@@ -88,6 +89,39 @@ describe('WorkoutService', () => {
     expect(service.advanceAfterFinish()).toBeFalse();
   });
 
+  it('puts a kept run back on screen, on the stage, and refuses one it can no longer show', () => {
+    service.setDisplay('history');
+    const loop = [
+      { degree: 0, alter: 0, quality: null, extent: 3 as const },
+      { degree: 3, alter: 0, quality: null, extent: 7 as const },
+      { degree: 0, alter: 0, quality: null, extent: 3 as const },
+      { degree: 4, alter: 0, quality: null, extent: 3 as const }
+    ];
+    const inputs = runInputsOf({ modeId: 'dorian', tonic: 2, instrument: 'bass', tuningId: 'standard-4', tempo: 90, loop, loopEdited: true });
+    expect(service.openRun(inputs, 4)).toBeTrue();
+    const page = service.getPage();
+    expect(page.state).toEqual(jasmine.objectContaining({ modeId: 'dorian', tonic: 2, instrument: 'bass', tuningId: 'standard-4', tempo: 90, selection: 4, display: 'stage' }));
+    expect(page.loopEdited).toBeTrue();
+    expect(page.loop[1].numeral).toBe('IV7');
+
+    expect(service.openRun(runInputsOf(), 4)).toBeTrue();
+    expect(service.getPage().loopEdited).toBeFalse();
+
+    expect(service.openRun(runInputsOf({ tuningId: 'nope' }), 2)).toBeFalse();
+    expect(service.openRun(runInputsOf({ modeId: 'nope' }), 2)).toBeFalse();
+    expect(service.openRun(runInputsOf(), 11)).toBeFalse();
+    expect(service.getPage().state.selection).toBe(4);
+  });
+
+  it('says what a run of the exercise on screen is played with, and that Hear it makes none', () => {
+    service.select(3);
+    service.setTempo(80);
+    const label = service.getPage().tuning.label;
+    expect(service.runStart()).toEqual({ inputs: runInputsOf({ tempo: 80, tuningLabel: label }), exercise: 3, replaces: null });
+    service.select('hearIt');
+    expect(service.runStart()).toBeNull();
+  });
+
   it('refuses what the page cannot show', () => {
     service.select(11);
     service.setMode('nope');
```

**Step 2: Run it to see it fail**

```powershell
cd client; npx ng test --watch=false --browsers=ChromeHeadless --include="src/app/services/workout.service.spec.ts"
```

Expected: compile errors - `'history'` is not a display, no `openRun`, no `runStart`.

**Step 3: Implement**

```diff
diff --git a/client/src/app/services/workout.service.ts b/client/src/app/services/workout.service.ts
index 38111f2..e9fd69b 100644
--- a/client/src/app/services/workout.service.ts
+++ b/client/src/app/services/workout.service.ts
@@ -1,6 +1,15 @@
 import { Injectable, inject } from '@angular/core';
 import { BehaviorSubject, Observable } from 'rxjs';
-import { HearIt, LoopChord, ModeWorkout, WorkoutExercise, WorkoutInputs, WorkoutInstrument, WorkoutScales } from '../models/mode-workout.model';
+import {
+  HearIt,
+  LoopChord,
+  MODE_WORKOUT_GENERATOR_VERSION,
+  ModeWorkout,
+  WorkoutExercise,
+  WorkoutInputs,
+  WorkoutInstrument,
+  WorkoutScales
+} from '../models/mode-workout.model';
 import { hearIt, modeWorkout } from './mode-workout';
 import { modeWorkoutDataOf, sameLoopChord } from './mode-workout.data';
 import { MusicTheoryService } from './music-theory.service';
@@ -16,6 +25,7 @@ import {
   workoutModeOptionsOf,
   workoutTempoOf
 } from './workout-page';
+import { RunInputs, RunStart } from './workout-runs/workout-run';
 import { workoutScalesOf } from './workout-scales';
 import { WorkoutTuning, workoutTuningsOf } from './workout-tunings';
 import { WorkoutView, exerciseViewOf, hearItViewOf } from './workout-views';
@@ -135,6 +145,51 @@ export class WorkoutService {
     this.update({ display });
   }
 
+  /**
+   * Puts a kept run's workout back on screen, on the stage - its mode, key, instrument, tuning, tempo, loop and
+   * exercise - so its marks can go back on its tab. False, changing nothing, when the page no longer offers its mode or
+   * tuning.
+   */
+  openRun(inputs: RunInputs, exercise: number): boolean {
+    const tunings = this.tuningsByInstrument[inputs.instrument];
+    if (!modeWorkoutDataOf(inputs.modeId) || !tunings?.some(tuning => tuning.id === inputs.tuningId)) return false;
+    if (!Number.isInteger(exercise) || exercise < 1 || exercise > LAST_EXERCISE) return false;
+    this.update({
+      modeId: inputs.modeId,
+      tonic: inputs.tonic,
+      instrument: inputs.instrument,
+      tuningId: inputs.tuningId,
+      tempo: workoutTempoOf(inputs.tempo),
+      loop: inputs.loopEdited ? inputs.loop.map(chord => ({ ...chord })) : null,
+      selection: exercise,
+      display: 'stage'
+    });
+    return true;
+  }
+
+  /** What a run of the exercise on screen is played with (W5); null for Hear it, or a workout that could not be built. */
+  runStart(): RunStart | null {
+    const page = this.getPage();
+    const { state } = page;
+    const exercise = page.exercises.find(candidate => candidate.number === state.selection);
+    if (!exercise) return null;
+    return {
+      inputs: {
+        modeId: state.modeId,
+        tonic: state.tonic,
+        instrument: state.instrument,
+        tuningId: page.tuning.id,
+        tuningLabel: page.tuning.label,
+        tempo: state.tempo,
+        loop: this.effectiveLoop().map(chord => ({ ...chord })),
+        loopEdited: page.loopEdited,
+        generatorVersion: MODE_WORKOUT_GENERATOR_VERSION
+      },
+      exercise: exercise.number,
+      replaces: exercise.replaces
+    };
+  }
+
   /**
    * The player reached the end of what is on screen. Running all ten, puts the next exercise on screen and answers
    * true - play it; otherwise, and after the tenth, false.
```

```diff
diff --git a/client/src/app/services/workout-page.ts b/client/src/app/services/workout-page.ts
index ce6dae6..b6088aa 100644
--- a/client/src/app/services/workout-page.ts
+++ b/client/src/app/services/workout-page.ts
@@ -29,8 +29,11 @@ export interface WorkoutPageState {
   /** Play the exercise once, loop it, or run on through all ten. */
   playMode: 'once' | 'loop' | 'all';
   metronome: boolean;
-  /** The stage - one big bar at a time, as the video draws it - or the whole exercise as scrolling tab. */
-  display: 'stage' | 'tab';
+  /**
+   * The stage - one big bar at a time, as the video draws it - the whole exercise as scrolling tab, or the exercise's
+   * history of runs.
+   */
+  display: 'stage' | 'tab' | 'history';
 }
 
 /** A Lydian in A on standard guitar, the workout the page was designed around, at the tempo ladder's first step. */
```

**Step 4: Run it to see it pass** - the same command; 11 specs pass.

**Step 5: Commit**

```powershell
cd client; git add src/app/services/workout.service.ts src/app/services/workout-page.ts src/app/services/workout.service.spec.ts
```

Commit message (never stage `client/yarn.lock`):

```
feat: Open a kept Mode Workout run, and say what a run is played with

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

---

### Task 7: Show a chosen bar on the stage while stopped

`showBar`: while the player is stopped, the stage shows this bar - with its marks - in place of the last one
played. Playing follows the player as before; clearing it goes back to what was held.

**Files:**
- Modify: `client/src/app/components/workout/workout-stage/workout-stage.component.ts`
- Test: `client/src/app/components/workout/workout-stage/workout-stage.component.spec.ts`

**Step 1: Write the failing test**

```diff
diff --git a/client/src/app/components/workout/workout-stage/workout-stage.component.spec.ts b/client/src/app/components/workout/workout-stage/workout-stage.component.spec.ts
index ddf9a05..a77e795 100644
--- a/client/src/app/components/workout/workout-stage/workout-stage.component.spec.ts
+++ b/client/src/app/components/workout/workout-stage/workout-stage.component.spec.ts
@@ -4,6 +4,7 @@ import { modeWorkout } from '../../../services/mode-workout';
 import { workoutInputsOf, workoutScalesOf } from '../../../services/mode-workout.spec-helper';
 import { PlaybackClock, stageOf } from '../../../services/workout-stage';
 import { exerciseViewOf } from '../../../services/workout-views';
+import { verdictWith } from '../../../services/workout-runs/workout-runs.spec-helper';
 import { WorkoutStageComponent } from './workout-stage.component';
 
 describe('WorkoutStageComponent', () => {
@@ -159,6 +160,33 @@ describe('WorkoutStageComponent', () => {
     });
   });
 
+  describe('a kept run under review (W5)', () => {
+    const now = (timeMs: number, playing: boolean): PlaybackClock => ({ timeMs, playing, stampMs: performance.now() });
+
+    beforeEach(() => {
+      fixture.componentRef.setInput('listening', true);
+      fixture.componentRef.setInput('verdicts', { 7: { state: 'done', verdict: verdictWith(3) } });
+      fixture.componentRef.setInput('showBar', 7);
+      fixture.detectChanges();
+    });
+
+    it('shows the bar asked for while stopped, with its marks', () => {
+      expect(component.shown.chord).toBe('B Maj');
+      expect(component.shown.turn?.attempt).toBe(2);
+      expect(component.dots).toEqual(['right', 'right', 'right', 'missed']);
+      expect(component.verdictLine).toBe('Attempt 2: 3 of 4 right');
+    });
+
+    it('follows the player once it plays, and goes back to what was played when the review ends', () => {
+      clock.next(now(9_000, true));
+      expect(component.shown.turn?.attempt).toBe(1);
+      clock.next(now(0, false));
+      fixture.componentRef.setInput('showBar', null);
+      fixture.detectChanges();
+      expect(component.shown.turn?.attempt).toBe(1);
+    });
+  });
+
   it('asks for the segment clicked', () => {
     const picked: (number | 'hearIt')[] = [];
     component.selected.subscribe(selection => picked.push(selection));
```

**Step 2: Run it to see it fail**

```powershell
cd client; npx ng test --watch=false --browsers=ChromeHeadless --include="src/app/components/workout/workout-stage/workout-stage.component.spec.ts"
```

Expected: the two new specs fail - `showBar` is not an input of the stage.

**Step 3: Implement**

```diff
diff --git a/client/src/app/components/workout/workout-stage/workout-stage.component.ts b/client/src/app/components/workout/workout-stage/workout-stage.component.ts
index f3ab931..11b52d2 100644
--- a/client/src/app/components/workout/workout-stage/workout-stage.component.ts
+++ b/client/src/app/components/workout/workout-stage/workout-stage.component.ts
@@ -127,6 +127,8 @@ export class WorkoutStageComponent implements OnChanges, OnDestroy {
   @Input() listening = false;
   @Input() live: Readonly<Record<number, LiveMarks>> = {};
   @Input() verdicts: Readonly<Record<number, AttemptVerdict>> = {};
+  /** A bar to show while stopped, in place of the last one played: a kept run's response, under review (W5). */
+  @Input() showBar: number | null = null;
 
   /** A segment of the strip clicked: an exercise's number, or Hear it. */
   @Output() readonly selected = new EventEmitter<number | 'hearIt'>();
@@ -169,9 +171,10 @@ export class WorkoutStageComponent implements OnChanges, OnDestroy {
       this.shownBar = -1;
       if (changes['stage']) this.heldBar = null;
       this.follow();
-    } else if (changes['live'] || changes['verdicts'] || changes['listening']) {
-      this.refreshMarks();
+    } else if (changes['showBar']) {
+      this.follow();
     }
+    if (changes['live'] || changes['verdicts'] || changes['listening']) this.refreshMarks();
   }
 
   ngOnDestroy(): void {
@@ -225,6 +228,8 @@ export class WorkoutStageComponent implements OnChanges, OnDestroy {
     let bar = position?.bar ?? 0;
     if (this.latest.playing) {
       if (bar > 0) this.heldBar = bar;
+    } else if (this.showBar !== null) {
+      bar = this.showBar;
     } else if (bar === 0) {
       // Stopped: the bar last played, or before any, the lead-in, waiting.
       bar = this.heldBar ?? 0;
```

**Step 4: Run it to see it pass** - the same command; 15 specs pass (13 before).

**Step 5: Commit**

```powershell
cd client; git add src/app/components/workout/workout-stage/workout-stage.component.ts src/app/components/workout/workout-stage/workout-stage.component.spec.ts
```

Commit message (never stage `client/yarn.lock`):

```
feat: Show a chosen bar on the Mode Workout stage while stopped

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

---

### Task 8: Draw an exercise's history

`WorkoutHistoryComponent`, presentational: the header (the exercise, its ladder, runs and minutes played), the
trend with the 90% line dashed, the table, and the two Clear buttons. It asks the page to open a run - only one that
can be - and to clear; the page asks first.

**Files:**
- Create: `client/src/app/components/workout/workout-history/workout-history.component.ts`
- Create: `client/src/app/components/workout/workout-history/workout-history.component.html`
- Create: `client/src/app/components/workout/workout-history/workout-history.component.scss`
- Test: `client/src/app/components/workout/workout-history/workout-history.component.spec.ts`

**Step 1: Write the failing test**

```typescript
// src/app/components/workout/workout-history/workout-history.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MODE_WORKOUT_GENERATOR_VERSION } from '../../../models/mode-workout.model';
import { WorkoutRun } from '../../../services/workout-runs/workout-run';
import { runInputsOf, scoredRunOf } from '../../../services/workout-runs/workout-runs.spec-helper';
import { WorkoutHistoryComponent } from './workout-history.component';

describe('WorkoutHistoryComponent', () => {
  const names = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
  let fixture: ComponentFixture<WorkoutHistoryComponent>;
  let component: WorkoutHistoryComponent;

  const show = (runs: WorkoutRun[]): void => {
    fixture.componentRef.setInput('runs', runs);
    fixture.componentRef.setInput('ladder', { passed: 80, next: 90 });
    fixture.componentRef.setInput('caption', 'Exercise 1 · Step into ♯4');
    fixture.componentRef.setInput('tonicNames', names);
    fixture.detectChanges();
  };

  beforeEach(() => {
    fixture = TestBed.createComponent(WorkoutHistoryComponent);
    component = fixture.componentInstance;
  });

  it('lists the runs newest first, with the time played - practised runs too - and a trend once two are scored', () => {
    show([
      scoredRunOf(4, { startedAt: 1, playedSec: 60 }),
      scoredRunOf(3, { startedAt: 2, playedSec: 60 }),
      scoredRunOf(4, { startedAt: 3, playedSec: 60, listened: false, attempts: [], accuracy: null })
    ]);
    expect(component.rows.map(row => row.result)).toEqual(['Practised', '75%', '100%']);
    expect(component.minutes).toBe(3);
    expect(component.trend).not.toBe('');
  });

  it('asks the page to open only a run whose marks can go back on its tab', () => {
    const opened: WorkoutRun[] = [];
    component.opened.subscribe(run => opened.push(run));
    const current = scoredRunOf(4, { startedAt: 2 });
    const earlier = scoredRunOf(4, { startedAt: 1, inputs: runInputsOf({ generatorVersion: MODE_WORKOUT_GENERATOR_VERSION - 1 }) });
    show([current, earlier]);
    component.rows.forEach(row => component.open(row));
    expect(opened).toEqual([current]);
  });

  it('asks the page to clear this exercise, or all ten', () => {
    const cleared: string[] = [];
    component.cleared.subscribe(scope => cleared.push(scope));
    show([]);
    component.clear('exercise');
    component.clear('all');
    expect(cleared).toEqual(['exercise', 'all']);
  });
});
```

**Step 2: Run it to see it fail**

```powershell
cd client; npx ng test --watch=false --browsers=ChromeHeadless --include="src/app/components/workout/workout-history/workout-history.component.spec.ts"
```

Expected: compile error - no `workout-history.component`.

**Step 3: Implement**

```typescript
// src/app/components/workout/workout-history/workout-history.component.ts
import { ChangeDetectionStrategy, Component, EventEmitter, Input, OnChanges, Output } from '@angular/core';
import { ExerciseLadder, PASS_ACCURACY } from '../../../services/workout-runs/workout-ladder';
import { WorkoutRun } from '../../../services/workout-runs/workout-run';
import { HistoryRow, accuracyTrendOf, historyRowsOf, trendYOf } from '../../../services/workout-runs/run-history';

/** The trend's box, in its own units. */
const TREND = { width: 240, height: 48 } as const;

/**
 * An exercise's history (W5, design Part 4): its ladder, an accuracy trend, and every run kept - tempo, result and
 * timing - newest first. A listened run opens on the stage with its marks; Clear asks the page, which asks first.
 *
 * Presentational: the page hands it the exercise's runs and ladder, and is told what was asked for.
 */
@Component({
  selector: 'app-workout-history',
  standalone: true,
  templateUrl: './workout-history.component.html',
  styleUrls: ['./workout-history.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class WorkoutHistoryComponent implements OnChanges {
  /** The exercise's runs; the order does not matter. */
  @Input() runs: readonly WorkoutRun[] = [];
  @Input() ladder: ExerciseLadder | null = null;
  /** `Exercise 3 · Triad over I`. */
  @Input() caption = '';
  /** The page's names for the twelve keys. */
  @Input() tonicNames: readonly string[] = [];
  @Input() loading = false;

  @Output() readonly opened = new EventEmitter<WorkoutRun>();
  /** Clear this exercise's history, or all ten's. */
  @Output() readonly cleared = new EventEmitter<'exercise' | 'all'>();

  readonly trendBox = TREND;
  /** Where 90% - a pass - falls in the trend. */
  readonly passY = trendYOf(PASS_ACCURACY, TREND.height);
  rows: HistoryRow[] = [];
  trend = '';
  /** Time played, in minutes, every run counted - practised ones too. */
  minutes = 0;

  ngOnChanges(): void {
    this.rows = historyRowsOf(this.runs, this.tonicNames);
    this.trend = accuracyTrendOf(this.runs, TREND.width, TREND.height);
    this.minutes = Math.round(this.runs.reduce((sum, run) => sum + run.playedSec, 0) / 60);
  }

  open(row: HistoryRow): void {
    if (row.openable) this.opened.emit(row.run);
  }

  clear(scope: 'exercise' | 'all'): void {
    this.cleared.emit(scope);
  }
}
```

```html
<!-- src/app/components/workout/workout-history/workout-history.component.html -->
<section class="history" aria-label="History">
  <header>
    <span class="caption">{{ caption }} · History</span>
    @if (ladder) {
      <span class="ladder">
        @if (ladder.passed !== null) {
          Passed <strong>✓{{ ladder.passed }}</strong> ·
        }
        next step <strong>♩ = {{ ladder.next }}</strong>
      </span>
    }
    <span class="total">{{ rows.length }} {{ rows.length === 1 ? 'run' : 'runs' }} · {{ minutes }} min played</span>
  </header>

  @if (trend) {
    <svg class="trend" [attr.viewBox]="'0 0 ' + trendBox.width + ' ' + trendBox.height" preserveAspectRatio="none" role="img" aria-label="Accuracy, latest scored runs">
      <line class="pass" x1="0" [attr.x2]="trendBox.width" [attr.y1]="passY" [attr.y2]="passY" />
      <polyline [attr.points]="trend" />
    </svg>
  }

  @if (loading) {
    <p class="empty">Reading the history…</p>
  } @else if (rows.length === 0) {
    <p class="empty">No runs of this exercise yet. Every run is kept; with Listen on, each is scored.</p>
  } @else {
    <table>
      <thead>
        <tr>
          <th>When</th>
          <th>Key</th>
          <th>♩</th>
          <th>Result</th>
          <th>Timing</th>
          <th><span class="hidden">Open</span></th>
        </tr>
      </thead>
      <tbody>
        @for (row of rows; track row.run.id) {
          <tr [class.passed]="row.passed">
            <td>{{ row.when }}</td>
            <td>{{ row.key }}</td>
            <td [title]="row.offLadder ? 'Between the ladder\'s steps: kept, but it moves no ladder' : ''">
              {{ row.tempo }}{{ row.offLadder ? '*' : '' }}
            </td>
            <td>
              {{ row.result }}
              @if (row.passed) {
                <span class="tick" title="Passed its step">✓</span>
              }
            </td>
            <td>{{ row.timing }}</td>
            <td>
              @if (row.openable) {
                <button type="button" (click)="open(row)">Open</button>
              } @else if (row.note) {
                <span class="note" [title]="row.note">numbers only</span>
              }
            </td>
          </tr>
        }
      </tbody>
    </table>
  }

  <footer>
    <button type="button" [disabled]="rows.length === 0" (click)="clear('exercise')">Clear this exercise's history</button>
    <button type="button" (click)="clear('all')">Clear all ten</button>
  </footer>
</section>
```

```scss
// src/app/components/workout/workout-history/workout-history.component.scss
// An exercise's history, on the page's dark surface: flat, the ladder's step and a pass in the stage's green.
:host {
  display: block;
  --history-pass: #27ae60;
}

.history {
  display: grid;
  gap: 0.75rem;
}

header {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.4rem 1.5rem;
  padding: 0.45rem 0.8rem;
  border-radius: 6px;
  background: var(--workout-raised, #34495e);

  .caption {
    flex: 1;
    font-weight: 600;
  }

  .ladder,
  .total {
    color: var(--workout-muted, #adbcc8);

    strong {
      color: var(--workout-ink, #ecf0f1);
    }
  }
}

.trend {
  width: 100%;
  max-width: 30rem;
  height: 3rem;
  // A run at 100% lies on the top edge: its stroke is drawn whole.
  overflow: visible;

  .pass {
    stroke: var(--history-pass);
    stroke-dasharray: 4 4;
    stroke-width: 1;
    vector-effect: non-scaling-stroke;
  }

  polyline {
    fill: none;
    stroke: var(--workout-current, #3498db);
    stroke-width: 2;
    vector-effect: non-scaling-stroke;
  }
}

.empty {
  margin: 0;
  color: var(--workout-muted, #adbcc8);
}

table {
  border-collapse: collapse;
  width: 100%;

  th,
  td {
    padding: 0.3rem 0.6rem;
    text-align: left;
    border-bottom: 1px solid var(--workout-line, #46617c);
  }

  th {
    font-weight: 600;
    color: var(--workout-muted, #adbcc8);
  }

  tr.passed .tick {
    color: var(--history-pass);
    font-weight: 700;
  }

  .note {
    color: var(--workout-muted, #adbcc8);
    font-size: 0.85rem;
  }

  .hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
  }
}

footer {
  display: flex;
  gap: 0.5rem;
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
    border-color: var(--workout-line, #46617c);
  }

  &:disabled {
    opacity: 0.45;
    cursor: default;
  }
}
```

**Step 4: Run it to see it pass** - the same command; 3 specs pass.

**Step 5: Commit**

```powershell
cd client; git add src/app/components/workout/workout-history/workout-history.component.ts src/app/components/workout/workout-history/workout-history.component.html src/app/components/workout/workout-history/workout-history.component.scss src/app/components/workout/workout-history/workout-history.component.spec.ts
```

Commit message (never stage `client/yarn.lock`):

```
feat: Draw a Mode Workout exercise's history - its ladder, a trend and every run

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

---

### Task 9: Put history and the ladder on the page

The page records each pass as a run, shows the ladder (`✓100` in the list, **Ladder ♩ 110**, "between ladder
steps"), adds History to the displays, opens a run into a review on the stage, and asks before clearing. Its spec gets a
database of its own. The score stays offstage for History as for the stage.

**Files:**
- Modify: `client/src/app/components/workout/workout.component.ts`
- Modify: `client/src/app/components/workout/workout.component.html`
- Modify: `client/src/app/components/workout/workout.component.scss`
- Test: `client/src/app/components/workout/workout.component.spec.ts`

**Step 1: Write the failing test**

```diff
diff --git a/client/src/app/components/workout/workout.component.spec.ts b/client/src/app/components/workout/workout.component.spec.ts
index 2cb9962..c12c369 100644
--- a/client/src/app/components/workout/workout.component.spec.ts
+++ b/client/src/app/components/workout/workout.component.spec.ts
@@ -1,14 +1,17 @@
 import { Component, EventEmitter, Input, Output } from '@angular/core';
 import { ComponentFixture, TestBed } from '@angular/core/testing';
-import { BehaviorSubject } from 'rxjs';
+import { BehaviorSubject, filter, firstValueFrom } from 'rxjs';
 import { Router, provideRouter } from '@angular/router';
 import { ComposerService } from '../../services/composer.service';
 import { WorkoutListenerService } from '../../services/workout-listen/workout-listener.service';
+import { WORKOUT_RUNS_DB, WorkoutRunsService } from '../../services/workout-runs/workout-runs.service';
+import { runInputsOf, scoredRunOf } from '../../services/workout-runs/workout-runs.spec-helper';
 import { PlaybackClock } from '../../services/workout-stage';
 import { WorkoutView } from '../../services/workout-views';
 import { WorkoutService } from '../../services/workout.service';
 import { WorkoutComponent } from './workout.component';
 import { PlayedBeat, WorkoutScoreComponent } from './workout-score/workout-score.component';
+import { WorkoutStageComponent } from './workout-stage/workout-stage.component';
 
 /** The score without alphaTab: it counts what the page asks of it. */
 @Component({ selector: 'app-workout-score', standalone: true, template: '' })
@@ -40,9 +43,15 @@ describe('WorkoutComponent', () => {
   let fixture: ComponentFixture<WorkoutComponent>;
   let workout: WorkoutService;
   let score: StubScoreComponent;
+  /** The runs are kept in a database of the spec's own, deleted after it. */
+  let dbName: string;
 
   beforeEach(async () => {
-    await TestBed.configureTestingModule({ imports: [WorkoutComponent], providers: [provideRouter([])] })
+    dbName = `workout-page-spec-${Math.random().toString(36).slice(2)}`;
+    await TestBed.configureTestingModule({
+      imports: [WorkoutComponent],
+      providers: [provideRouter([]), { provide: WORKOUT_RUNS_DB, useValue: dbName }]
+    })
       .overrideComponent(WorkoutComponent, { remove: { imports: [WorkoutScoreComponent] }, add: { imports: [StubScoreComponent] } })
       .compileComponents();
     workout = TestBed.inject(WorkoutService);
@@ -51,6 +60,15 @@ describe('WorkoutComponent', () => {
     score = fixture.debugElement.query(debug => debug.componentInstance instanceof StubScoreComponent).componentInstance;
   });
 
+  afterEach(async () => {
+    fixture.destroy();
+    TestBed.resetTestingModule();
+    await new Promise<void>(resolve => {
+      const request = indexedDB.deleteDatabase(dbName);
+      request.onsuccess = request.onerror = request.onblocked = () => resolve();
+    });
+  });
+
   function press(target: EventTarget): KeyboardEvent {
     const event = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true });
     target.dispatchEvent(event);
@@ -156,6 +174,21 @@ describe('WorkoutComponent', () => {
       expect(listenTo.calls.mostRecent().args[0]).toEqual([]);
     });
 
+    it('keeps each pass of the exercise as a run - practised, with listening off', () => {
+      const runs = TestBed.inject(WorkoutRunsService);
+      const record = spyOn(runs, 'record').and.resolveTo();
+      // 60 BPM: the first response, bar 2, begins at 8 s. Played into it, then stopped - which puts the player back.
+      score.clock$.next({ timeMs: 0, playing: true, stampMs: performance.now() });
+      score.clock$.next({ timeMs: 9_000, playing: true, stampMs: performance.now() });
+      score.clock$.next({ timeMs: 0, playing: true, stampMs: performance.now() });
+      score.clock$.next({ timeMs: 0, playing: false, stampMs: performance.now() });
+      expect(record).toHaveBeenCalledTimes(1);
+      expect(record.calls.mostRecent().args[0]).toEqual(
+        jasmine.objectContaining({ exercise: 1, listened: false, ended: 'stopped', responsesBegun: 1, accuracy: null })
+      );
+      expect(record.calls.mostRecent().args[0].inputs).toEqual(jasmine.objectContaining({ modeId: 'lydian', tonic: 9, tempo: 60 }));
+    });
+
     it('plays the calibration through the score in place of the exercise, and hands back when it ends', () => {
       const begin = spyOn(listener, 'beginCalibration');
       const finish = spyOn(listener, 'finishCalibration').and.resolveTo();
@@ -175,4 +208,76 @@ describe('WorkoutComponent', () => {
       expect(workout.getPage().state.selection).toBe(1);
     });
   });
+
+  describe('history and the tempo ladder (W5)', () => {
+    let runs: WorkoutRunsService;
+
+    beforeEach(async () => {
+      runs = TestBed.inject(WorkoutRunsService);
+      await firstValueFrom(runs.progress$.pipe(filter(progress => progress.modeId === 'lydian' && !progress.loading)));
+    });
+
+    const stage = (): WorkoutStageComponent =>
+      fixture.debugElement.query(debug => debug.componentInstance instanceof WorkoutStageComponent).componentInstance;
+
+    it('marks the step each exercise has passed, and offers the next - setting the tempo only when asked', async () => {
+      await runs.record(scoredRunOf(4, { inputs: runInputsOf({ tempo: 60 }) }));
+      fixture.detectChanges();
+      const element: HTMLElement = fixture.nativeElement;
+      expect(element.querySelector('.exercises .passed')?.textContent?.trim()).toBe('✓60');
+      const ladder = element.querySelector<HTMLButtonElement>('button.ladder');
+      expect(ladder?.textContent?.trim()).toBe('Ladder ♩ 70');
+      expect(workout.getPage().state.tempo).toBe(60);
+      ladder?.click();
+      expect(workout.getPage().state.tempo).toBe(70);
+    });
+
+    it('says when the tempo is between the ladder\'s steps', () => {
+      workout.setTempo(95);
+      fixture.detectChanges();
+      expect(fixture.nativeElement.querySelector('.off-ladder')).not.toBeNull();
+    });
+
+    it("shows the exercise's history in place of the stage, with the score still offstage", () => {
+      workout.setDisplay('history');
+      fixture.detectChanges();
+      expect(fixture.nativeElement.querySelector('app-workout-history')).not.toBeNull();
+      expect(fixture.nativeElement.querySelector('app-workout-stage')).toBeNull();
+      expect(score.offstage).toBeTrue();
+    });
+
+    it('opens a kept run on the stage with its marks, response by response, until Play', () => {
+      workout.setDisplay('history');
+      const run = scoredRunOf(3, { exercise: 3, inputs: runInputsOf({ tonic: 2, tempo: 80 }) });
+      fixture.componentInstance.openRun(run);
+      fixture.detectChanges();
+      expect(workout.getPage().state).toEqual(jasmine.objectContaining({ tonic: 2, tempo: 80, selection: 3, display: 'stage' }));
+      expect(stage().showBar).toBe(2);
+      expect(stage().listening).toBeTrue();
+      expect(stage().verdicts[16]).toEqual({ state: 'done', verdict: run.attempts[11].verdict ?? jasmine.anything() });
+
+      fixture.componentInstance.reviewBar(7);
+      fixture.detectChanges();
+      expect(stage().showBar).toBe(7);
+
+      score.playingChange.emit(true);
+      fixture.detectChanges();
+      expect(fixture.componentInstance.review).toBeNull();
+      expect(stage().showBar).toBeNull();
+    });
+
+    it('asks before clearing, says it cannot be undone, and clears nothing when told no', () => {
+      const confirm = spyOn(window, 'confirm').and.returnValue(false);
+      const clear = spyOn(runs, 'clear').and.resolveTo();
+      workout.select(2);
+      fixture.componentInstance.clearHistory('exercise');
+      expect(confirm.calls.mostRecent().args[0]).toContain('cannot be undone');
+      expect(clear).not.toHaveBeenCalled();
+      confirm.and.returnValue(true);
+      fixture.componentInstance.clearHistory('exercise');
+      expect(clear).toHaveBeenCalledWith(2);
+      fixture.componentInstance.clearHistory('all');
+      expect(clear).toHaveBeenCalledWith(null);
+    });
+  });
 });
```

**Step 2: Run it to see it fail**

```powershell
cd client; npx ng test --watch=false --browsers=ChromeHeadless --include="src/app/components/workout/workout.component.spec.ts"
```

Expected: compile errors - no `openRun`, `reviewBar` or `review` on the page.

**Step 3: Implement**

```diff
diff --git a/client/src/app/components/workout/workout.component.ts b/client/src/app/components/workout/workout.component.ts
index e4e73ae..e637092 100644
--- a/client/src/app/components/workout/workout.component.ts
+++ b/client/src/app/components/workout/workout.component.ts
@@ -17,12 +17,17 @@ import { ComposerService } from '../../services/composer.service';
 import { sameLoopChord } from '../../services/mode-workout.data';
 import { WORKOUT_TEMPO_RANGE, WorkoutPageState } from '../../services/workout-page';
 import { CalibrationPlan, calibrationPlanOf } from '../../services/workout-listen/calibration-view';
-import { listenBarsOf } from '../../services/workout-listen/listen-bars';
+import { ListenBar, listenBarsOf } from '../../services/workout-listen/listen-bars';
 import { ListenState, WorkoutListenerService } from '../../services/workout-listen/workout-listener.service';
+import { RunReview, runReviewOf } from '../../services/workout-runs/run-history';
+import { ExerciseLadder, onLadder } from '../../services/workout-runs/workout-ladder';
+import { RunStart, WorkoutRun, workoutRunOf } from '../../services/workout-runs/workout-run';
+import { WorkoutProgress, WorkoutRunsService } from '../../services/workout-runs/workout-runs.service';
 import { Stage, stageOf, stagePositionOf } from '../../services/workout-stage';
 import { WorkoutView } from '../../services/workout-views';
 import { NeckDot, neckDotsOf } from '../../services/workout-views';
 import { WorkoutPage, WorkoutService } from '../../services/workout.service';
+import { WorkoutHistoryComponent } from './workout-history/workout-history.component';
 import { WorkoutNeckComponent } from './workout-neck/workout-neck.component';
 import { PlayedBeat, WorkoutScoreComponent } from './workout-score/workout-score.component';
 import { WorkoutStageComponent } from './workout-stage/workout-stage.component';
@@ -53,13 +58,16 @@ interface NeckState {
  * and the neck lighting each note. Space plays and pauses. Open in Composer hands the exercise on screen over as a new
  * composition.
  *
+ * Every pass of an exercise is kept as a run (W5): the listener reports it once its verdicts are in, and
+ * `WorkoutRunsService` keeps it and derives the history and the tempo ladder shown here.
+ *
  * Everything chosen lives in `WorkoutService`. What is held here is only what is on screen this moment: which loop
- * chip's picker is open, whether the player is playing, and the neck.
+ * chip's picker is open, whether the player is playing, the neck, and a run under review.
  */
 @Component({
   selector: 'app-workout',
   standalone: true,
-  imports: [DecimalPipe, WorkoutScoreComponent, WorkoutNeckComponent, WorkoutStageComponent],
+  imports: [DecimalPipe, WorkoutScoreComponent, WorkoutNeckComponent, WorkoutStageComponent, WorkoutHistoryComponent],
   templateUrl: './workout.component.html',
   styleUrls: ['./workout.component.scss'],
   changeDetection: ChangeDetectionStrategy.OnPush,
@@ -71,6 +79,7 @@ export class WorkoutComponent implements OnInit, AfterViewInit, OnDestroy {
 
   readonly workout = inject(WorkoutService);
   readonly listener = inject(WorkoutListenerService);
+  readonly runs = inject(WorkoutRunsService);
   private readonly composer = inject(ComposerService);
   private readonly router = inject(Router);
   private readonly changes = inject(ChangeDetectorRef);
@@ -83,7 +92,8 @@ export class WorkoutComponent implements OnInit, AfterViewInit, OnDestroy {
   ];
   readonly displays: readonly { id: WorkoutPageState['display']; name: string }[] = [
     { id: 'stage', name: 'Stage' },
-    { id: 'tab', name: 'Tab' }
+    { id: 'tab', name: 'Tab' },
+    { id: 'history', name: 'History' }
   ];
   readonly playModes: readonly { id: WorkoutPageState['playMode']; name: string }[] = [
     { id: 'once', name: 'Once' },
@@ -109,6 +119,14 @@ export class WorkoutComponent implements OnInit, AfterViewInit, OnDestroy {
   calibrationStep = 0;
   /** Listening was asked for and the headphones notice has not been answered. */
   askingHeadphones = false;
+  progress: WorkoutProgress = this.runs.snapshot;
+  /** A kept run opened on the stage, and which of its responses is shown; null when none is. */
+  review: (RunReview & { bar: number }) | null = null;
+  /**
+   * What each exercise listened to was played with, by the bars handed to the listener: a pass is reported once its
+   * verdicts are in, by which time the page may be on another exercise.
+   */
+  private readonly runStarts = new WeakMap<readonly ListenBar[], RunStart>();
 
   ngOnInit(): void {
     this.workout.page$.pipe(takeUntil(this.destroy$)).subscribe(page => {
@@ -116,11 +134,25 @@ export class WorkoutComponent implements OnInit, AfterViewInit, OnDestroy {
       const chordNames = page.loop.map(chip => chip.name);
       if (viewChanged || !this.stage || chordNames.join('|') !== this.chordNames.join('|') || page.state.tempo !== this.page.state.tempo) {
         this.stage = page.view ? stageOf(page.view, chordNames) : null;
-        this.listener.listenTo(this.stage ? listenBarsOf(this.stage, page.state.tempo) : []);
+        const bars = this.stage ? listenBarsOf(this.stage, page.state.tempo) : [];
+        const start = this.workout.runStart();
+        if (start) this.runStarts.set(bars, start);
+        this.listener.listenTo(bars);
+        this.review = null;
       }
       this.page = page;
       this.chordNames = chordNames;
       if (viewChanged) this.showNeckAt(null);
+      void this.runs.show(page.state.modeId, page.state.instrument);
+      this.changes.markForCheck();
+    });
+    this.listener.passes$.pipe(takeUntil(this.destroy$)).subscribe(pass => {
+      const start = this.runStarts.get(pass.bars);
+      const run = start ? workoutRunOf(start, pass, crypto.randomUUID()) : null;
+      if (run) void this.runs.record(run);
+    });
+    this.runs.progress$.pipe(takeUntil(this.destroy$)).subscribe(progress => {
+      this.progress = progress;
       this.changes.markForCheck();
     });
     this.listener.state$.pipe(takeUntil(this.destroy$)).subscribe(listen => {
@@ -144,6 +176,8 @@ export class WorkoutComponent implements OnInit, AfterViewInit, OnDestroy {
   }
 
   ngOnDestroy(): void {
+    // The pass being played is kept as the page is left, while the page still hears it.
+    this.listener.flushPasses();
     this.destroy$.next();
     this.destroy$.complete();
   }
@@ -271,9 +305,62 @@ export class WorkoutComponent implements OnInit, AfterViewInit, OnDestroy {
 
   onPlayingChange(playing: boolean): void {
     this.playing = playing;
+    if (playing) this.review = null;
+    this.changes.markForCheck();
+  }
+
+  /** The ladder of the exercise on screen; null for Hear it. */
+  get ladder(): ExerciseLadder | null {
+    const selection = this.page.state.selection;
+    return selection === 'hearIt' ? null : (this.progress.ladders[selection] ?? null);
+  }
+
+  /** The tempo is between the ladder's steps: a run is kept and scored, but moves no ladder. */
+  get offLadder(): boolean {
+    return !onLadder(this.page.state.tempo);
+  }
+
+  /** The runs of the exercise on screen. */
+  get exerciseRuns(): WorkoutRun[] {
+    const selection = this.page.state.selection;
+    return this.progress.runs.filter(run => run.exercise === selection);
+  }
+
+  get historyCaption(): string {
+    const exercise = this.page.exercises.find(candidate => candidate.number === this.page.state.selection);
+    return exercise ? `Exercise ${exercise.number} · ${exercise.title}` : '';
+  }
+
+  /** Puts a kept run's workout back on the stage, with its first response's marks. */
+  openRun(run: WorkoutRun): void {
+    this.score?.stop();
+    if (!this.workout.openRun(run.inputs, run.exercise)) return;
+    this.review = { ...runReviewOf(run), bar: run.attempts[0]?.bar ?? 0 };
     this.changes.markForCheck();
   }
 
+  reviewBar(bar: number): void {
+    if (!this.review) return;
+    this.review = { ...this.review, bar };
+    this.changes.markForCheck();
+  }
+
+  closeReview(): void {
+    this.review = null;
+    this.changes.markForCheck();
+  }
+
+  /** Clearing cannot be undone, so it asks first, and says what goes with it. */
+  clearHistory(scope: 'exercise' | 'all'): void {
+    const what =
+      scope === 'exercise'
+        ? `every run of ${this.historyCaption}, and its tempo ladder`
+        : `every run of all ten ${this.page.scales.modeName} exercises on ${this.page.state.instrument}, and their tempo ladders`;
+    if (!window.confirm(`Clear ${what}? This cannot be undone.`)) return;
+    const selection = this.page.state.selection;
+    void this.runs.clear(scope === 'all' || selection === 'hearIt' ? null : selection);
+  }
+
   /** The neck at a beat, or - not playing - in the first call's window. */
   private showNeckAt(played: PlayedBeat | null): void {
     const view = this.page.view;
```

```diff
diff --git a/client/src/app/components/workout/workout.component.html b/client/src/app/components/workout/workout.component.html
index dff4fc0..2055419 100644
--- a/client/src/app/components/workout/workout.component.html
+++ b/client/src/app/components/workout/workout.component.html
@@ -47,6 +47,20 @@
         (change)="workout.setTempo(numberOf($event))"
       />
     </label>
+    @if (ladder; as step) {
+      <button
+        type="button"
+        class="ladder"
+        [class.current]="page.state.tempo === step.next"
+        [title]="'The ladder\'s next step for this exercise: pass at 90% or better, with no response under 75%, and the step above opens'"
+        (click)="workout.setTempo(step.next)"
+      >
+        Ladder ♩ {{ step.next }}
+      </button>
+    }
+    @if (offLadder) {
+      <span class="off-ladder" title="Runs at this tempo are kept and scored, but move no ladder">between ladder steps</span>
+    }
     <span class="spacer"></span>
     <button type="button" [class.current]="page.state.selection === 'hearIt'" (click)="workout.select('hearIt')">Hear it</button>
     <button type="button" [disabled]="!page.view" (click)="openInComposer()">Open in Composer</button>
@@ -105,6 +119,9 @@
               @if (exercise.replaces) {
                 <span class="stand-in" title="A stand-in">*</span>
               }
+              @if (progress.ladders[exercise.number]?.passed; as passed) {
+                <span class="passed" [title]="'Passed at ' + passed + ' BPM'">✓{{ passed }}</span>
+              }
             </button>
           </li>
         }
@@ -197,6 +214,37 @@
         </p>
       }
 
+      @if (progress.error) {
+        <p class="error" role="alert">{{ progress.error }}</p>
+      }
+
+      @if (review && page.state.display === 'stage' && !calibration) {
+        <section class="review" aria-label="Run under review">
+          <span class="caption">Run of {{ review.caption }}</span>
+          <span class="cells">
+            @for (chord of chordNames; track $index; let chordIndex = $index) {
+              <span class="chord">
+                <span class="name">{{ chord }}</span>
+                @for (cell of review.cells; track cell.bar) {
+                  @if (cell.chordIndex === chordIndex) {
+                    <button
+                      type="button"
+                      [class]="'cell ' + cell.grade"
+                      [class.current]="cell.bar === review.bar"
+                      [title]="cell.title"
+                      (click)="reviewBar(cell.bar)"
+                    >
+                      {{ cell.attempt }}
+                    </button>
+                  }
+                }
+              </span>
+            }
+          </span>
+          <button type="button" (click)="closeReview()">Close</button>
+        </section>
+      }
+
       @if (calibration) {
         <section class="calibrating" aria-live="polite">
           <span class="caption">Calibrating · step {{ calibrationStep + 1 }} of {{ calibrationSteps.length }}</span>
@@ -210,11 +258,26 @@
           [tempo]="page.state.tempo"
           [stringCount]="page.tuning.tuning.length"
           [clock]="score.clock$"
-          [listening]="listen.status === 'listening'"
-          [live]="listen.live"
-          [verdicts]="listen.verdicts"
+          [listening]="review !== null || listen.status === 'listening'"
+          [live]="review ? {} : listen.live"
+          [verdicts]="review?.verdicts ?? listen.verdicts"
+          [showBar]="review?.bar ?? null"
           (selected)="workout.select($event)"
         />
+      } @else if (page.state.display === 'history') {
+        @if (page.state.selection === 'hearIt') {
+          <p class="notice">Hear it keeps no history: pick an exercise to see its runs.</p>
+        } @else {
+          <app-workout-history
+            [runs]="exerciseRuns"
+            [ladder]="ladder"
+            [caption]="historyCaption"
+            [tonicNames]="page.tonicNames"
+            [loading]="progress.loading"
+            (opened)="openRun($event)"
+            (cleared)="clearHistory($event)"
+          />
+        }
       }
 
       <!-- Above the score, which runs to four systems: the neck stays in sight while it plays. -->
@@ -232,7 +295,7 @@
         [chordNames]="chordNames"
         [looping]="page.state.playMode === 'loop'"
         [metronome]="page.state.metronome"
-        [offstage]="page.state.display === 'stage' || !!calibration"
+        [offstage]="page.state.display !== 'tab' || !!calibration"
         (beatPlayed)="onBeatPlayed($event)"
         (finished)="onFinished()"
         (playingChange)="onPlayingChange($event)"
```

```diff
diff --git a/client/src/app/components/workout/workout.component.scss b/client/src/app/components/workout/workout.component.scss
index 765df50..bf2cc51 100644
--- a/client/src/app/components/workout/workout.component.scss
+++ b/client/src/app/components/workout/workout.component.scss
@@ -161,6 +161,83 @@ input[type='number'] {
     margin-left: auto;
     color: var(--workout-amber);
   }
+
+  // The ladder's highest step passed, after the title (and its stand-in mark, which takes the margin when it is there).
+  .passed {
+    margin-left: auto;
+    color: #27ae60;
+    font-weight: 600;
+
+    .stand-in + & {
+      margin-left: 0.3rem;
+    }
+  }
+
+  .current .passed {
+    color: inherit;
+  }
+}
+
+.toolbar {
+  .ladder {
+    border-color: var(--workout-line);
+  }
+
+  .off-ladder {
+    color: var(--workout-muted);
+    font-size: 0.85rem;
+  }
+}
+
+// A kept run on the stage: each response as a cell under its chord, graded on the ladder's lines.
+.review {
+  display: flex;
+  flex-wrap: wrap;
+  align-items: center;
+  gap: 0.4rem 1rem;
+  padding: 0.45rem 0.8rem;
+  border-radius: 6px;
+  border: 1px solid var(--workout-line);
+
+  .caption {
+    font-weight: 600;
+  }
+
+  .cells {
+    display: flex;
+    flex-wrap: wrap;
+    gap: 0.3rem 0.9rem;
+    flex: 1;
+  }
+
+  .chord {
+    display: inline-flex;
+    align-items: center;
+    gap: 0.2rem;
+
+    .name {
+      color: var(--workout-muted);
+      margin-right: 0.2rem;
+    }
+  }
+
+  .cell {
+    min-width: 1.8rem;
+    padding: 0.15rem 0.3rem;
+    border: 2px solid var(--workout-line);
+
+    &.good {
+      border-color: #27ae60;
+    }
+
+    &.fair {
+      border-color: #f5b041;
+    }
+
+    &.poor {
+      border-color: #e74c3c;
+    }
+  }
 }
 
 .stage {
```

**Step 4: Run it to see it pass** - the same command; 16 specs pass (10 before). Then type-check the app and the specs, `npx tsc -p tsconfig.app.json --noEmit` and `npx tsc -p tsconfig.spec.json --noEmit`: no output.

**Step 5: Commit**

```powershell
cd client; git add src/app/components/workout/workout.component.ts src/app/components/workout/workout.component.html src/app/components/workout/workout.component.scss src/app/components/workout/workout.component.spec.ts
```

Commit message (never stage `client/yarn.lock`):

```
feat: Put history and the tempo ladder on the Mode Workout page

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

---

### Task 10: Verify the whole

**Step 1: Full suite and build**

```powershell
cd client; npx ng test --watch=false --browsers=ChromeHeadless
```

Expected: **4932 specs, 0 failures** (4,884 after W4).

```powershell
cd client; npx ng build
```

Expected: no errors; the `/workout` chunk about 118 kB (94 kB after W4); the initial total unchanged at 823.42 kB.

**Step 2: In the browser** (`npm start`, then `/workout`), with W4's stand-in mic: paste W4's script from its plan,
`docs/plans/2026-12-01-mode-workout-w4.md`, Task 15 Step 3, then **Listen** → "Headphones on - listen" → **Calibrate**
with `fake.play([0, 1, 2, 3, 4, 5, 6, 7].map(i => ({ midi: 64, songSec: (8 + i) * 2 / 3 })))`. Each of these was
checked while proving the plan:

1. Calibrating makes no run.
2. Exercise 1, ♩ = 100 (a step), Once: `fake.play(fake.written(100))`, Play. When it ends: `✓100` beside exercise 1,
   **Ladder ♩ 110** beside the tempo, and the tempo still 100.
3. Click **Ladder ♩ 110**: the tempo is 110 and the button lit. `const e = fake.written(110); e[0].midi += 1;
   e[1].midi += 1; fake.play(e);` then Play. The run scores about 96%, but its first response is 50%: no pass, the
   ladder still at 100, next 110.
4. Reload the page: both runs are still there (History), with `✓100`; the tempo is back at 60, not moved by the ladder.
5. Listening off, Play, Stop about 15 s in: History lists "Practised · stopped, 2 of 12 responses".
6. History: newest first, the 100% run ticked, timing as a mean offset - "On time" only within 10 ms, so the
   stand-in's sync can make it "13 ms late" - Open on both listened runs and not on the practised one.
7. Open the 96% run: the page goes to ♩ = 110 on the stage, the review row over it; the first response shows two red dots,
   its circle and cell poor. Click B Maj's 2: its bar, "Attempt 2: 4 of 4 right". Play ends the review.
8. Clear this exercise's history, answer Cancel: nothing changes. Again, OK: the runs, the `✓` and the ladder go
   (**Ladder ♩ 60**). The message names the exercise, says the ladder goes with it, and that it cannot be undone.
9. All ten at ♩ = 200, Stop partway into exercise 2: two runs, exercise 1 finished and exercise 2 stopped. Loop: one
   run per pass round.

Clear the history afterwards: what the checks made is not practice.

**Step 3:** if anything differs, stop: it is a bug in this plan's code, not in the check.

---

### Task 11: Hand checks - the user's

Nothing here has been performed: no real playing has been scored. The ladder's lines are only as good as the
verdicts under them, and those are not tuned until W4's real takes (W4 Task 16) are frozen as fixtures. A check not
done is recorded as not done, never as passed.

| # | Check | How | Result |
|---|---|---|---|
| 1 | A real pass | On your guitar, with headphones, calibrated: play exercise 1 at its Ladder step until a run passes. Did the pass feel earned - and did a run you thought clean fail, or a sloppy one pass? | not performed |
| 2 | The ladder in use | Climb two or three steps of one exercise over a session. Is the button where you reach for it; does `✓` in the list say enough? | not performed |
| 3 | History by eye | After a dozen runs, is the history readable; does the trend say something; is "Practised" noise or useful? | not performed |
| 4 | A review | Open a run with mistakes: do the cells and the stage show you which notes, in which response, under which chord? | not performed |
| 5 | Bass | The same ladder on bass is its own: a bass run never moves guitar's. | not performed |

---

### Task 12: Record W5 in the design

**Files:**
- Modify: `docs/plans/2026-12-01-mode-workout-design.md`

**Step 1:** Change the status line to say W5 is implemented and on main, with its date, linking this plan.

**Step 2:** Append `## What building W5 corrected`: the suite and the chunk size; anything the build turned up beyond
what "What planning W5 changed" already records; and the hand checks from Task 11 - which were performed, with what
result, and which are still owed.

**Step 3: Commit and push to main** (no PR)

```powershell
git add docs/plans/2026-12-01-mode-workout-design.md
```

Commit message:

```
docs: Record Mode Workout W5 - what shipped and what building it corrected

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

Then merge the branch to main and push.
