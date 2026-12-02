# Mode Workout W4: the stage and listening — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** The workout page draws the exercise as the video does - one big bar at a time on a stage, with YOUR TURN,
the chord, what comes next and the ten exercises - and, when asked, listens through the mic: it lights the call's
notes as you play them back, and marks every response bar note by note once Basic Pitch has heard it.

**Architecture:** Two halves, built pure-first. **The stage** is a pure layout (`workout-stage.ts`: bars, turns, the
next call, the playhead's place from the player's clock) drawn by a new `WorkoutStageComponent`; alphaTab still plays
the sound from a score kept offstage, and the full tab is one toggle away. **Listening** is a chain: the mic goes
through an inline capture `AudioWorklet` to a listening Web Worker, which resamples it to 22,050 Hz, tracks it live
with YIN and keeps the last forty seconds. `WorkoutListenerService` follows the player's clock, and as each YOUR TURN
bar ends it cuts that bar out, a beat either side, and sends it to the existing Basic Pitch worker
(`WorkerDetector`); `barVerdictOf` lines what was heard up against the call. Calibration - latency, the room's floor,
bleed - plays as five bars through the workout's own player and is kept per device.

**Tech Stack:** Angular 21 standalone OnPush components, TypeScript 5.9 strict, RxJS, Web Audio (`AudioWorklet`,
`MediaStream`), Web Workers, Basic Pitch through `WorkerDetector`, Jasmine/Karma. No new dependencies.

**Design:** `docs/plans/2026-12-01-mode-workout-design.md`, Part 3 (Listening) and Part 5 (W4), and its section "What
planning W4 changed", which this plan writes alongside. W1-W3 are on main since 2026-12-01 (68e7897).

**Proven first.** Every task below was run in the worktree before this plan was written, from a clean tree on 68e7897,
in order: each spec failed first, then passed, and was committed. The full suite then passed - **4,883 specs** - the
production build was clean, with the listening worker as its own chunk, and the page was driven in the browser with a
synthesized stand-in mic (Task 15 says how, and what it showed). The code here is that code. **No real microphone was
used**: the real-mic checks are Task 17, and they are the user's.

---

## Decisions

Three were the user's (2026-12-01), asked while W4 was being planned:

| Question | Decision |
|---|---|
| The video's interface - when? | **Fold it into W4.** The stage ships with listening, since the marks are drawn on it. |
| How close to the video? | **The video's stage.** An app-drawn stage, one big bar at a time: a YOUR TURN label and a 1-2-3 attempt counter, a large chord letter, a header strip (exercise n/10 and title, chord, next chord, BPM), a NEXT preview and a ten-exercise progress strip. alphaTab still plays the sound; the composer still gets the full tab. |
| After a stop, what does the stage show? | **Hold the last bar.** The stage keeps the last bar played, with its marks, until Play. Asked after proving found that going back to the lead-in took the marks off screen. |

The rest were settled while proving the code. The ones that change the design are written into it now (see
**Corrections to the design**); the others are how the code reads.

**The stage**
- **`stageOf(view, chordNames)` is pure:** per view bar its notes (place in the bar, string, fret, colour, name,
  interval, ◆ mark, pick stroke, MIDI pitch), its tuplet brackets and chord; per bar its turn (Hear it, call, or
  response with its attempt); and the next call. `stagePositionOf` puts the playhead from the player's time and tempo.
- **The player's clock** is `PlaybackClock { timeMs, playing, stampMs }`, published by `WorkoutScoreComponent`
  as `clock$` from alphaTab's position events. alphaTab reports a few times a second; the stage extrapolates between
  reports with `clockTimeOf` on `requestAnimationFrame`, outside Angular's zone, and checks only itself.
- **The score is kept offstage, not hidden:** `position: fixed`, 10,000 px left, 960 px wide, `visibility: hidden`.
  alphaTab lays out and plays only what is rendered with a size; `display: none` stops it.
- **`WorkoutPageState.display: 'stage' | 'tab'`**, default `'stage'`, set by `setDisplay`. The tab is W3's page as it
  was.

**Listening**
- **The tracker runs at 22,050 Hz, in a Worker.** See corrections 1 and 2.
- **`ListenBar`** is a response bar: its call's notes, each with its onset and its on-time window (35% of the gap to
  the next note), and the stretch of time its played notes are taken from (`fromSec` to `toSec`) - see correction 5.
- **`barVerdictOf`** aligns in order, by dynamic programming: a right pitch costs its timing (0 on the beat, 1 at a
  beat away), a miss 1, an extra 0.4, a wrong pitch 1.2 plus 0.3 of its timing, and nothing pairs across more than a
  beat. Pitch is compared by pitch class: Basic Pitch's octave errors are commoner than a player landing an octave out
  in a five-fret window.
- **Live marks are forgiving** (`liveMarksAfter`): the note just lit, heard again, is it ringing; a note matching one of
  the next three expected lights that one; a note from elsewhere in the call is the tracker's 93 ms frame catching a
  neighbour, and changes nothing; only a pitch the call does not hold is red.
- **Song time to mic time:** `SongClock` keeps the last 40 pairs of (the mic context's time, read off a paired
  `performance.now()`) minus the player's position, and takes the median, so one late report does not move it.
- **A pass** is one play-through. A jump back while playing (the loop coming round, or the end, where alphaTab
  reports position 0 before it says it stopped) or a stop closes it. A bar played to within a beat of its end is judged;
  one stopped earlier is **unavailable** - "Stopped before the bar ended." - never missed. A verdict lands only if its
  bar has not begun again since (`barPass`).
- **One detection at a time.** `WorkerDetector` refuses a second call while one runs, so each waits on the one before.
  If Basic Pitch cannot run, each verdict reads unavailable with the detector's reason; the live marks go on.
- **Calibration is five bars at 90 BPM played by the workout's own player** (`calibrationPlanOf`): a quiet bar (the
  room's floor), a bar of the loop's chord (does the mic hear it? - bleed), two bars of eight clicks on one pitch (play
  one note on each), and a bar of room. The latency is the median of the answers, as Basic Pitch hears them; six
  answers at least, within 60 ms of each other. The floor is the quiet bar's 90th percentile plus 6 dB. Kept in
  `localStorage` (`workout-calibration`) by the mic's device id.
- **Headphones are asked for** before the mic is: Listen shows "Headphones on - listen" and "Not now".

## Corrections to the design (Task 18 writes the build's own into it; the planning ones are in it now)

1. **YIN runs in a Worker, not the worklet.** Angular's build cannot bundle an `AudioWorklet` module, so the worklet
   is a few lines of inline JavaScript loaded from a Blob URL. It only captures: 1,024-sample blocks, each with its
   context time, over a `MessagePort` straight to the listening worker.
2. **The tracker works at 22,050 Hz.** 2,048 samples at 48 kHz is 43 ms and cannot reach 41 Hz (YIN needs two
   periods inside the frame); at 22,050 Hz the same 2,048 samples are 93 ms, and lags up to 580 reach 38 Hz. It is
   also Basic Pitch's rate, so the worker keeps one stream for both.
3. **Resampling is a streaming windowed-sinc filter** (`StreamResampler`): an `OfflineAudioContext` aliases and cannot
   stream.
4. **Calibration's answers are timed by Basic Pitch, not the live tracker.** The tracker's onsets lag by up to about
   46 ms (four hops); since the verdicts come from Basic Pitch, timing calibration by it measures any lean in its
   onsets out with the rest.
5. **Every played note belongs to exactly one bar.** A beat's margin either side of each slice overlaps the next
   response, which stole its first note as an extra. Between two responses the line falls halfway from one's last
   note to the next's first; beside a call, which is not played, half a beat out.
6. **A bar stopped part way is unavailable,** not scored: Part 3 named "unavailable" only for a missing detector.
7. **The stage**, above: the design's tab with marks under it becomes the stage, with the tab kept as a toggle.

## Measured while proving (synthesized stand-in mic, the browser pane, WebGL)

- **Basic Pitch speed (Part 3's check):** about 30-170 ms a bar on WebGL, against the 2.4 s a bar lasts at 100 BPM;
  the first call took 845 ms, which includes loading the model. Verdicts land well inside the next bar.
- **Calibration:** measured 101 ms against 80 ms injected plus about 20 ms of the machine's own.
- **Exercise 1 at 100 BPM, mistakes injected:** a wrong pitch, a missed note, one 294 ms late and two 297 and 332 ms
  early came back exactly as injected; no extras; every other note within ±27 ms.
- **The finale at 100 BPM, played as written:** bars scored 87-100%. Every loss was Basic Pitch hearing the note
  before still ringing as the next one's pitch - a semitone neighbour (63 heard as 64, 69 as 68) - on a synthetic
  sawtooth with a 0.3 s decay. Longer tails (1.2 s) added extras and false "early" calls. **Nothing was tuned on
  synthetic tones**: Task 16 records real takes first.

---

## Before you start

- Work in a worktree on a `feature/mode-workout-w4` branch from `origin/main`, and run `npm ci` in `client/` there.
  `npm ci` rewrites `client/yarn.lock`: restore it (`git checkout -- client/yarn.lock`) and never commit it.
- Focused specs: `cd client; npx ng test --watch=false --browsers=ChromeHeadless --include="<spec path>"`.
- Type-check specs: `cd client; npx tsc -p tsconfig.spec.json --noEmit`; the app: `npx tsc -p tsconfig.app.json --noEmit`.
- The repo's conventions apply: pure modules named for what they return, nothing over 1,000 lines. The largest new
  file is `workout-listener.service.ts`, 481 lines.
- Tasks 1-11 are pure and each stands alone once the ones it imports exist; the order below is the import order.

---

### Task 1: Lay the exercise out as a stage

The stage draws one view bar at a time, so it needs each bar laid out - where each note falls in the bar, on what
string and fret, in what colour, with what label and pick stroke - and which turn each bar is. `beatStartsOf` reads
note values (dots and tuplets included) into starts; `stagePositionOf` and `clockTimeOf` turn the player's clock into
a bar and a fraction of it.

**Files:**
- Create: `client/src/app/services/workout-stage.ts`
- Test: `client/src/app/services/workout-stage.spec.ts`

**Step 1: Write the failing test**

```typescript
// src/app/services/workout-stage.spec.ts
import { hearIt, modeWorkout } from './mode-workout';
import { workoutInputsOf, workoutScalesOf } from './mode-workout.spec-helper';
import { beatLengthOf, beatStartsOf, clockTimeOf, stageOf, stagePositionOf, stageProgressOf } from './workout-stage';
import { NOTE_COLOURS, exerciseViewOf, hearItViewOf } from './workout-views';

describe('workout-stage', () => {
  const A = 9;
  const workout = modeWorkout(workoutInputsOf('lydian', A, 'guitar'), workoutScalesOf('lydian', A));
  const chordNames = ['A Maj', 'B Maj', 'A Maj', 'G# min'];

  describe('exercise 1 of A Lydian', () => {
    const stage = stageOf(exerciseViewOf(workout, 1), chordNames);

    it('has a bar for every bar of the view, the lead-in showing the first call', () => {
      expect(stage.bars.length).toBe(17);
      expect(stage.bars[0]).toBe(stage.bars[1]);
      expect(stage.turns[0]).toBeNull();
    });

    it('shows each call during its three responses, numbered 1 to 3', () => {
      expect(stage.turns[1]).toEqual({ label: 'MY TURN', prompt: 'Listen', tone: 'call', attempt: null });
      for (const [bar, attempt] of [[2, 1], [3, 2], [4, 3]]) {
        expect(stage.bars[bar]).toBe(stage.bars[1]);
        expect(stage.turns[bar]).toEqual({ label: 'YOUR TURN', prompt: 'Play it back', tone: 'response', attempt });
      }
      expect(stage.bars[5]).not.toBe(stage.bars[1]);
      expect(stage.turns[6]?.attempt).toBe(1);
    });

    it('names each bar\'s chord from the loop', () => {
      expect(stage.bars[1]?.chord).toBe('A Maj');
      expect(stage.bars[5]?.chord).toBe('B Maj');
      expect(stage.bars[16]?.chord).toBe('G# min');
    });

    it('draws the call\'s notes where they fall in the bar, coloured and labelled', () => {
      const bar = stage.bars[1];
      expect(bar?.notes.map(note => note.at)).toEqual([0, 0.25, 0.5, 0.75]);
      expect(bar?.notes[0]).toEqual({
        at: 0,
        midi: 63,
        string: jasmine.any(Number) as unknown as number,
        fret: jasmine.any(Number) as unknown as number,
        colour: NOTE_COLOURS.characteristic,
        name: 'D♯',
        interval: '♯4',
        mark: '◆',
        pick: 'down'
      });
      expect(bar?.notes[1].mark).toBe('');
      expect(bar?.tuplets).toEqual([]);
    });

    it('shows the next chord\'s call alongside, and nothing after the last', () => {
      expect(stage.next[0]).toBe(stage.bars[5]);
      expect(stage.next[1]).toBe(stage.bars[5]);
      expect(stage.next[4]).toBe(stage.bars[5]);
      expect(stage.next[5]).toBe(stage.bars[9]);
      expect(stage.next[16]).toBeNull();
    });
  });

  describe('the finale', () => {
    const stage = stageOf(exerciseViewOf(workout, 10), chordNames);
    const bar = stage.bars[1];

    it('places sextuplets, eighths and the held quarter at their own values', () => {
      const at = bar?.notes.map(note => note.at) ?? [];
      expect(at.length).toBe(15);
      at.slice(0, 12).forEach((value, index) => expect(value).toBeCloseTo(index / 24, 10));
      expect(at[12]).toBeCloseTo(0.5, 10);
      expect(at[13]).toBeCloseTo(0.625, 10);
      expect(at[14]).toBeCloseTo(0.75, 10);
    });

    it('brackets each beat of sextuplets, and nothing else', () => {
      expect(bar?.tuplets).toEqual([
        { first: 0, last: 5, label: '6' },
        { first: 6, last: 11, label: '6' }
      ]);
    });
  });

  it('brackets triplets in threes', () => {
    const stage = stageOf(exerciseViewOf(workout, 5), chordNames);
    expect(stage.bars[1]?.tuplets.length).toBe(4);
    expect(stage.bars[1]?.tuplets[0]).toEqual({ first: 0, last: 2, label: '3' });
  });

  it('names Hear it\'s bars by what they play, with no attempts', () => {
    const heard = hearIt(workoutInputsOf('lydian', A, 'guitar'), workoutScalesOf('lydian', A));
    const stage = stageOf(hearItViewOf(heard), []);
    expect(stage.bars[1]?.chord).toBe('Ionian (Major), up');
    expect(stage.turns[3]).toEqual({ label: 'Lydian, up', prompt: 'Listen', tone: 'call', attempt: null });
    expect(stage.bars[4]?.notes.length).toBe(8);
  });

  describe('following playback', () => {
    it('finds the bar and how far through it, at the tempo', () => {
      // At 60 BPM a bar of 4/4 is four seconds.
      expect(stagePositionOf(6000, 60, 17)).toEqual({ bar: 1, fraction: 0.5 });
      expect(stagePositionOf(0, 120, 17)).toEqual({ bar: 0, fraction: 0 });
      expect(stagePositionOf(68_000, 60, 17)).toBeNull();
    });

    it('carries the reported time on while playing, and holds it while paused', () => {
      expect(clockTimeOf({ timeMs: 1000, playing: true, stampMs: 5000 }, 5040)).toBe(1040);
      expect(clockTimeOf({ timeMs: 1000, playing: false, stampMs: 5000 }, 5040)).toBe(1000);
      expect(clockTimeOf({ timeMs: 1000, playing: true, stampMs: 5000 }, 4990)).toBe(1000);
    });

    it('measures progress through the whole view', () => {
      expect(stageProgressOf({ bar: 8, fraction: 0.5 }, 17)).toBeCloseTo(0.5, 10);
      expect(stageProgressOf(null, 17)).toBe(0);
    });
  });

  describe('beat lengths', () => {
    it('counts dots and tuplets', () => {
      expect(beatLengthOf({ duration: 4, dots: 0, tuplet: null })).toBe(0.25);
      expect(beatLengthOf({ duration: 4, dots: 1, tuplet: null })).toBe(0.375);
      expect(beatLengthOf({ duration: 8, dots: 0, tuplet: { numerator: 3, denominator: 2 } })).toBeCloseTo(1 / 12, 10);
      expect(beatLengthOf({ duration: 16, dots: 0, tuplet: { numerator: 6, denominator: 4 } })).toBeCloseTo(1 / 24, 10);
    });

    it('starts each beat where the one before ends', () => {
      const quarter = { duration: 4 as const, dots: 0, tuplet: null };
      expect(beatStartsOf([quarter, quarter, quarter])).toEqual([0, 0.25, 0.5]);
    });
  });
});
```

**Step 2: Run it to see it fail**

```powershell
cd client; npx ng test --watch=false --browsers=ChromeHeadless --include="src/app/services/workout-stage.spec.ts"
```

Expected: compile error - no `workout-stage`.

**Step 3: Implement**

```typescript
// src/app/services/workout-stage.ts
import { BeatDoc } from '../models/composer.model';
import { WorkoutNote } from '../models/mode-workout.model';
import { WorkoutView, noteColourOf } from './workout-views';

/**
 * The stage (W4): the exercise drawn the way the call-and-response video draws it - one big bar of tab at a time, with
 * the turn, the attempt and the chord over it - instead of the scrolling score. Pure: what the stage shows, derived
 * from a `WorkoutView` and where the player is.
 *
 * Every bar of the view has a stage bar: a call shows its own notes, and each of the three responses after it shows the
 * same call again - that is what you play back. The lead-in shows the first call, waiting.
 */

/** One note as the stage draws it. */
export interface StageNote {
  /** Where the note starts, as a share of the bar: 0 up to (not including) 1. */
  at: number;
  midi: number;
  /** 1 is the highest string. */
  string: number;
  fret: number;
  colour: string;
  name: string;
  interval: string;
  /** ◆ over a chord that lacks the characteristic note, ◇ inside one that holds it, or ''. */
  mark: string;
  pick: WorkoutNote['pick'];
}

/** A bracket over a run of notes in a tuplet: `3` or `6`. Indices into the bar's notes, inclusive. */
export interface StageTuplet {
  first: number;
  last: number;
  label: string;
}

/** One bar of tab on the stage. */
export interface StageBar {
  notes: StageNote[];
  tuplets: StageTuplet[];
  /** The chord under it, as the loop names it - `B Maj` - or what Hear it plays. */
  chord: string;
}

/** What the turn panel says over a bar. */
export interface StageTurn {
  /** `MY TURN`, `YOUR TURN`, or Hear it's label for the bar. */
  label: string;
  /** `Listen`, `Play it back`. */
  prompt: string;
  tone: 'call' | 'response';
  /** Which response this is, 1-3; null on a call. */
  attempt: number | null;
}

/** The stage for a whole view, per bar of it. */
export interface Stage {
  /** Per view bar: the bar of tab to show. The lead-in shows the first call. */
  bars: (StageBar | null)[];
  /** Per view bar: the turn; null over the lead-in. */
  turns: (StageTurn | null)[];
  /** Per view bar: the next call's bar after this one, or null when no call follows. */
  next: (StageBar | null)[];
}

/** Where the player is in the view: a bar, and how far through it. */
export interface StagePosition {
  bar: number;
  /** 0 up to 1. */
  fraction: number;
}

/**
 * The player's clock as last reported: alphaTab reports its position every few tens of milliseconds, so the stage
 * carries it on between reports (`clockTimeOf`) to move its playhead smoothly.
 */
export interface PlaybackClock {
  /** Song time reported, in ms. */
  timeMs: number;
  playing: boolean;
  /** `performance.now()` when it was reported. */
  stampMs: number;
}

const BEATS_PER_BAR = 4;
const MS_PER_MINUTE = 60_000;

/**
 * The stage for a view. `chordNames` names the loop's chords by index; Hear it's bars, which have none, take their
 * frame's label as the chord line.
 */
export function stageOf(view: WorkoutView, chordNames: readonly string[]): Stage {
  const barCount = view.frames.length;
  const exerciseBars = view.score.tracks[0]?.staves[0]?.bars ?? [];

  // Each call's stage bar, by view bar index.
  const callBars = new Map<number, StageBar>();
  view.notes.forEach((notes, barIndex) => {
    if (!notes) return;
    const chordIndex = view.chordIndices[barIndex];
    const chord = chordIndex === null ? (view.frames[barIndex]?.label ?? '') : (chordNames[chordIndex] ?? '');
    callBars.set(barIndex, stageBarOf(notes, exerciseBars[barIndex]?.voices[0]?.beats ?? [], chord));
  });

  const bars: (StageBar | null)[] = [];
  const turns: (StageTurn | null)[] = [];
  const next: (StageBar | null)[] = [];
  const firstCall = callBars.size > 0 ? Math.min(...callBars.keys()) : -1;
  // The call each bar shows: its own, the one it answers, or - over the lead-in - the first.
  let shown = firstCall;
  let attempt = 0;
  for (let barIndex = 0; barIndex < barCount; barIndex++) {
    const frame = view.frames[barIndex];
    if (callBars.has(barIndex)) {
      shown = barIndex;
      attempt = 0;
    }
    bars.push(callBars.get(shown) ?? null);
    next.push(nextCallAfter(callBars, shown, barCount));
    if (!frame) {
      turns.push(null);
      continue;
    }
    if (frame.tone === 'call') {
      turns.push({ label: frame.label, prompt: 'Listen', tone: 'call', attempt: null });
    } else {
      attempt++;
      turns.push({ label: frame.label, prompt: 'Play it back', tone: 'response', attempt });
    }
  }

  return { bars, turns, next };
}

/** Where `timeMs` of playback falls in a view of 4/4 bars at `tempo`; null past the end. */
export function stagePositionOf(timeMs: number, tempo: number, barCount: number): StagePosition | null {
  const barMs = (BEATS_PER_BAR * MS_PER_MINUTE) / tempo;
  const bars = Math.max(0, timeMs) / barMs;
  const bar = Math.floor(bars);
  if (bar >= barCount) return null;
  return { bar, fraction: bars - bar };
}

/** The song time at `nowMs` (`performance.now()`): the time reported, carried on while playing. */
export function clockTimeOf(clock: PlaybackClock, nowMs: number): number {
  return clock.playing ? clock.timeMs + Math.max(0, nowMs - clock.stampMs) : clock.timeMs;
}

/** How far through the whole view `position` is: 0 to 1, for the exercise's segment of the progress strip. */
export function stageProgressOf(position: StagePosition | null, barCount: number): number {
  if (!position || barCount === 0) return 0;
  return Math.min(1, (position.bar + position.fraction) / barCount);
}

/** Where each beat of a bar starts, as a share of a 4/4 bar. */
export function beatStartsOf(beats: readonly Pick<BeatDoc, 'duration' | 'dots' | 'tuplet'>[]): number[] {
  const starts: number[] = [];
  let at = 0;
  for (const beat of beats) {
    starts.push(at);
    at += beatLengthOf(beat);
  }
  return starts;
}

/** A beat's length as a share of a 4/4 bar: a quarter is 0.25. */
export function beatLengthOf(beat: Pick<BeatDoc, 'duration' | 'dots' | 'tuplet'>): number {
  const plain = 1 / beat.duration;
  const dotted = beat.dots === 1 ? plain * 1.5 : beat.dots === 2 ? plain * 1.75 : plain;
  return beat.tuplet ? (dotted * beat.tuplet.denominator) / beat.tuplet.numerator : dotted;
}

function stageBarOf(notes: readonly WorkoutNote[], beats: readonly BeatDoc[], chord: string): StageBar {
  const starts = beatStartsOf(beats);
  return {
    notes: notes.map((note, index) => ({
      at: starts[index] ?? index / notes.length,
      midi: note.midi,
      string: note.string,
      fret: note.fret,
      colour: noteColourOf(note),
      name: note.name,
      interval: note.interval,
      mark: note.characteristic === 'over' ? '◆' : note.characteristic === 'inside' ? '◇' : '',
      pick: note.pick
    })),
    tuplets: tupletsOf(beats.slice(0, notes.length)),
    chord
  };
}

/**
 * The brackets over a bar's tuplets: each run of beats in one tuplet, cut every `numerator` notes - six sextuplets to
 * a bracket, three triplets.
 */
function tupletsOf(beats: readonly BeatDoc[]): StageTuplet[] {
  const tuplets: StageTuplet[] = [];
  let index = 0;
  while (index < beats.length) {
    const tuplet = beats[index].tuplet;
    if (!tuplet) {
      index++;
      continue;
    }
    let last = index;
    while (
      last + 1 < beats.length &&
      last + 1 - index < tuplet.numerator &&
      beats[last + 1].tuplet?.numerator === tuplet.numerator &&
      beats[last + 1].duration === beats[index].duration
    ) {
      last++;
    }
    tuplets.push({ first: index, last, label: `${tuplet.numerator}` });
    index = last + 1;
  }
  return tuplets;
}

function nextCallAfter(callBars: ReadonlyMap<number, StageBar>, barIndex: number, barCount: number): StageBar | null {
  for (let next = barIndex + 1; next < barCount; next++) {
    const bar = callBars.get(next);
    if (bar) return bar;
  }
  return null;
}
```

**Step 4: Run it to see it pass** - the same command; 14 specs pass.

**Step 5: Commit**

```powershell
cd client; git add src/app/services/workout-stage.ts src/app/services/workout-stage.spec.ts
```

Commit message (never stage `client/yarn.lock`):

```
feat: Lay the Mode Workout out as a stage, one bar at a time

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

---

### Task 2: Resample the mic as it streams

The mic runs at the device's rate, usually 48 kHz; YIN and Basic Pitch both want 22,050 Hz (corrections 2 and 3). A
Blackman-windowed sinc, cut off at 90% of the lower Nyquist, carried across chunk boundaries.

**Files:**
- Create: `client/src/app/services/workout-listen/resample.ts`
- Test: `client/src/app/services/workout-listen/resample.spec.ts`

**Step 1: Write the failing test**

```typescript
// src/app/services/workout-listen/resample.spec.ts
import { StreamResampler, resampledOf } from './resample';

describe('resample', () => {
  function sineOf(frequency: number, rate: number, seconds: number): Float32Array {
    return Float32Array.from({ length: Math.round(rate * seconds) }, (_, index) => Math.sin((2 * Math.PI * frequency * index) / rate));
  }

  /** RMS over the middle half, clear of the edges. */
  function middleRmsOf(samples: Float32Array): number {
    const middle = samples.subarray(samples.length / 4, (samples.length * 3) / 4);
    return Math.sqrt(middle.reduce((sum, sample) => sum + sample * sample, 0) / middle.length);
  }

  /** The sine of `frequency` that fits `samples` best, as an amplitude: a one-bin DFT. */
  function amplitudeAt(samples: Float32Array, frequency: number, rate: number): number {
    let re = 0;
    let im = 0;
    samples.forEach((sample, index) => {
      re += sample * Math.cos((2 * Math.PI * frequency * index) / rate);
      im += sample * Math.sin((2 * Math.PI * frequency * index) / rate);
    });
    return (2 * Math.hypot(re, im)) / samples.length;
  }

  for (const from of [44_100, 48_000]) {
    it(`keeps a 440 Hz tone at full strength from ${from} Hz`, () => {
      const out = resampledOf(sineOf(440, from, 1), from, 22_050);
      expect(out.length).toBe(22_050);
      expect(amplitudeAt(out.subarray(2000, 20_000), 440, 22_050)).toBeCloseTo(1, 2);
    });

    it(`stops a 15 kHz tone from ${from} Hz folding back into the band`, () => {
      const out = resampledOf(sineOf(15_000, from, 0.5), from, 22_050);
      // A plain interpolator leaves 0.4 RMS of it, mirrored to 7 kHz.
      expect(middleRmsOf(out)).toBeLessThan(0.01);
    });
  }

  it('gives the same stream in chunks as in one piece', () => {
    const input = sineOf(220, 48_000, 0.3);
    const whole = new StreamResampler(48_000, 22_050).push(input);
    const streamed = new StreamResampler(48_000, 22_050);
    const parts: number[] = [];
    for (let at = 0; at < input.length; at += 128) parts.push(...streamed.push(input.subarray(at, at + 128)));
    expect(parts.length).toBe(whole.length);
    parts.forEach((value, index) => expect(value).toBeCloseTo(whole[index], 6));
  });

  it('copies when the rates are the same', () => {
    const input = Float32Array.from([0.1, 0.2, 0.3]);
    expect(Array.from(resampledOf(input, 22_050, 22_050))).toEqual(Array.from(input));
  });
});
```

**Step 2: Run it to see it fail**

```powershell
cd client; npx ng test --watch=false --browsers=ChromeHeadless --include="src/app/services/workout-listen/resample.spec.ts"
```

Expected: compile error - no `resample`.

**Step 3: Implement**

```typescript
// src/app/services/workout-listen/resample.ts
/**
 * Band-limited resampling of a live stream, for the listener (W4): the microphone runs at whatever rate the device
 * gives - 44.1 or 48 kHz - and both the pitch tracker and Basic Pitch want `DETECTION_SAMPLE_RATE`, 22050 Hz.
 *
 * Not an `OfflineAudioContext`: `audio-decode.ts` records why - its source node interpolates without a low-pass, so
 * everything above the new Nyquist folds back into the band, and a pitch detector hears notes that were never played.
 * Nor an `AudioContext` opened at 22050 Hz, which Chrome resamples the mic into properly but Firefox has refused to
 * connect a mic to. A windowed sinc, here, works the same everywhere and can be tested.
 *
 * Each output sample is a Blackman-windowed sinc over `2 * halfTaps` input samples, the sinc's cutoff just under the
 * lower of the two Nyquists. The stream keeps the input it still needs between chunks, so chunks of any size give the
 * same output as one long buffer.
 */

/** Taps either side of each output sample: 16 gives a stopband better than 60 dB, at 32 multiplies a sample. */
const DEFAULT_HALF_TAPS = 16;

/** The cutoff as a share of the lower Nyquist: room for the window's transition band. */
const CUTOFF_SHARE = 0.9;

export class StreamResampler {
  /** Input samples per output sample. */
  private readonly step: number;
  private readonly cutoff: number;
  /** Input not yet used up: `history[0]` is input sample `historyStart`. */
  private history = new Float32Array(0);
  private historyStart = 0;
  /** The next output sample's position, in input samples from the start of the stream. */
  private position = 0;

  constructor(
    readonly fromRate: number,
    readonly toRate: number,
    private readonly halfTaps = DEFAULT_HALF_TAPS
  ) {
    this.step = fromRate / toRate;
    this.cutoff = Math.min(1, toRate / fromRate) * CUTOFF_SHARE;
  }

  /** The output this chunk completes. An output sample waits for `halfTaps` input samples after it. */
  push(chunk: Float32Array): Float32Array {
    const joined = new Float32Array(this.history.length + chunk.length);
    joined.set(this.history);
    joined.set(chunk, this.history.length);
    const end = this.historyStart + joined.length;

    const out: number[] = [];
    while (Math.floor(this.position) + this.halfTaps < end) {
      out.push(this.sampleAt(joined, this.position));
      this.position += this.step;
    }

    // Keep what the next output sample's taps still reach back to.
    const keepFrom = Math.max(this.historyStart, Math.floor(this.position) - this.halfTaps + 1);
    this.history = joined.slice(keepFrom - this.historyStart);
    this.historyStart = keepFrom;
    return Float32Array.from(out);
  }

  private sampleAt(input: Float32Array, at: number): number {
    const centre = Math.floor(at);
    const fraction = at - centre;
    let sum = 0;
    for (let tap = -this.halfTaps + 1; tap <= this.halfTaps; tap++) {
      const index = centre + tap - this.historyStart;
      // Before the stream started: silence.
      if (index < 0 || index >= input.length) continue;
      const distance = tap - fraction;
      sum += input[index] * this.cutoff * sincOf(this.cutoff * distance) * blackmanOf(distance / this.halfTaps);
    }
    return sum;
  }
}

/** The whole of `samples` resampled at once: what a test, or a one-off clip, wants. */
export function resampledOf(samples: Float32Array, fromRate: number, toRate: number): Float32Array {
  if (fromRate === toRate) return samples.slice();
  const resampler = new StreamResampler(fromRate, toRate);
  const head = resampler.push(samples);
  // Flush: the last outputs wait on taps past the end, which are silence.
  const tail = resampler.push(new Float32Array(Math.ceil(DEFAULT_HALF_TAPS + fromRate / toRate) + 1));
  const length = Math.round((samples.length * toRate) / fromRate);
  const out = new Float32Array(length);
  out.set(head.subarray(0, length));
  if (head.length < length) out.set(tail.subarray(0, length - head.length), head.length);
  return out;
}

function sincOf(x: number): number {
  if (x === 0) return 1;
  const angle = Math.PI * x;
  return Math.sin(angle) / angle;
}

/** A Blackman window over -1..1, zero outside. */
function blackmanOf(x: number): number {
  if (x <= -1 || x >= 1) return 0;
  const phase = Math.PI * (x + 1);
  return 0.42 - 0.5 * Math.cos(phase) + 0.08 * Math.cos(2 * phase);
}
```

**Step 4: Run it to see it pass** - the same command; 6 specs pass.

**Step 5: Commit**

```powershell
cd client; git add src/app/services/workout-listen/resample.ts src/app/services/workout-listen/resample.spec.ts
```

Commit message (never stage `client/yarn.lock`):

```
feat: Resample the mic to Basic Pitch's rate as it streams

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

---

### Task 3: Hear a note's pitch with YIN

The YIN core as a pure function of one frame (design Part 5: "on generated tones, plucked as well as sine, down to 41
Hz"). The plucked tones are `harmonic-eval/karplus-strong.ts`.

**Files:**
- Create: `client/src/app/services/workout-listen/yin.ts`
- Test: `client/src/app/services/workout-listen/yin.spec.ts`

**Step 1: Write the failing test**

```typescript
// src/app/services/workout-listen/yin.spec.ts
import { karplusStrong, midiToHz } from '../harmonic-eval/karplus-strong';
import { midiOf, yinPitchOf } from './yin';

describe('yinPitchOf', () => {
  const RATE = 22050;
  const FRAME = 2048;

  function sineOf(frequency: number, length = FRAME): Float32Array {
    return Float32Array.from({ length }, (_, index) => 0.5 * Math.sin((2 * Math.PI * frequency * index) / RATE));
  }

  /** A frame from 120 ms into a plucked string: past the pick's noise, as the tracker would hear it settled. */
  function pluckOf(midi: number, seed: number): Float32Array {
    const start = Math.round(0.12 * RATE);
    return karplusStrong(midiToHz(midi), 0.5, RATE, 2, seed).slice(start, start + FRAME);
  }

  // Bass low E (28) and A (33), guitar low E (40), open G (55), high E (64), and up the neck to the 17th fret (81).
  for (const midi of [28, 33, 40, 45, 55, 64, 76, 81]) {
    it(`names MIDI ${midi} (${midiToHz(midi).toFixed(1)} Hz) as a sine`, () => {
      const pitch = yinPitchOf(sineOf(midiToHz(midi)), RATE);
      expect(pitch).not.toBeNull();
      expect(Math.abs(1200 * Math.log2((pitch?.frequency ?? 1) / midiToHz(midi)))).toBeLessThan(5);
      expect(midiOf(pitch?.frequency ?? 0)).toBe(midi);
    });

    it(`names MIDI ${midi} plucked`, () => {
      const pitch = yinPitchOf(pluckOf(midi, midi), RATE);
      expect(pitch).not.toBeNull();
      expect(midiOf(pitch?.frequency ?? 0)).toBe(midi);
    });
  }

  it('hears nothing in silence or noise', () => {
    expect(yinPitchOf(new Float32Array(FRAME), RATE)).toBeNull();
    let seed = 7;
    const noise = Float32Array.from({ length: FRAME }, () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648 - 0.5;
    });
    expect(yinPitchOf(noise, RATE)).toBeNull();
  });

  it('needs a frame of two periods of the lowest note', () => {
    expect(yinPitchOf(sineOf(110, 1000), RATE)).toBeNull();
  });
});
```

**Step 2: Run it to see it fail**

```powershell
cd client; npx ng test --watch=false --browsers=ChromeHeadless --include="src/app/services/workout-listen/yin.spec.ts"
```

Expected: compile error - no `yin`.

**Step 3: Implement**

```typescript
// src/app/services/workout-listen/yin.ts
/**
 * YIN (de Cheveigné and Kawahara, 2002): a frame's fundamental, for the live tracker (W4). Pure.
 *
 * The difference function `d(τ)` measures how unlike the frame is to itself shifted by τ samples; dividing by its
 * running mean (the "cumulative mean normalised difference") leaves dips at the period and its multiples, and the
 * first dip under `threshold` is the period. Parabolic interpolation then places it between samples.
 *
 * **The frame has to hold two periods of the lowest note.** The design asked for 2048-sample windows "long enough for
 * a bass's low E" - at the mic's 48 kHz that is 43 ms, and two periods of 41.2 Hz take 49 ms, so it was not. The
 * tracker runs at 22050 Hz, where 2048 samples are 93 ms: lags up to 580 samples reach 38 Hz with 1468 samples left to
 * compare. That is W4's correction.
 */

export interface YinPitch {
  frequency: number;
  /** 1 minus the normalised difference at the period: near 1 for a clean tone, low for noise. */
  probability: number;
}

export interface YinOptions {
  /** The normalised difference a dip must fall under. 0.15 is the paper's. */
  threshold: number;
  minFrequency: number;
  maxFrequency: number;
}

/** Bass low B (30.9 Hz) is left out: the workout's bass is four strings down to E, 41.2 Hz. */
export const YIN_DEFAULTS: YinOptions = { threshold: 0.15, minFrequency: 38, maxFrequency: 1400 };

/** The fundamental of `frame` at `sampleRate`, or null when it has none - silence, noise, a frame too short. */
export function yinPitchOf(frame: Float32Array, sampleRate: number, options: YinOptions = YIN_DEFAULTS): YinPitch | null {
  const maxLag = Math.ceil(sampleRate / options.minFrequency);
  const minLag = Math.max(2, Math.floor(sampleRate / options.maxFrequency));
  const width = frame.length - maxLag;
  if (width < maxLag) return null;

  const normalised = new Float32Array(maxLag + 1);
  normalised[0] = 1;
  let running = 0;
  for (let lag = 1; lag <= maxLag; lag++) {
    let difference = 0;
    for (let index = 0; index < width; index++) {
      const delta = frame[index] - frame[index + lag];
      difference += delta * delta;
    }
    running += difference;
    normalised[lag] = running === 0 ? 1 : (difference * lag) / running;
  }

  let period = -1;
  for (let lag = minLag; lag <= maxLag; lag++) {
    if (normalised[lag] < options.threshold) {
      // Down to the bottom of this dip.
      while (lag + 1 <= maxLag && normalised[lag + 1] < normalised[lag]) lag++;
      period = lag;
      break;
    }
  }
  if (period < 0) return null;

  const refined = parabolicPeakOf(normalised, period);
  return { frequency: sampleRate / refined, probability: 1 - normalised[period] };
}

/** The frequency's nearest MIDI note. */
export function midiOf(frequency: number): number {
  return Math.round(69 + 12 * Math.log2(frequency / 440));
}

/** Where the dip at `index` bottoms out between samples. */
function parabolicPeakOf(values: Float32Array, index: number): number {
  if (index <= 0 || index >= values.length - 1) return index;
  const before = values[index - 1];
  const at = values[index];
  const after = values[index + 1];
  const curve = before - 2 * at + after;
  return curve === 0 ? index : index + (before - after) / (2 * curve);
}
```

**Step 4: Run it to see it pass** - the same command; 18 specs pass.

**Step 5: Commit**

```powershell
cd client; git add src/app/services/workout-listen/yin.ts src/app/services/workout-listen/yin.spec.ts
```

Commit message (never stage `client/yarn.lock`):

```
feat: Hear a played note's pitch with YIN

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

---

### Task 4: Track the notes played, live

Frames of 2,048 every 256 samples (11.6 ms): a level, a pitch, and an onset where the level jumps 6 dB over the last
four hops above the floor and the pitch then holds. A note is reported once its pitch has settled - up to about 46 ms
after it began, which is why calibration does not time by it (correction 4).

**Files:**
- Create: `client/src/app/services/workout-listen/pitch-tracker.ts`
- Test: `client/src/app/services/workout-listen/pitch-tracker.spec.ts`

**Step 1: Write the failing test**

```typescript
// src/app/services/workout-listen/pitch-tracker.spec.ts
import { karplusStrong, midiToHz } from '../harmonic-eval/karplus-strong';
import { PitchTracker, TrackedNote } from './pitch-tracker';

describe('PitchTracker', () => {
  const RATE = 22050;

  /** Plucks `midis` one after another, `gapSec` apart, each ringing on under the next as a string would. */
  function phraseOf(midis: readonly number[], gapSec: number, leadSec = 0.3): Float32Array {
    const total = Math.round((leadSec + gapSec * midis.length + 0.5) * RATE);
    const out = new Float32Array(total);
    midis.forEach((midi, index) => {
      const pluck = karplusStrong(midiToHz(midi), gapSec + 0.5, RATE, 1.5, index + 1, 0.6);
      const start = Math.round((leadSec + index * gapSec) * RATE);
      // Each new pick damps the note before it on the same string: the phrase plays one string's worth at a time.
      for (let sample = start; sample < total; sample++) out[sample] *= 0.15;
      out.set(pluck.subarray(0, total - start), start);
    });
    return out;
  }

  function trackedOf(samples: Float32Array, chunk = 128, startSec = 0): TrackedNote[] {
    const tracker = new PitchTracker(RATE, startSec);
    const notes: TrackedNote[] = [];
    for (let at = 0; at < samples.length; at += chunk) notes.push(...tracker.push(samples.subarray(at, at + chunk)).notes);
    return notes;
  }

  it('reports each picked note once, at its pitch, near when it was picked', () => {
    // A Lydian's ♯4 call: D♯ E F♯ G♯ on the guitar's top strings.
    const midis = [63, 64, 66, 68];
    const notes = trackedOf(phraseOf(midis, 0.4));
    expect(notes.map(note => note.midi)).toEqual(midis);
    // Within four hops (46 ms): a pluck's level can take a few hops to clear the onset rise. The live marks need no
    // better - the verdict's timing is Basic Pitch's.
    notes.forEach((note, index) => expect(Math.abs(note.timeSec - (0.3 + index * 0.4))).toBeLessThan(0.046));
  });

  it('hears the same note picked again', () => {
    const notes = trackedOf(phraseOf([57, 57, 57], 0.35));
    expect(notes.map(note => note.midi)).toEqual([57, 57, 57]);
  });

  it('follows a bass line down to low E', () => {
    const midis = [33, 31, 28];
    const notes = trackedOf(phraseOf(midis, 0.5));
    expect(notes.map(note => note.midi)).toEqual(midis);
  });

  it('keeps up with sixteenths at 100 BPM', () => {
    const midis = [64, 66, 68, 69, 71, 69, 68, 66];
    expect(trackedOf(phraseOf(midis, 0.15)).map(note => note.midi)).toEqual(midis);
  });

  it('stamps notes in stream time', () => {
    const notes = trackedOf(phraseOf([64], 0.4), 128, 12.5);
    expect(notes[0].timeSec).toBeCloseTo(12.8, 1);
  });

  it('reports nothing in silence', () => {
    expect(trackedOf(new Float32Array(RATE))).toEqual([]);
  });
});
```

**Step 2: Run it to see it fail**

```powershell
cd client; npx ng test --watch=false --browsers=ChromeHeadless --include="src/app/services/workout-listen/pitch-tracker.spec.ts"
```

Expected: compile error - no `pitch-tracker`.

**Step 3: Implement**

```typescript
// src/app/services/workout-listen/pitch-tracker.ts
import { YIN_DEFAULTS, YinOptions, midiOf, yinPitchOf } from './yin';

/**
 * The live tracker (W4, design Part 3): notes as they are played, for the marks that light while you play. It never
 * decides a score - that is the per-bar verdict's - so it can be quick and approximate.
 *
 * Fed the stream at 22050 Hz in chunks of any size. Every hop it measures the level of the newest hop and, when there
 * is something to hear, the pitch of the newest frame. A note is reported once its pitch has held for `stableHops`
 * hops, stamped with when it began:
 * - **an onset** - the level jumping `onsetRiseDb` over its lowest in the last few hops - starts a note: a pick, even
 *   of the same pitch again;
 * - **a change of pitch** with no onset starts one too: a hammer-on, a pull-off, a slide.
 */

export interface TrackedNote {
  midi: number;
  /** When it began, in stream seconds. */
  timeSec: number;
}

/** One hop, as heard: for the calibration's noise floor and bleed check. */
export interface TrackedHop {
  timeSec: number;
  levelDb: number;
  /** The pitch heard, or null - too quiet, or no clear pitch. */
  midi: number | null;
}

export interface TrackerOptions {
  /** Samples YIN looks at: two periods of the lowest note (`yin.ts`). */
  frame: number;
  /** Samples between looks: 256 at 22050 Hz is 11.6 ms. */
  hop: number;
  /** Below this, a hop is silence. The calibration measures the room and raises it. */
  floorDb: number;
  /** A level this far over its recent low is an onset. */
  onsetRiseDb: number;
  /** Hops the recent low is taken over. */
  onsetLookback: number;
  /**
   * Hops after an onset before its pitch is trusted: the frame still holds mostly what rang before. 3 hops put the
   * new note in the newest half of a 2048-sample frame.
   */
  settleHops: number;
  /** Hops a pitch has to hold to be reported. */
  stableHops: number;
  /** Hops a begun note waits for a steady pitch before it is given up: a muted scrape, a knock. */
  giveUpHops: number;
  yin: YinOptions;
}

export const TRACKER_DEFAULTS: TrackerOptions = {
  frame: 2048,
  hop: 256,
  floorDb: -55,
  onsetRiseDb: 6,
  onsetLookback: 4,
  settleHops: 3,
  stableHops: 2,
  giveUpHops: 24,
  yin: YIN_DEFAULTS
};

/** Pitch is looked for only this far over the floor: a string's tail is too quiet to name reliably. */
const PITCH_MARGIN_DB = 6;

export class PitchTracker {
  private readonly options: TrackerOptions;
  /** The newest `frame` samples. */
  private readonly window: Float32Array;
  /** Samples taken since the last hop. */
  private sinceHop = 0;
  /** Samples taken in all. */
  private taken = 0;
  private readonly recentLevels: number[] = [];
  /** A note begun and not yet reported: when, and its pitch so far. */
  private pending: { timeSec: number; midi: number | null; held: number; settle: number; age: number } | null = null;
  /** The pitch last reported, so a held note is not reported twice. */
  private sounding: number | null = null;

  constructor(
    readonly sampleRate: number,
    /** Stream seconds of the first sample. */
    private readonly startSec = 0,
    options: Partial<TrackerOptions> = {}
  ) {
    this.options = { ...TRACKER_DEFAULTS, ...options };
    this.window = new Float32Array(this.options.frame);
  }

  /** Changes the floor - after calibration measures the room. */
  set floorDb(value: number) {
    this.options.floorDb = value;
  }

  push(samples: Float32Array): { notes: TrackedNote[]; hops: TrackedHop[] } {
    const notes: TrackedNote[] = [];
    const hops: TrackedHop[] = [];
    const { frame, hop } = this.options;
    let offset = 0;
    while (offset < samples.length) {
      const take = Math.min(hop - this.sinceHop, samples.length - offset);
      // Slide the window along and append.
      this.window.copyWithin(0, take);
      this.window.set(samples.subarray(offset, offset + take), frame - take);
      offset += take;
      this.sinceHop += take;
      this.taken += take;
      if (this.sinceHop === hop) {
        this.sinceHop = 0;
        const heard = this.hopHeard();
        hops.push(heard.hop);
        if (heard.note) notes.push(heard.note);
      }
    }
    return { notes, hops };
  }

  private hopHeard(): { hop: TrackedHop; note: TrackedNote | null } {
    const { frame, hop, floorDb, onsetRiseDb, onsetLookback, settleHops, stableHops, giveUpHops } = this.options;
    // The hop's start: an onset is placed where the hop that heard it began.
    const timeSec = this.startSec + (this.taken - hop) / this.sampleRate;
    const levelDb = levelDbOf(this.window.subarray(frame - hop));

    const recentLow = this.recentLevels.length ? Math.min(...this.recentLevels) : -Infinity;
    const onset = levelDb > floorDb && this.recentLevels.length === onsetLookback && levelDb - recentLow >= onsetRiseDb;
    this.recentLevels.push(levelDb);
    if (this.recentLevels.length > onsetLookback) this.recentLevels.shift();

    let midi: number | null = null;
    if (levelDb > floorDb + PITCH_MARGIN_DB && this.taken >= frame) {
      const pitch = yinPitchOf(this.window, this.sampleRate, this.options.yin);
      midi = pitch ? midiOf(pitch.frequency) : null;
    }
    if (levelDb <= floorDb) this.sounding = null;

    if (onset) {
      this.pending = { timeSec, midi: null, held: 0, settle: settleHops, age: 0 };
    } else if (this.pending) {
      this.pending.age++;
      if (this.pending.settle > 0) this.pending.settle--;
      else if (midi !== null && midi === this.pending.midi) this.pending.held++;
      else if (midi !== null) this.pending = { ...this.pending, midi, held: 1 };
      if (this.pending.age > giveUpHops) this.pending = null;
    } else if (midi !== null && midi !== this.sounding) {
      // A new pitch with no onset: a slur.
      this.pending = { timeSec, midi, held: 1, settle: 0, age: 0 };
    }

    let note: TrackedNote | null = null;
    if (this.pending && this.pending.midi !== null && this.pending.held >= stableHops) {
      note = { midi: this.pending.midi, timeSec: this.pending.timeSec };
      this.sounding = this.pending.midi;
      this.pending = null;
    }
    return { hop: { timeSec, levelDb, midi }, note };
  }
}

/** A buffer's RMS level in dBFS; -Infinity for silence. */
export function levelDbOf(samples: Float32Array): number {
  let sum = 0;
  for (const sample of samples) sum += sample * sample;
  return 10 * Math.log10(sum / Math.max(1, samples.length));
}
```

**Step 4: Run it to see it pass** - the same command; 6 specs pass.

**Step 5: Commit**

```powershell
cd client; git add src/app/services/workout-listen/pitch-tracker.ts src/app/services/workout-listen/pitch-tracker.spec.ts
```

Commit message (never stage `client/yarn.lock`):

```
feat: Track the notes played, live, from the mic

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

---

### Task 5: Keep the last forty seconds

A ring of samples the worker slices each bar out of by absolute sample index.

**Files:**
- Create: `client/src/app/services/workout-listen/sample-ring.ts`
- Test: `client/src/app/services/workout-listen/sample-ring.spec.ts`

**Step 1: Write the failing test**

```typescript
// src/app/services/workout-listen/sample-ring.spec.ts
import { SampleRing } from './sample-ring';

describe('SampleRing', () => {
  const ramp = (from: number, length: number): Float32Array => Float32Array.from({ length }, (_, index) => from + index);

  it('slices what it holds by sample number', () => {
    const ring = new SampleRing(10);
    ring.write(ramp(0, 6));
    expect(Array.from(ring.slice(2, 5))).toEqual([2, 3, 4]);
    expect(ring.length).toBe(6);
  });

  it('keeps only the newest, and gives silence for what is gone or not yet recorded', () => {
    const ring = new SampleRing(10);
    ring.write(ramp(0, 8));
    ring.write(ramp(8, 8));
    // Samples 6-15 are held.
    expect(Array.from(ring.slice(4, 9))).toEqual([0, 0, 6, 7, 8]);
    expect(Array.from(ring.slice(14, 18))).toEqual([14, 15, 0, 0]);
  });

  it('takes a write longer than itself', () => {
    const ring = new SampleRing(4);
    ring.write(ramp(0, 10));
    expect(Array.from(ring.slice(6, 10))).toEqual([6, 7, 8, 9]);
  });
});
```

**Step 2: Run it to see it fail**

```powershell
cd client; npx ng test --watch=false --browsers=ChromeHeadless --include="src/app/services/workout-listen/sample-ring.spec.ts"
```

Expected: compile error - no `sample-ring`.

**Step 3: Implement**

```typescript
// src/app/services/workout-listen/sample-ring.ts
/**
 * The last stretch of the microphone, kept for the per-bar verdict (W4): when a YOUR TURN bar ends, its audio - a beat
 * either side - is cut from here and sent to Basic Pitch. Samples are numbered from the start of the stream, so a
 * slice is asked for by number; what has already been overwritten, or not yet recorded, comes back as silence.
 */
export class SampleRing {
  private readonly buffer: Float32Array;
  /** Samples written in all: the next one written is numbered this. */
  private written = 0;

  constructor(readonly capacity: number) {
    this.buffer = new Float32Array(capacity);
  }

  get length(): number {
    return this.written;
  }

  write(samples: Float32Array): void {
    // Only the newest `capacity` can be kept.
    const from = Math.max(0, samples.length - this.capacity);
    for (let index = from; index < samples.length; index++) {
      this.buffer[(this.written + index) % this.capacity] = samples[index];
    }
    this.written += samples.length;
  }

  /** Samples numbered `start` up to (not including) `end`. */
  slice(start: number, end: number): Float32Array {
    const out = new Float32Array(Math.max(0, end - start));
    const oldest = this.written - Math.min(this.written, this.capacity);
    for (let number = Math.max(start, oldest); number < Math.min(end, this.written); number++) {
      out[number - start] = this.buffer[number % this.capacity];
    }
    return out;
  }
}
```

**Step 4: Run it to see it pass** - the same command; 3 specs pass.

**Step 5: Commit**

```powershell
cd client; git add src/app/services/workout-listen/sample-ring.ts src/app/services/workout-listen/sample-ring.spec.ts
```

Commit message (never stage `client/yarn.lock`):

```
feat: Keep the last forty seconds of the mic

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

---

### Task 6: Listen for every YOUR TURN bar

From the stage: each response bar, its call's notes with their onsets and on-time windows, and the stretch of time
its played notes are taken from (correction 5). Hear it has none.

**Files:**
- Create: `client/src/app/services/workout-listen/listen-bars.ts`
- Test: `client/src/app/services/workout-listen/listen-bars.spec.ts`

**Step 1: Write the failing test**

```typescript
// src/app/services/workout-listen/listen-bars.spec.ts
import { modeWorkout } from '../mode-workout';
import { workoutInputsOf, workoutScalesOf } from '../mode-workout.spec-helper';
import { stageOf } from '../workout-stage';
import { exerciseViewOf } from '../workout-views';
import { listenBarsOf } from './listen-bars';

describe('listenBarsOf', () => {
  const A = 9;
  const workout = modeWorkout(workoutInputsOf('lydian', A, 'guitar'), workoutScalesOf('lydian', A));
  const names = ['A Maj', 'B Maj', 'A Maj', 'G♯ min'];
  const bars = listenBarsOf(stageOf(exerciseViewOf(workout, 1), names), 60);

  it('listens to every response - three to each of the four calls', () => {
    expect(bars.length).toBe(12);
    expect(bars.map(bar => bar.attempt).slice(0, 4)).toEqual([1, 2, 3, 1]);
    expect(bars[0].bar).toBe(2);
    expect(bars[0].startSec).toBe(8);
    expect(bars[0].barSec).toBe(4);
  });

  it('expects the call\'s notes where they fall, each right within 35% of the gap to the next', () => {
    expect(bars[0].expected.map(note => note.onsetSec)).toEqual([0, 1, 2, 3]);
    expect(bars[0].expected.map(note => note.windowSec)).toEqual([0.35, 0.35, 0.35, 0.35]);
    expect(bars[0].expected[0].midi).toBe(63);
  });

  it('gives every played note to one bar: halfway between responses, half a beat out beside a call', () => {
    // Bars 2-4 answer the call in bar 1; bar 5 is the next call.
    expect(bars.slice(0, 3).map(bar => [bar.fromSec, bar.toSec])).toEqual([[-0.5, 3.5], [-0.5, 3.5], [-0.5, 4.5]]);
  });

  it('narrows the window for the finale\'s sextuplets', () => {
    const finale = listenBarsOf(stageOf(exerciseViewOf(workout, 10), names), 100);
    // A sextuplet at 100 BPM is 100 ms: right within 35 ms.
    expect(finale[0].expected[0].windowSec).toBeCloseTo(0.035, 6);
  });
});
```

**Step 2: Run it to see it fail**

```powershell
cd client; npx ng test --watch=false --browsers=ChromeHeadless --include="src/app/services/workout-listen/listen-bars.spec.ts"
```

Expected: compile error - no `listen-bars`.

**Step 3: Implement**

```typescript
// src/app/services/workout-listen/listen-bars.ts
import { Stage } from '../workout-stage';

/**
 * What the listener listens for (W4): every YOUR TURN bar of the view, with the call's notes as it should be played
 * back - where each falls in seconds, and how far off it may land and still be right. Pure.
 */

export interface ExpectedNote {
  midi: number;
  /** From the bar's start. */
  onsetSec: number;
  /** How far either side of `onsetSec` a played note is on time: 35% of the gap to the next note (design, Part 3). */
  windowSec: number;
}

export interface ListenBar {
  /** The view bar. */
  bar: number;
  /** Which response to its call: 1-3. */
  attempt: number;
  /** The bar's start in song time. */
  startSec: number;
  barSec: number;
  expected: ExpectedNote[];
  /**
   * The stretch of time the bar's notes are heard in, from its start: every played note belongs to one bar. Between
   * two responses the line falls halfway from one's last note to the next's first; next to a call, which you do not
   * play, half a beat out.
   */
  fromSec: number;
  toSec: number;
}

/** The share of the gap to the next note a played note may be off and still be right. */
export const ON_TIME_SHARE = 0.35;

const BEATS_PER_BAR = 4;
const SECONDS_PER_MINUTE = 60;

/** Every response bar of `stage`, at `tempo`. Hear it has none. */
export function listenBarsOf(stage: Stage, tempo: number): ListenBar[] {
  const barSec = (BEATS_PER_BAR * SECONDS_PER_MINUTE) / tempo;
  const halfBeat = barSec / BEATS_PER_BAR / 2;
  const responses = new Map<number, { attempt: number; expected: ExpectedNote[] }>();
  stage.turns.forEach((turn, bar) => {
    const shown = stage.bars[bar];
    if (turn?.tone !== 'response' || turn.attempt === null || !shown || shown.notes.length === 0) return;
    const notes = shown.notes;
    responses.set(bar, {
      attempt: turn.attempt,
      expected: notes.map((note, index) => {
        const nextAt = notes[index + 1]?.at ?? 1;
        return { midi: note.midi, onsetSec: note.at * barSec, windowSec: ON_TIME_SHARE * (nextAt - note.at) * barSec };
      })
    });
  });

  return [...responses].map(([bar, { attempt, expected }]) => {
    const first = expected[0].onsetSec;
    const last = expected[expected.length - 1].onsetSec;
    const before = responses.get(bar - 1)?.expected;
    const after = responses.get(bar + 1)?.expected;
    return {
      bar,
      attempt,
      startSec: bar * barSec,
      barSec,
      expected,
      fromSec: before ? (before[before.length - 1].onsetSec - barSec + first) / 2 : first - halfBeat,
      toSec: after ? (last + barSec + after[0].onsetSec) / 2 : barSec + halfBeat
    };
  });
}
```

**Step 4: Run it to see it pass** - the same command; 4 specs pass.

**Step 5: Commit**

```powershell
cd client; git add src/app/services/workout-listen/listen-bars.ts src/app/services/workout-listen/listen-bars.spec.ts
```

Commit message (never stage `client/yarn.lock`):

```
feat: Listen to every YOUR TURN bar, each note with its window

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

---

### Task 7: Judge a bar against its call

The verdict (Part 3): the alignment under **Decisions**, then each expected note right, early, late, wrong or missed,
the extras apart, the share right, and the mean offset of the notes played at the right pitch.

**Files:**
- Create: `client/src/app/services/workout-listen/verdict.ts`
- Test: `client/src/app/services/workout-listen/verdict.spec.ts`

**Step 1: Write the failing test**

```typescript
// src/app/services/workout-listen/verdict.spec.ts
import { ExpectedNote } from './listen-bars';
import { PlayedNote, barVerdictOf } from './verdict';

describe('barVerdictOf', () => {
  // 60 BPM: a four-second bar of quarter notes, each right within 0.35 s.
  const BAR = 4;
  const quarters: ExpectedNote[] = [63, 64, 66, 68].map((midi, index) => ({ midi, onsetSec: index, windowSec: 0.35 }));
  const playedAsWritten = (): PlayedNote[] => quarters.map(note => ({ midi: note.midi, onsetSec: note.onsetSec }));
  // A response between two calls: heard from half a beat before it to half a beat after.
  const bar = { expected: quarters, barSec: BAR, fromSec: -0.5, toSec: 4.5 };

  it('calls a bar played as written all right', () => {
    const verdict = barVerdictOf(bar, playedAsWritten());
    expect(verdict.notes.map(note => note.mark)).toEqual(['right', 'right', 'right', 'right']);
    expect(verdict.accuracy).toBe(1);
    expect(verdict.extras).toBe(0);
    expect(verdict.meanOffsetMs).toBe(0);
  });

  it('calls a right pitch outside its window early or late, and reports by how much', () => {
    const played = playedAsWritten();
    played[1].onsetSec = 1.5;
    played[2].onsetSec = 1.55 + 0.05;
    played[3].onsetSec = 2.8;
    const verdict = barVerdictOf(bar, played);
    expect(verdict.notes.map(note => note.mark)).toEqual(['right', 'late', 'early', 'right']);
    expect(verdict.notes[1].offsetMs).toBe(500);
    expect(verdict.notes[2].offsetMs).toBe(-400);
    expect(verdict.accuracy).toBe(0.5);
    expect(verdict.meanOffsetMs).toBeCloseTo((0 + 500 - 400 - 200) / 4, 6);
  });

  it('calls the wrong note in the right place a wrong pitch', () => {
    const played = playedAsWritten();
    played[2].midi = 65;
    const verdict = barVerdictOf(bar, played);
    expect(verdict.notes[2]).toEqual({ mark: 'wrong', offsetMs: 0, playedMidi: 65 });
    expect(verdict.accuracy).toBe(0.75);
  });

  it('calls a note not played missed, and keeps the rest in step', () => {
    const played = playedAsWritten().filter((_, index) => index !== 1);
    const verdict = barVerdictOf(bar, played);
    expect(verdict.notes.map(note => note.mark)).toEqual(['right', 'missed', 'right', 'right']);
    expect(verdict.extras).toBe(0);
  });

  it('counts a note too many as an extra, apart from the accuracy', () => {
    const played = [...playedAsWritten(), { midi: 61, onsetSec: 1.5 }];
    const verdict = barVerdictOf(bar, played);
    expect(verdict.notes.every(note => note.mark === 'right')).toBeTrue();
    expect(verdict.extras).toBe(1);
    expect(verdict.accuracy).toBe(1);
  });

  it('takes a note an octave out as the right pitch: the detector\'s octave errors are not the player\'s', () => {
    const played = playedAsWritten();
    played[0].midi = 51;
    expect(barVerdictOf(bar, played).notes[0].mark).toBe('right');
  });

  it('calls a wrong note far from where it belonged a miss and an extra, not a wrong pitch', () => {
    const played = playedAsWritten();
    played[3] = { midi: 70, onsetSec: 3.9 };
    const verdict = barVerdictOf(bar, played);
    expect(verdict.notes[3].mark).toBe('missed');
    expect(verdict.extras).toBe(1);
  });

  it("ignores what was played outside the bar's own stretch of time - the next response's first note, say", () => {
    const played = [{ midi: 63, onsetSec: -0.6 }, ...playedAsWritten(), { midi: 63, onsetSec: 3.6 }];
    const verdict = barVerdictOf({ ...bar, toSec: 3.5 }, played);
    expect(verdict.extras).toBe(0);
    expect(verdict.accuracy).toBe(1);
  });

  it('keeps a fast run in order', () => {
    // 100 BPM, twelve sextuplets: 100 ms apart, right within 35 ms.
    const barSec = 2.4;
    const run: ExpectedNote[] = Array.from({ length: 12 }, (_, index) => ({ midi: 60 + (index % 5), onsetSec: index * 0.1, windowSec: 0.035 }));
    const jitter = [0.01, -0.02, 0.015, 0.0, -0.01, 0.02, 0.025, -0.015, 0.0, 0.01, -0.03, 0.02];
    const played = run.map((note, index) => ({ midi: note.midi, onsetSec: note.onsetSec + jitter[index] }));
    const verdict = barVerdictOf({ expected: run, barSec, fromSec: -0.05, toSec: 2.4 }, played);
    expect(verdict.accuracy).toBe(1);
  });

  it('calls a bar with nothing played all missed', () => {
    const verdict = barVerdictOf(bar, []);
    expect(verdict.notes.every(note => note.mark === 'missed')).toBeTrue();
    expect(verdict.accuracy).toBe(0);
    expect(verdict.meanOffsetMs).toBeNull();
  });
});
```

**Step 2: Run it to see it fail**

```powershell
cd client; npx ng test --watch=false --browsers=ChromeHeadless --include="src/app/services/workout-listen/verdict.spec.ts"
```

Expected: compile error - no `verdict`.

**Step 3: Implement**

```typescript
// src/app/services/workout-listen/verdict.ts
import { ExpectedNote, ListenBar } from './listen-bars';

/**
 * The per-bar verdict (W4, design Part 3): what Basic Pitch heard in a YOUR TURN bar, lined up against the call. Pure.
 *
 * A sequence alignment - the notes stay in order - that matches pitch and costs timing. Each expected note is matched
 * to one played note or missed; each played note left over is an extra, counted apart. The cheapest alignment wins:
 * - a right pitch costs its timing, 0 on the beat up to 1 at `reach`;
 * - a wrong pitch costs more than a miss, so it is only called where a played note sits where the expected one
 *   should, and a stray far off is a miss and an extra instead;
 * - nothing matches across more than `reach`, a beat.
 *
 * **Pitch is compared by pitch class.** Basic Pitch's octave errors on low strings are far commoner than a player
 * landing the right note an octave out inside a five-fret window, and calling them wrong would punish the detector's
 * mistakes. It also means a bass's low notes heard an octave up still count.
 */

export type NoteMark = 'right' | 'early' | 'late' | 'wrong' | 'missed';

export interface NoteVerdict {
  mark: NoteMark;
  /** How far the matched note landed from where it should, + late; null when missed. */
  offsetMs: number | null;
  /** What was played in its place; null when missed. */
  playedMidi: number | null;
}

export interface BarVerdict {
  notes: NoteVerdict[];
  /** Played notes matched to nothing. */
  extras: number;
  /** The share of expected notes right. */
  accuracy: number;
  /** The mean offset of the notes played at the right pitch, + late; null when there were none. Reported apart. */
  meanOffsetMs: number | null;
}

/** A note Basic Pitch heard, its onset from the bar's start, the calibrated latency taken off. */
export interface PlayedNote {
  midi: number;
  onsetSec: number;
}

const COST = { missed: 1, extra: 0.4, wrongBase: 1.2, wrongTiming: 0.3 } as const;

/** Lines `played` up against the bar's expected notes. Only what was played in the bar's own stretch of time counts. */
export function barVerdictOf(bar: Pick<ListenBar, 'expected' | 'barSec' | 'fromSec' | 'toSec'>, played: readonly PlayedNote[]): BarVerdict {
  const { expected, barSec, fromSec, toSec } = bar;
  const reach = barSec / 4;
  const heard = [...played].filter(note => note.onsetSec >= fromSec && note.onsetSec < toSec).sort((a, b) => a.onsetSec - b.onsetSec);

  const rows = expected.length + 1;
  const columns = heard.length + 1;
  // cost[i][j]: the cheapest alignment of the first i expected notes with the first j heard.
  const cost = Array.from({ length: rows }, () => new Float64Array(columns));
  const step = Array.from({ length: rows }, () => new Uint8Array(columns));
  const MATCH = 1;
  const MISS = 2;
  const EXTRA = 3;
  for (let i = 1; i < rows; i++) {
    cost[i][0] = i * COST.missed;
    step[i][0] = MISS;
  }
  for (let j = 1; j < columns; j++) {
    cost[0][j] = j * COST.extra;
    step[0][j] = EXTRA;
  }
  for (let i = 1; i < rows; i++) {
    for (let j = 1; j < columns; j++) {
      const pairing = pairingCostOf(expected[i - 1], heard[j - 1], reach);
      const options: [number, number][] = [
        [cost[i - 1][j - 1] + pairing, MATCH],
        [cost[i - 1][j] + COST.missed, MISS],
        [cost[i][j - 1] + COST.extra, EXTRA]
      ];
      const [best, move] = options.reduce((a, b) => (b[0] < a[0] ? b : a));
      cost[i][j] = best;
      step[i][j] = move;
    }
  }

  const notes: NoteVerdict[] = new Array(expected.length);
  let extras = 0;
  let i = expected.length;
  let j = heard.length;
  while (i > 0 || j > 0) {
    const move = step[i][j];
    if (move === MATCH) {
      notes[i - 1] = verdictOf(expected[i - 1], heard[j - 1]);
      i--;
      j--;
    } else if (move === MISS) {
      notes[i - 1] = { mark: 'missed', offsetMs: null, playedMidi: null };
      i--;
    } else {
      extras++;
      j--;
    }
  }

  const right = notes.filter(note => note.mark === 'right').length;
  const offsets = notes.filter(note => note.mark === 'right' || note.mark === 'early' || note.mark === 'late').map(note => note.offsetMs ?? 0);
  return {
    notes,
    extras,
    accuracy: expected.length ? right / expected.length : 0,
    meanOffsetMs: offsets.length ? offsets.reduce((sum, offset) => sum + offset, 0) / offsets.length : null
  };
}

function pairingCostOf(expected: ExpectedNote, played: PlayedNote, reach: number): number {
  const distance = Math.abs(played.onsetSec - expected.onsetSec);
  if (distance > reach) return Infinity;
  const timing = distance / reach;
  return samePitchClass(expected.midi, played.midi) ? timing : COST.wrongBase + COST.wrongTiming * timing;
}

function verdictOf(expected: ExpectedNote, played: PlayedNote): NoteVerdict {
  const offsetSec = played.onsetSec - expected.onsetSec;
  const offsetMs = Math.round(offsetSec * 1000);
  if (!samePitchClass(expected.midi, played.midi)) return { mark: 'wrong', offsetMs, playedMidi: played.midi };
  const mark: NoteMark = Math.abs(offsetSec) <= expected.windowSec ? 'right' : offsetSec < 0 ? 'early' : 'late';
  return { mark, offsetMs, playedMidi: played.midi };
}

export function samePitchClass(a: number, b: number): boolean {
  return (((a - b) % 12) + 12) % 12 === 0;
}
```

**Step 4: Run it to see it pass** - the same command; 10 specs pass.

**Step 5: Commit**

```powershell
cd client; git add src/app/services/workout-listen/verdict.ts src/app/services/workout-listen/verdict.spec.ts
```

Commit message (never stage `client/yarn.lock`):

```
feat: Judge a played bar against its call, note by note

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

---

### Task 8: Light the call live

For feel only: the rules under **Decisions**. The verdict replaces them.

**Files:**
- Create: `client/src/app/services/workout-listen/live-marks.ts`
- Test: `client/src/app/services/workout-listen/live-marks.spec.ts`

**Step 1: Write the failing test**

```typescript
// src/app/services/workout-listen/live-marks.spec.ts
import { liveMarksAfter, liveMarksOf } from './live-marks';

describe('liveMarksAfter', () => {
  const expected = [63, 64, 66, 68].map((midi, index) => ({ midi, onsetSec: index, windowSec: 0.35 }));

  it('lights the expected next note green for a hit and red for a wrong pitch, in order', () => {
    let marks = liveMarksOf(4);
    marks = liveMarksAfter(marks, expected, { midi: 63 });
    marks = liveMarksAfter(marks, expected, { midi: 65 });
    marks = liveMarksAfter(marks, expected, { midi: 78 });
    expect(marks.marks).toEqual(['hit', 'wrong', 'hit', null]);
    expect(marks.next).toBe(3);
  });

  it('takes a note from elsewhere in the call as the tracker catching a neighbour, not a wrong note', () => {
    // 68 is the call's fourth note: three ahead of the first, out of reach.
    const marks = liveMarksOf(4);
    expect(liveMarksAfter(marks, expected, { midi: 68 })).toBe(marks);
  });

  it('takes the note just lit, heard again, as it ringing on', () => {
    let marks = liveMarksAfter(liveMarksOf(4), expected, { midi: 63 });
    marks = liveMarksAfter(marks, expected, { midi: 63 });
    expect(marks.marks).toEqual(['hit', null, null, null]);
    expect(marks.next).toBe(1);
  });

  it('catches up when the tracker missed a note in a fast run, leaving the missed one unlit', () => {
    let marks = liveMarksAfter(liveMarksOf(4), expected, { midi: 63 });
    marks = liveMarksAfter(marks, expected, { midi: 66 });
    expect(marks.marks).toEqual(['hit', null, 'hit', null]);
    expect(marks.next).toBe(3);
  });

  it('takes no notice of notes after the last', () => {
    const marks = liveMarksAfter(liveMarksOf(1), expected.slice(0, 1), { midi: 63 });
    expect(liveMarksAfter(marks, expected.slice(0, 1), { midi: 70 })).toBe(marks);
  });
});
```

**Step 2: Run it to see it fail**

```powershell
cd client; npx ng test --watch=false --browsers=ChromeHeadless --include="src/app/services/workout-listen/live-marks.spec.ts"
```

Expected: compile error - no `live-marks`.

**Step 3: Implement**

```typescript
// src/app/services/workout-listen/live-marks.ts
import { ExpectedNote } from './listen-bars';
import { samePitchClass } from './verdict';

/**
 * The live marks (W4, design Part 3): during YOUR TURN the call's notes light again one by one as you play - green for
 * the expected next note, red for a wrong pitch. For feel only; the verdict replaces them. Pure.
 */

export type LiveMark = 'hit' | 'wrong' | null;

export interface LiveMarks {
  marks: LiveMark[];
  /** The expected note the next one played is taken as. */
  next: number;
}

export function liveMarksOf(count: number): LiveMarks {
  return { marks: new Array<LiveMark>(count).fill(null), next: 0 };
}

/** Expected notes looked ahead to: a tracker that missed a note in a fast run catches up on the next. */
const LOOK_AHEAD = 2;

/**
 * The marks after a tracked note heard in the bar. Forgiving, because the tracker is quick and rough - in a sextuplet
 * run its 93 ms frame still holds the note before:
 * - the note just lit, heard again, is that note ringing on, and changes nothing;
 * - a note matching one of the next `LOOK_AHEAD + 1` expected lights that one, and leaves any it skipped unlit;
 * - a note from elsewhere in the call is the frame catching a neighbour, and changes nothing;
 * - only a note the call does not hold at all - a ♮4 for the ♯4 - is wrong, on the next.
 * After the last expected note is marked, nothing changes.
 */
export function liveMarksAfter(marks: LiveMarks, expected: readonly ExpectedNote[], note: { midi: number }): LiveMarks {
  if (marks.next >= expected.length) return marks;
  const previous = marks.next - 1;
  if (previous >= 0 && marks.marks[previous] === 'hit' && samePitchClass(expected[previous].midi, note.midi)) return marks;
  const next = [...marks.marks];
  for (let ahead = 0; ahead <= LOOK_AHEAD && marks.next + ahead < expected.length; ahead++) {
    if (samePitchClass(expected[marks.next + ahead].midi, note.midi)) {
      next[marks.next + ahead] = 'hit';
      return { marks: next, next: marks.next + ahead + 1 };
    }
  }
  if (expected.some(candidate => samePitchClass(candidate.midi, note.midi))) return marks;
  next[marks.next] = 'wrong';
  return { marks: next, next: marks.next + 1 };
}
```

**Step 4: Run it to see it pass** - the same command; 5 specs pass.

**Step 5: Commit**

```powershell
cd client; git add src/app/services/workout-listen/live-marks.ts src/app/services/workout-listen/live-marks.spec.ts
```

Commit message (never stage `client/yarn.lock`):

```
feat: Light the call's notes live as they are played

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

---

### Task 9: Line song time up with the mic's

The player reports song time against `performance.now()`; the mic's blocks carry its context's time. The median of
the last 40 offsets maps one onto the other.

**Files:**
- Create: `client/src/app/services/workout-listen/listen-clock.ts`
- Test: `client/src/app/services/workout-listen/listen-clock.spec.ts`

**Step 1: Write the failing test**

```typescript
// src/app/services/workout-listen/listen-clock.spec.ts
import { SongClock, contextTimeAt, medianOf } from './listen-clock';

describe('SongClock', () => {
  it('maps song time into the mic\'s time by the median offset, so a late report does not move it', () => {
    const clock = new SongClock();
    expect(clock.contextTimeOf(1)).toBeNull();
    // The mic context reads 100.0 s when performance.now() reads 50 000 ms.
    const pair = { contextTime: 100, performanceTime: 50_000 };
    clock.note({ timeMs: 0, playing: true, stampMs: 50_000 }, pair);
    clock.note({ timeMs: 500, playing: true, stampMs: 50_500 }, pair);
    clock.note({ timeMs: 1000, playing: true, stampMs: 51_080 }, pair); // 80 ms late
    expect(clock.contextTimeOf(2)).toBeCloseTo(102, 6);
  });

  it('skips reports while stopped, and forgets on reset', () => {
    const clock = new SongClock();
    const pair = { contextTime: 0, performanceTime: 0 };
    clock.note({ timeMs: 0, playing: false, stampMs: 1000 }, pair);
    expect(clock.offsetSec).toBeNull();
    clock.note({ timeMs: 0, playing: true, stampMs: 1000 }, pair);
    expect(clock.offsetSec).toBe(1);
    clock.reset();
    expect(clock.offsetSec).toBeNull();
  });

  it('reads a context\'s time off a paired timestamp', () => {
    expect(contextTimeAt(1500, { contextTime: 3, performanceTime: 1000 })).toBe(3.5);
    expect(medianOf([3, 1, 2, 10])).toBe(2.5);
  });
});
```

**Step 2: Run it to see it fail**

```powershell
cd client; npx ng test --watch=false --browsers=ChromeHeadless --include="src/app/services/workout-listen/listen-clock.spec.ts"
```

Expected: compile error - no `listen-clock`.

**Step 3: Implement**

```typescript
// src/app/services/workout-listen/listen-clock.ts
import { PlaybackClock } from '../workout-stage';

/**
 * Song time to microphone time (W4). alphaTab plays in its own audio context and reports where it is in song time; the
 * microphone is recorded in another, in that context's time. Both are tied to `performance.now()`: the player's
 * reports are stamped with it, and the mic context pairs its time with it. So each report while playing gives the
 * offset between the two clocks, and the median of the recent ones - reports arrive with tens of milliseconds of
 * jitter - is the offset used. Pure, but for the history it keeps.
 *
 * The calibrated latency is added on top: the offset says when alphaTab played a note, the latency how much later the
 * player is heard playing back along with it.
 */

/** A context's time paired with `performance.now()` at the same instant: `AudioContext.getOutputTimestamp()`. */
export interface ClockPair {
  /** Seconds. */
  contextTime: number;
  /** Milliseconds. */
  performanceTime: number;
}

/** The context's time at `performanceMs`. */
export function contextTimeAt(performanceMs: number, pair: ClockPair): number {
  return pair.contextTime + (performanceMs - pair.performanceTime) / 1000;
}

/** Reports kept: about two seconds of alphaTab's. */
const KEPT = 40;

export class SongClock {
  private offsets: number[] = [];

  /** Takes a player report, with the mic context's clock read now. Reports while stopped say nothing and are skipped. */
  note(clock: PlaybackClock, pair: ClockPair): void {
    if (!clock.playing) return;
    this.offsets.push(contextTimeAt(clock.stampMs, pair) - clock.timeMs / 1000);
    if (this.offsets.length > KEPT) this.offsets.shift();
  }

  /** Forgets the history: playback restarted, or the player seeked. */
  reset(): void {
    this.offsets = [];
  }

  /** Mic context time minus song time; null before any report. */
  get offsetSec(): number | null {
    return this.offsets.length ? medianOf(this.offsets) : null;
  }

  /** Where song time `songSec` falls in the mic context, or null before any report. */
  contextTimeOf(songSec: number): number | null {
    const offset = this.offsetSec;
    return offset === null ? null : songSec + offset;
  }
}

export function medianOf(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}
```

**Step 4: Run it to see it pass** - the same command; 3 specs pass.

**Step 5: Commit**

```powershell
cd client; git add src/app/services/workout-listen/listen-clock.ts src/app/services/workout-listen/listen-clock.spec.ts
```

Commit message (never stage `client/yarn.lock`):

```
feat: Line song time up with the mic's

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

---

### Task 10: Work out a calibration

From what the quiet bar, the chord bar and the clicks recorded: the latency, the floor and whether the mic hears the
chord track. Too few answers, or answers spread over more than 60 ms, ask for it again.

**Files:**
- Create: `client/src/app/services/workout-listen/calibration.ts`
- Test: `client/src/app/services/workout-listen/calibration.spec.ts`

**Step 1: Write the failing test**

```typescript
// src/app/services/workout-listen/calibration.spec.ts
import { calibrationOf } from './calibration';
import { TrackedHop } from './pitch-tracker';

describe('calibrationOf', () => {
  const quiet: TrackedHop[] = Array.from({ length: 100 }, (_, index) => ({ timeSec: index / 86, levelDb: -62 + (index % 5), midi: null }));
  const silentChord: TrackedHop[] = quiet.map(hop => ({ ...hop }));
  const clickTimes = Array.from({ length: 8 }, (_, index) => 10 + index * 0.6);
  const answered = (delays: readonly number[]) => delays.map((delay, index) => ({ midi: 64, timeSec: clickTimes[index] + delay }));

  it('measures the round trip as the median of the answers, and the floor over the quiet room', () => {
    const result = calibrationOf({ quiet, chord: silentChord, clickTimes, played: answered([0.12, 0.13, 0.11, 0.12, 0.14, 0.12, 0.1, 0.13]) });
    expect('calibration' in result).toBeTrue();
    if (!('calibration' in result)) return;
    expect(result.calibration.latencySec).toBeCloseTo(0.12, 6);
    expect(result.calibration.floorDb).toBe(-58 + 6);
    expect(result.calibration.bleed).toBeFalse();
  });

  it('hears the chord through the mic as bleed', () => {
    const chord = quiet.map(hop => ({ ...hop, levelDb: -30, midi: 57 }));
    const result = calibrationOf({ quiet, chord, clickTimes, played: answered([0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1]) });
    expect('calibration' in result && result.calibration.bleed).toBeTrue();
  });

  it('asks again when too few clicks are answered, or the answers are all over the place', () => {
    const few = calibrationOf({ quiet, chord: silentChord, clickTimes, played: answered([0.1, 0.1, 0.1]) });
    expect('problem' in few).toBeTrue();
    const scattered = calibrationOf({ quiet, chord: silentChord, clickTimes, played: answered([0.0, 0.3, -0.1, 0.4, 0.05, 0.35, -0.12, 0.2]) });
    expect('problem' in scattered).toBeTrue();
  });
});
```

**Step 2: Run it to see it fail**

```powershell
cd client; npx ng test --watch=false --browsers=ChromeHeadless --include="src/app/services/workout-listen/calibration.spec.ts"
```

Expected: compile error - no `calibration`.

**Step 3: Implement**

```typescript
// src/app/services/workout-listen/calibration.ts
import { medianOf } from './listen-clock';
import { TrackedHop, TrackedNote } from './pitch-tracker';

/**
 * Calibration, once per device (W4, design Part 3). Three short takes, all through the workout's own player so its
 * buffering is measured with everything else:
 * 1. **Quiet** - nothing plays, you play nothing: the room's level sets the noise floor.
 * 2. **Chord** - a chord plays, you play nothing: if the mic hears it, the chord track would be heard through
 *    YOUR TURN, so headphones are suggested.
 * 3. **Clicks** - eight clicks play, you play one note with each: the median of how late your notes land is the round
 *    trip, alphaTab's buffer to your ear to your hand to the mic.
 * Pure: the takes in, the calibration out.
 */

export interface Calibration {
  /** How much later than alphaTab's song time a note played along with it is heard. */
  latencySec: number;
  /** Hops quieter than this are silence. */
  floorDb: number;
  /** The mic heard the chord: use headphones. */
  bleed: boolean;
}

export interface CalibrationTakes {
  quiet: readonly TrackedHop[];
  chord: readonly TrackedHop[];
  /** When each click was played, mapped into the mic's time. */
  clickTimes: readonly number[];
  /** What was heard during the clicks, in the mic's time. */
  played: readonly TrackedNote[];
}

export type CalibrationResult = { calibration: Calibration } | { problem: string };

/** Clicks that have to be answered: six of eight. */
export const CLICKS_NEEDED = 6;
/** A note is taken as answering a click from 150 ms before it to 450 ms after. */
const ANSWER_WINDOW = { before: 0.15, after: 0.45 } as const;
/** Answers wider apart than this, around their median, were not played with the clicks. */
const MAX_SPREAD_SEC = 0.06;
/** The floor sits this far over the quiet room's loud end, so the room is never heard as a note. */
const FLOOR_MARGIN_DB = 6;
/** The floor is never set lower than this: a perfectly quiet input would otherwise hear its own dither. */
const LOWEST_FLOOR_DB = -70;
/** The chord bleeds when a pitch is heard over the floor in this share of its hops. */
const BLEED_SHARE = 0.25;

export function calibrationOf(takes: CalibrationTakes): CalibrationResult {
  const quietLevels = takes.quiet.map(hop => hop.levelDb).filter(Number.isFinite);
  const floorDb = Math.max(LOWEST_FLOOR_DB, (quietLevels.length ? percentileOf(quietLevels, 0.9) : LOWEST_FLOOR_DB) + FLOOR_MARGIN_DB);

  const heard = takes.chord.filter(hop => hop.midi !== null && hop.levelDb > floorDb).length;
  const bleed = takes.chord.length > 0 && heard / takes.chord.length >= BLEED_SHARE;

  const answers: number[] = [];
  for (const click of takes.clickTimes) {
    const answer = takes.played
      .map(note => note.timeSec - click)
      .filter(delay => delay >= -ANSWER_WINDOW.before && delay <= ANSWER_WINDOW.after)
      .sort((a, b) => Math.abs(a) - Math.abs(b))[0];
    if (answer !== undefined) answers.push(answer);
  }
  if (answers.length < CLICKS_NEEDED) {
    return { problem: `Heard ${answers.length} of ${takes.clickTimes.length} clicks answered - play one note on each click.` };
  }
  const latencySec = medianOf(answers);
  const spread = medianOf(answers.map(answer => Math.abs(answer - latencySec)));
  if (spread > MAX_SPREAD_SEC) {
    return { problem: 'Your notes and the clicks did not line up - play one note on each click, as it sounds.' };
  }
  return { calibration: { latencySec, floorDb, bleed } };
}

/** The value `share` of the way up `values`. */
export function percentileOf(values: readonly number[], share: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))];
}
```

**Step 4: Run it to see it pass** - the same command; 3 specs pass.

**Step 5: Commit**

```powershell
cd client; git add src/app/services/workout-listen/calibration.ts src/app/services/workout-listen/calibration.spec.ts
```

Commit message (never stage `client/yarn.lock`):

```
feat: Calibrate the mic - latency, room floor and bleed

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

---

### Task 11: Write the calibration as five bars

Cut from the exercise on screen, so it is in the instrument's register and plays through the same player and sound:
the call bar's chord for the bleed bar, the call bar's first note for the clicks. The exercise itself is left as it
was.

**Files:**
- Create: `client/src/app/services/workout-listen/calibration-view.ts`
- Test: `client/src/app/services/workout-listen/calibration-view.spec.ts`

**Step 1: Write the failing test**

```typescript
// src/app/services/workout-listen/calibration-view.spec.ts
import { modeWorkout } from '../mode-workout';
import { workoutInputsOf, workoutScalesOf } from '../mode-workout.spec-helper';
import { exerciseViewOf } from '../workout-views';
import { CALIBRATION_TEMPO, calibrationPlanOf } from './calibration-view';

describe('calibrationPlanOf', () => {
  const A = 9;
  const workout = modeWorkout(workoutInputsOf('lydian', A, 'guitar'), workoutScalesOf('lydian', A));
  const plan = calibrationPlanOf(exerciseViewOf(workout, 1));
  const [exercise, chords] = plan.view.score.tracks;
  const beatsOf = (bars: typeof exercise.staves[0]['bars'], bar: number) => bars[bar].voices[0].beats;

  it('plays five bars: quiet, a chord, eight clicks, and room after', () => {
    expect(plan.view.score.masterBars.length).toBe(5);
    expect(plan.view.score.tempo).toBe(CALIBRATION_TEMPO);
    expect(beatsOf(exercise.staves[0].bars, 0).every(beat => beat.isRest)).toBeTrue();
    expect(beatsOf(chords.staves[0].bars, 0).every(beat => beat.isRest)).toBeTrue();
    expect(beatsOf(chords.staves[0].bars, 1).some(beat => !beat.isRest)).toBeTrue();
    expect(beatsOf(exercise.staves[0].bars, 1).every(beat => beat.isRest)).toBeTrue();
  });

  it('clicks on one pitch, a quarter note at a time, over silence', () => {
    for (const bar of [2, 3]) {
      const beats = beatsOf(exercise.staves[0].bars, bar);
      expect(beats.length).toBe(4);
      expect(new Set(beats.map(beat => JSON.stringify(beat.notes[0]?.pitch))).size).toBe(1);
      expect(beats.every(beat => beat.duration === 4 && !beat.isRest && beat.lyrics === null)).toBeTrue();
      expect(beatsOf(chords.staves[0].bars, bar).every(beat => beat.isRest)).toBeTrue();
    }
  });

  it('times the takes and the clicks at its own tempo', () => {
    const beat = 60 / CALIBRATION_TEMPO;
    expect(plan.clickSec.length).toBe(8);
    expect(plan.clickSec[0]).toBeCloseTo(8 * beat, 6);
    expect(plan.clickSec[7]).toBeCloseTo(15 * beat, 6);
    expect(plan.chord.toSec).toBeCloseTo(8 * beat, 6);
    expect(plan.endSec).toBeCloseTo(20 * beat, 6);
  });

  it('leaves the exercise it was cut from as it was', () => {
    const view = exerciseViewOf(workout, 1);
    const before = JSON.stringify(view.score);
    calibrationPlanOf(view);
    expect(JSON.stringify(view.score)).toBe(before);
  });
});
```

**Step 2: Run it to see it fail**

```powershell
cd client; npx ng test --watch=false --browsers=ChromeHeadless --include="src/app/services/workout-listen/calibration-view.spec.ts"
```

Expected: compile error - no `calibration-view`.

**Step 3: Implement**

```typescript
// src/app/services/workout-listen/calibration-view.ts
import { BarDoc } from '../../models/composer.model';
import { WorkoutView } from '../workout-views';

/**
 * What calibration plays (W4): five bars cut from an exercise's own view, so they come through the workout's own
 * player, buffering and all. Pure.
 *
 * | bar | exercise track | chords track | you |
 * |---|---|---|---|
 * | 0 | rest | rest | stay quiet: the room's level |
 * | 1 | rest | the loop's first chord | stay quiet: does the mic hear it? |
 * | 2-3 | eight quarter-note clicks | rest | one note on each click |
 * | 4 | rest | rest | - room for the last answer |
 */

export interface CalibrationPlan {
  view: WorkoutView;
  tempo: number;
  /** The quiet take, in song seconds: the first bar, less a moment to settle. */
  quiet: { fromSec: number; toSec: number };
  chord: { fromSec: number; toSec: number };
  /** When each click sounds, in song seconds. */
  clickSec: number[];
  /** When the plan has played out. */
  endSec: number;
}

/** Brisk enough to keep it short, slow enough to answer each click with a pick. */
export const CALIBRATION_TEMPO = 90;

const BEATS_PER_BAR = 4;
const SETTLE_SEC = 0.3;
const QUIET_BAR = 0;
const CHORD_BAR = 1;
const CLICK_BARS = [2, 3];
const BAR_COUNT = 5;

/** The calibration plan from `view` - any exercise's: its lead-in rests, its first call, and the chord under it. */
export function calibrationPlanOf(view: WorkoutView): CalibrationPlan {
  const [exercise, chords] = view.score.tracks;
  const exerciseBars = exercise.staves[0].bars;
  const chordBars = chords.staves[0].bars;
  const rest = exerciseBars[0];
  const chordRest = chordBars[0];
  const callBar = view.notes.findIndex(notes => notes !== null);
  const clicks = clickBarOf(exerciseBars[callBar]);

  const exerciseOut: BarDoc[] = [rest, rest, clicks, clicks, rest].map(bar => structuredClone(bar));
  const chordsOut: BarDoc[] = [chordRest, chordBars[callBar], chordRest, chordRest, chordRest].map(bar => structuredClone(bar));
  const score = view.score;
  const beatSec = 60 / CALIBRATION_TEMPO;
  const barSec = BEATS_PER_BAR * beatSec;

  return {
    view: {
      score: {
        ...score,
        title: 'Calibration',
        tempo: CALIBRATION_TEMPO,
        masterBars: score.masterBars.slice(0, BAR_COUNT).map(bar => ({ ...bar, section: null })),
        tracks: [
          { ...exercise, staves: [{ ...exercise.staves[0], bars: exerciseOut }] },
          { ...chords, staves: [{ ...chords.staves[0], bars: chordsOut }] }
        ]
      },
      frames: new Array(BAR_COUNT).fill(null),
      notes: new Array(BAR_COUNT).fill(null),
      windows: new Array(BAR_COUNT).fill(null),
      chordIndices: new Array(BAR_COUNT).fill(null)
    },
    tempo: CALIBRATION_TEMPO,
    quiet: { fromSec: QUIET_BAR * barSec + SETTLE_SEC, toSec: (QUIET_BAR + 1) * barSec },
    chord: { fromSec: CHORD_BAR * barSec + SETTLE_SEC, toSec: (CHORD_BAR + 1) * barSec },
    clickSec: CLICK_BARS.flatMap(bar => Array.from({ length: BEATS_PER_BAR }, (_, beat) => bar * barSec + beat * beatSec)),
    endSec: BAR_COUNT * barSec
  };
}

/** Four quarter notes of one pitch - the call's first - with nothing written on them: a click track. */
function clickBarOf(call: BarDoc): BarDoc {
  const voice = call.voices[0];
  const first = voice.beats[0];
  const click = { ...structuredClone(first), duration: 4 as const, dots: 0, tuplet: null, lyrics: null, text: null, effects: { ...first.effects, pickStroke: 'none' as const } };
  return { ...call, voices: [{ ...voice, beats: Array.from({ length: BEATS_PER_BAR }, () => structuredClone(click)) }, ...call.voices.slice(1)] };
}
```

**Step 4: Run it to see it pass** - the same command; 4 specs pass.

**Step 5: Commit**

```powershell
cd client; git add src/app/services/workout-listen/calibration-view.ts src/app/services/workout-listen/calibration-view.spec.ts
```

Commit message (never stage `client/yarn.lock`):

```
feat: Write the calibration as five bars the player plays

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

---

### Task 12: Listen through the mic

The listener and what it runs: the messages between page and worker, the inline capture worklet, the listening worker,
and the service. Provided by the page, so leaving the page lets go of the mic.

The worker restarts its stream on a gap of more than 50 ms in the blocks' times; resamples each block into the ring and
the tracker; posts what it heard; and answers a slice request by ring index, `round((t - streamStart) * 22050)` from
the ring's base.

The spec covers the service's own decisions with a silent stand-in stream and a context that is never resumed - so it
never reaches Basic Pitch, which its own specs and Task 15 cover.

**Files:**
- Create: `client/src/app/services/workout-listen/listen-protocol.ts`
- Create: `client/src/app/services/workout-listen/capture-worklet.ts`
- Create: `client/src/app/workers/listen.worker.ts`
- Create: `client/src/app/services/workout-listen/workout-listener.service.ts`
- Test: `client/src/app/services/workout-listen/workout-listener.service.spec.ts`

**Step 1: Write the failing test**

```typescript
// src/app/services/workout-listen/workout-listener.service.spec.ts
import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { PlaybackClock } from '../workout-stage';
import { Calibration } from './calibration';
import { ListenBar } from './listen-bars';
import { CALIBRATION_STORAGE_KEY, WorkoutListenerService } from './workout-listener.service';

/**
 * The listener's own decisions: what it says when the mic is refused, whether it asks for calibration, and when a bar
 * is pending or cannot be judged. The mic is a silent stand-in stream and the audio context is never resumed, so no
 * verdict is ever reached here - Basic Pitch's side is proven by its own specs and in the browser (the plan's last
 * task).
 */
describe('WorkoutListenerService', () => {
  let listener: WorkoutListenerService;
  let standIn: AudioContext;

  // 100 BPM: bar 2 of the view, a response of four quarters.
  const bar: ListenBar = {
    bar: 2,
    attempt: 1,
    startSec: 4.8,
    barSec: 2.4,
    expected: [63, 61, 63, 64].map((midi, index) => ({ midi, onsetSec: index * 0.6, windowSec: 0.21 })),
    fromSec: -0.3,
    toSec: 2.7
  };
  const at = (timeMs: number, playing = true): PlaybackClock => ({ timeMs, playing, stampMs: performance.now() });
  const calibration: Calibration = { latencySec: 0.1, floorDb: -60, bleed: false };

  beforeEach(() => {
    localStorage.removeItem(CALIBRATION_STORAGE_KEY);
    TestBed.configureTestingModule({ providers: [WorkoutListenerService] });
    listener = TestBed.inject(WorkoutListenerService);
    standIn = new AudioContext();
    // A context nobody has clicked for stays suspended, and resume() would wait for a click that never comes.
    spyOn(AudioContext.prototype, 'resume').and.resolveTo();
  });

  afterEach(() => {
    listener.ngOnDestroy();
    void standIn.close();
    localStorage.removeItem(CALIBRATION_STORAGE_KEY);
  });

  /** The stand-in mic. Returns its device id: calibrations are kept by it. */
  const micGives = (): string => {
    const stream = standIn.createMediaStreamDestination().stream;
    spyOn(navigator.mediaDevices, 'getUserMedia').and.resolveTo(stream);
    return stream.getAudioTracks()[0]?.getSettings().deviceId || 'default';
  };
  const keep = (deviceId: string): void => localStorage.setItem(CALIBRATION_STORAGE_KEY, JSON.stringify({ [deviceId]: calibration }));

  it('says listening is off, and the workout plays on, when the mic is refused', async () => {
    spyOn(navigator.mediaDevices, 'getUserMedia').and.rejectWith(new DOMException('no', 'NotAllowedError'));
    await listener.start();
    expect(listener.snapshot.status).toBe('denied');
    expect(listener.snapshot.message).toContain('not allowed');
  });

  it('says why when there is no mic to open', async () => {
    spyOn(navigator.mediaDevices, 'getUserMedia').and.rejectWith(new DOMException('none', 'NotFoundError'));
    await listener.start();
    expect(listener.snapshot.status).toBe('failed');
    expect(listener.snapshot.message).toContain('No microphone could be opened');
  });

  it('asks for calibration on a mic it has none for, and asks for the mic with the processing off', async () => {
    micGives();
    await listener.start();
    expect(listener.snapshot.status).toBe('needsCalibration');
    const constraints = (navigator.mediaDevices.getUserMedia as jasmine.Spy).calls.mostRecent().args[0] as MediaStreamConstraints;
    expect(constraints.audio).toEqual(jasmine.objectContaining({ echoCancellation: false, noiseSuppression: false, autoGainControl: false }));
  });

  it("listens at once on a mic it kept a calibration for, and lets go of it on stop", async () => {
    keep(micGives());
    await listener.start();
    expect(listener.snapshot.status).toBe('listening');
    expect(listener.snapshot.calibration).toEqual(calibration);
    listener.stop();
    expect(listener.snapshot.status).toBe('off');
  });

  describe('following the player', () => {
    let clock$: Subject<PlaybackClock>;

    beforeEach(async () => {
      keep(micGives());
      await listener.start();
      clock$ = new Subject<PlaybackClock>();
      listener.follow(clock$);
      listener.listenTo([bar]);
    });

    it('marks a response pending, with its live marks cleared, as it begins', () => {
      clock$.next(at(4000));
      expect(listener.snapshot.verdicts[2]).toBeUndefined();
      clock$.next(at(4600));
      expect(listener.snapshot.verdicts[2]).toEqual({ state: 'pending' });
      expect(listener.snapshot.live[2].marks).toEqual([null, null, null, null]);
    });

    it('calls a bar stopped part way through unavailable, not wrong', () => {
      clock$.next(at(4600));
      clock$.next(at(5500));
      clock$.next(at(5500, false));
      expect(listener.snapshot.verdicts[2]).toEqual({ state: 'unavailable', reason: 'Stopped before the bar ended.' });
    });

    it('takes a pause and resume as one pass, and the loop coming round as another', () => {
      clock$.next(at(4600));
      clock$.next(at(5000, false));
      // Paused before the bar's last beat: no verdict for it.
      expect(listener.snapshot.verdicts[2].state).toBe('unavailable');
      clock$.next(at(5000));
      expect(listener.snapshot.verdicts[2].state).toBe('unavailable');
      // The loop comes round and the bar begins again: a new attempt.
      clock$.next(at(500));
      clock$.next(at(4600));
      expect(listener.snapshot.verdicts[2]).toEqual({ state: 'pending' });
    });

    it('clears the marks when the bars change', () => {
      clock$.next(at(4600));
      listener.listenTo([bar]);
      expect(listener.snapshot.verdicts).toEqual({});
      expect(listener.snapshot.live).toEqual({});
    });
  });
});
```

**Step 2: Run it to see it fail**

```powershell
cd client; npx ng test --watch=false --browsers=ChromeHeadless --include="src/app/services/workout-listen/workout-listener.service.spec.ts"
```

Expected: compile error - no `workout-listener.service`.

**Step 3: Implement**

```typescript
// src/app/services/workout-listen/listen-protocol.ts
import { TrackedHop, TrackedNote } from './pitch-tracker';

/**
 * The listening worker's messages (W4). The capture worklet posts the mic to the worker directly, over a
 * `MessagePort` handed to both, so the samples never cross the main thread; the main thread only starts it, moves the
 * floor, and asks for slices.
 */

/** From the capture worklet: a block of the mic at the context's rate, and the context time of its first sample. */
export interface CapturedBlock {
  samples: Float32Array;
  timeSec: number;
}

export type ListenRequest =
  | { type: 'start'; port: MessagePort; sampleRate: number; floorDb: number }
  | { type: 'floor'; floorDb: number }
  /** The mic between two context times, at `DETECTION_SAMPLE_RATE`: a YOUR TURN bar, for its verdict. */
  | { type: 'slice'; id: number; fromSec: number; toSec: number };

export type ListenReply =
  /** What the tracker heard in the last block, in context seconds. */
  | { type: 'heard'; notes: TrackedNote[]; hops: TrackedHop[] }
  | { type: 'slice'; id: number; audio: Float32Array };

/** Seconds of the mic kept for slicing: a bar at the slowest tempo, twice over, and the verdict queue's slack. */
export const KEPT_SECONDS = 40;

/** A gap in the blocks longer than this restarts the stream: the context was suspended, or blocks were dropped. */
export const GAP_SEC = 0.05;
```

```typescript
// src/app/services/workout-listen/capture-worklet.ts
/**
 * The capture worklet (W4): the smallest `AudioWorkletProcessor` that will do - it copies the mic's first channel into
 * blocks of 1024 samples and posts each, with the context time of its first sample, down a port to the listening
 * worker. Everything else happens there.
 *
 * **Why it is a string.** The design put YIN in the worklet. Angular's browser builder bundles `new Worker(new
 * URL(...))` into a chunk of its own but has no such rule for `audioWorklet.addModule`, so a worklet written in
 * TypeScript would never reach the build. A worklet that only copies needs nothing imported, so it is written as
 * JavaScript here and loaded from a Blob URL - and YIN runs in a Web Worker, which the builder does bundle. That is the
 * design's correction.
 */
export const CAPTURE_PROCESSOR = 'workout-capture';

const BLOCK = 1024;

const SOURCE = `
class CaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.out = null;
    this.block = new Float32Array(${BLOCK});
    this.filled = 0;
    this.startFrame = 0;
    this.port.onmessage = event => { this.out = event.data.port; };
  }
  process(inputs) {
    const channel = inputs[0] && inputs[0][0];
    if (!channel || !this.out) return true;
    if (this.filled === 0) this.startFrame = currentFrame;
    this.block.set(channel, this.filled);
    this.filled += channel.length;
    if (this.filled >= this.block.length) {
      this.out.postMessage({ samples: this.block, timeSec: this.startFrame / sampleRate }, [this.block.buffer]);
      this.block = new Float32Array(${BLOCK});
      this.filled = 0;
    }
    return true;
  }
}
registerProcessor('${CAPTURE_PROCESSOR}', CaptureProcessor);
`;

/** A URL `audioWorklet.addModule` can load the capture processor from. The caller revokes it once loaded. */
export function captureWorkletUrlOf(): string {
  return URL.createObjectURL(new Blob([SOURCE], { type: 'text/javascript' }));
}
```

```typescript
// src/app/workers/listen.worker.ts
/// <reference lib="webworker" />

import { DETECTION_SAMPLE_RATE } from '../services/note-detector';
import { CapturedBlock, GAP_SEC, KEPT_SECONDS, ListenReply, ListenRequest } from '../services/workout-listen/listen-protocol';
import { PitchTracker } from '../services/workout-listen/pitch-tracker';
import { StreamResampler } from '../services/workout-listen/resample';
import { SampleRing } from '../services/workout-listen/sample-ring';

/**
 * The listener's worker (W4): takes the mic from the capture worklet, brings it to 22050 Hz, tracks its notes live,
 * and keeps the last `KEPT_SECONDS` for the per-bar verdict to slice. Off the main thread because YIN at 86 hops a
 * second is tens of millions of multiplies a second, and the stage animates there.
 *
 * Time is the mic context's: stream sample `n` sounded at `streamStartSec + n / 22050`. A gap in the blocks restarts
 * the stream, so that stays true.
 */

let tracker: PitchTracker | null = null;
let resampler: StreamResampler | null = null;
const ring = new SampleRing(KEPT_SECONDS * DETECTION_SAMPLE_RATE);
let micRate = 0;
let floorDb = -55;
/** The context time of stream sample 0, and of ring sample `ringBase`. */
let streamStartSec = 0;
let ringBase = 0;
/** When the next block should start, to spot a gap. */
let expectedSec: number | null = null;

function post(reply: ListenReply, transfer: Transferable[] = []): void {
  postMessage(reply, transfer);
}

function restart(atSec: number): void {
  resampler = new StreamResampler(micRate, DETECTION_SAMPLE_RATE);
  tracker = new PitchTracker(DETECTION_SAMPLE_RATE, atSec, { floorDb });
  streamStartSec = atSec;
  ringBase = ring.length;
}

function onBlock(block: CapturedBlock): void {
  if (expectedSec === null || Math.abs(block.timeSec - expectedSec) > GAP_SEC) restart(block.timeSec);
  expectedSec = block.timeSec + block.samples.length / micRate;
  const samples = resampler?.push(block.samples) ?? new Float32Array(0);
  ring.write(samples);
  const heard = tracker?.push(samples) ?? { notes: [], hops: [] };
  post({ type: 'heard', notes: heard.notes, hops: heard.hops });
}

/** The ring's sample number for a context time. */
function sampleAt(timeSec: number): number {
  return ringBase + Math.round((timeSec - streamStartSec) * DETECTION_SAMPLE_RATE);
}

addEventListener('message', ({ data }: MessageEvent<ListenRequest>) => {
  switch (data.type) {
    case 'start':
      micRate = data.sampleRate;
      floorDb = data.floorDb;
      expectedSec = null;
      data.port.onmessage = (event: MessageEvent<CapturedBlock>) => onBlock(event.data);
      break;
    case 'floor':
      floorDb = data.floorDb;
      if (tracker) tracker.floorDb = data.floorDb;
      break;
    case 'slice': {
      const audio = ring.slice(sampleAt(data.fromSec), sampleAt(data.toSec));
      post({ type: 'slice', id: data.id, audio }, [audio.buffer]);
      break;
    }
  }
});
```

```typescript
// src/app/services/workout-listen/workout-listener.service.ts
import { Injectable, NgZone, OnDestroy, inject } from '@angular/core';
import { BehaviorSubject, Observable, Subscription } from 'rxjs';
import { DetectedNote } from '../../models/transcription.model';
import { DETECTION_SAMPLE_RATE } from '../note-detector';
import { WorkerDetector } from '../worker-detector';
import { PlaybackClock } from '../workout-stage';
import { Calibration, calibrationOf } from './calibration';
import { CalibrationPlan } from './calibration-view';
import { CAPTURE_PROCESSOR, captureWorkletUrlOf } from './capture-worklet';
import { ListenBar } from './listen-bars';
import { SongClock } from './listen-clock';
import { ListenReply, ListenRequest } from './listen-protocol';
import { LiveMarks, liveMarksAfter, liveMarksOf } from './live-marks';
import { TrackedHop, TrackedNote } from './pitch-tracker';
import { BarVerdict, barVerdictOf } from './verdict';

/**
 * The listener (W4, design Part 3): the microphone, the live marks and the per-bar verdicts. Provided by the workout
 * page, so leaving the page lets go of the mic.
 *
 * Off until asked: **Listen** asks for the mic with echo cancellation, noise suppression and automatic gain off -
 * they mangle a guitar. The mic goes through a capture worklet to the listening worker (`listen.worker.ts`), which
 * tracks it live and keeps the last forty seconds. Each YOUR TURN bar, once played, is cut out a beat either side and
 * sent to the Basic Pitch worker; its verdict lands on its own bar, however late, unless that bar has been played
 * again since.
 *
 * Calibration is per device and kept in `localStorage`: without it there is no latency to take off, so nothing is
 * marked until it is done.
 */

export type ListenStatus = 'off' | 'starting' | 'needsCalibration' | 'calibrating' | 'listening' | 'denied' | 'failed';

export interface ListenDevice {
  id: string;
  label: string;
}

export type AttemptVerdict =
  | { state: 'pending' }
  | { state: 'done'; verdict: BarVerdict }
  | { state: 'unavailable'; reason: string };

export interface ListenState {
  status: ListenStatus;
  /** What to tell the player: why the mic is off, what calibration found. */
  message: string | null;
  devices: ListenDevice[];
  deviceId: string | null;
  calibration: Calibration | null;
  /** By view bar: the marks lit while it was played. */
  live: Record<number, LiveMarks>;
  /** By view bar: its verdict. */
  verdicts: Record<number, AttemptVerdict>;
  /** How long the last verdict took Basic Pitch, and on what: the design's speed check. */
  detectMs: number | null;
  backend: string | null;
}

const OFF: ListenState = {
  status: 'off',
  message: null,
  devices: [],
  deviceId: null,
  calibration: null,
  live: {},
  verdicts: {},
  detectMs: null,
  backend: null
};

/** `localStorage` key: calibrations by device id. */
export const CALIBRATION_STORAGE_KEY = 'workout-calibration';

/** A jump back in song time this big is the loop coming round, or the player reset to the start: a new pass. */
const JUMP_BACK_SEC = 1;
/** Margin after a slice's end before it is cut: the last blocks are still on their way from the worklet. */
const SLICE_SETTLE_SEC = 0.15;
/** Calibration's clicks are cut out this far either side of the first and last. */
const CLICK_MARGIN_SEC = { before: 0.4, after: 0.8 } as const;

/** A stretch of the mic, in its context's time. */
interface MicRange {
  fromSec: number;
  toSec: number;
}

@Injectable()
export class WorkoutListenerService implements OnDestroy {
  private readonly zone = inject(NgZone);
  private readonly state = new BehaviorSubject<ListenState>(OFF);
  readonly state$: Observable<ListenState> = this.state.asObservable();

  private context: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private worker: Worker | null = null;
  private readonly detector = new WorkerDetector();
  /** Basic Pitch takes one detection at a time: each waits on the one before. */
  private detections: Promise<unknown> = Promise.resolve();
  private detectorBroken: string | null = null;
  private readonly songClock = new SongClock();
  private clockSubscription: Subscription | null = null;

  private bars: ListenBar[] = [];
  /** Bumped when playback jumps back: the loop coming round, or Play from the start. */
  private pass = 0;
  private lastSongSec = 0;
  private playing = false;
  /** The pass each bar last began in: a verdict lands only if its bar has not begun again since. */
  private readonly barPass = new Map<number, number>();
  /** Bars begun this pass and not yet sent for a verdict. */
  private open = new Set<number>();
  private nextSliceId = 0;
  private readonly slices = new Map<number, (audio: Float32Array) => void>();

  private calibrationPlan: CalibrationPlan | null = null;
  private calibrationHops: TrackedHop[] = [];
  private calibrationNotes: TrackedNote[] = [];
  /** The song-to-mic offset while calibration played: the player's stop resets the clock before the page says it ended. */
  private calibrationOffset: number | null = null;
  /** The calibration has played through once: the player's jump back to the start must not move its offset. */
  private calibrationPlayed = false;

  get snapshot(): ListenState {
    return this.state.value;
  }

  ngOnDestroy(): void {
    this.stop();
    this.detector.terminate();
    this.clockSubscription?.unsubscribe();
  }

  /** Asks for the mic - `deviceId`'s, or the default - and starts listening. */
  async start(deviceId: string | null = null): Promise<void> {
    this.stop();
    this.update({ status: 'starting', message: null, deviceId });
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          deviceId: deviceId ? { exact: deviceId } : undefined,
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false
        }
      });
    } catch (error) {
      const denied = error instanceof DOMException && (error.name === 'NotAllowedError' || error.name === 'SecurityError');
      this.update({
        status: denied ? 'denied' : 'failed',
        message: denied
          ? 'The microphone was not allowed, so listening is off. The workout plays as before.'
          : `No microphone could be opened (${errorMessageOf(error)}). The workout plays as before.`
      });
      return;
    }

    try {
      await this.openAudio(this.stream);
    } catch (error) {
      this.stop();
      this.update({ status: 'failed', message: `Listening could not start: ${errorMessageOf(error)}.` });
      return;
    }

    const devices = (await navigator.mediaDevices.enumerateDevices())
      .filter(device => device.kind === 'audioinput')
      .map((device, index) => ({ id: device.deviceId, label: device.label || `Microphone ${index + 1}` }));
    const usedId = this.stream.getAudioTracks()[0]?.getSettings().deviceId ?? deviceId;
    const calibration = storedCalibrationsOf()[usedId || 'default'] ?? null;
    if (calibration) this.post({ type: 'floor', floorDb: calibration.floorDb });
    this.update({
      status: calibration ? 'listening' : 'needsCalibration',
      devices,
      deviceId: usedId ?? null,
      calibration,
      message: calibration ? null : 'Calibrate once on this microphone, with headphones on, before anything is marked.'
    });
  }

  /** Lets go of the mic. */
  stop(): void {
    this.stream?.getTracks().forEach(track => track.stop());
    this.stream = null;
    void this.context?.close();
    this.context = null;
    this.worker?.terminate();
    this.worker = null;
    this.calibrationPlan = null;
    this.slices.clear();
    this.open = new Set();
    if (this.state.value.status !== 'off') this.update({ ...OFF });
  }

  /** Follows the player: its clock lines song time up with the mic's, and says when a bar is done. */
  follow(clock$: Observable<PlaybackClock>): void {
    this.clockSubscription?.unsubscribe();
    this.clockSubscription = clock$.subscribe(clock => this.onClock(clock));
  }

  /** The bars to listen to: the exercise on screen's responses. Clears the marks. */
  listenTo(bars: ListenBar[]): void {
    this.bars = bars;
    this.barPass.clear();
    this.newPass();
    this.update({ live: {}, verdicts: {} });
  }

  /** Calibration begins: the page plays `plan.view`, and calls `finishCalibration` when it has played out. */
  beginCalibration(plan: CalibrationPlan): void {
    if (!this.context) return;
    this.calibrationPlan = plan;
    this.calibrationHops = [];
    this.calibrationNotes = [];
    this.calibrationOffset = null;
    this.calibrationPlayed = false;
    // It plays from the start: that is not a jump back from wherever the exercise was.
    this.lastSongSec = 0;
    this.songClock.reset();
    this.update({ status: 'calibrating', message: null });
  }

  /**
   * The calibration has played: work it out, and keep it for this device if it worked. The answers to the clicks are
   * timed by Basic Pitch, as the verdicts are, so any lean in its onsets is measured out with the rest; the live
   * tracker's notes stand in only when Basic Pitch cannot run.
   */
  async finishCalibration(): Promise<void> {
    const plan = this.calibrationPlan;
    const offset = this.calibrationOffset;
    this.calibrationPlan = null;
    if (!plan) return;
    if (offset === null) {
      this.calibrationFailed('The player never started, so nothing was measured.');
      return;
    }
    const contextOf = (songSec: number): number => songSec + offset;
    const within = (range: { fromSec: number; toSec: number }) => (hop: TrackedHop) =>
      hop.timeSec >= contextOf(range.fromSec) && hop.timeSec < contextOf(range.toSec);
    const clicks: MicRange = {
      fromSec: contextOf(plan.clickSec[0] - CLICK_MARGIN_SEC.before),
      toSec: contextOf(plan.clickSec[plan.clickSec.length - 1] + CLICK_MARGIN_SEC.after)
    };
    const detected = await this.detectRange(clicks);
    const played = detected
      ? detected.map(note => ({ midi: note.pitch, timeSec: clicks.fromSec + note.onsetSec }))
      : this.calibrationNotes;

    const result = calibrationOf({
      quiet: this.calibrationHops.filter(within(plan.quiet)),
      chord: this.calibrationHops.filter(within(plan.chord)),
      clickTimes: plan.clickSec.map(contextOf),
      played
    });
    if ('problem' in result) {
      this.calibrationFailed(result.problem);
      return;
    }
    const calibration = result.calibration;
    const stored = storedCalibrationsOf();
    stored[this.state.value.deviceId || 'default'] = calibration;
    localStorage.setItem(CALIBRATION_STORAGE_KEY, JSON.stringify(stored));
    this.post({ type: 'floor', floorDb: calibration.floorDb });
    this.update({
      status: 'listening',
      calibration,
      message:
        `Calibrated: your notes land ${Math.round(calibration.latencySec * 1000)} ms after the player's.` +
        (calibration.bleed ? ' The mic heard the chord track - use headphones, or the chords will be marked as your playing.' : '')
    });
  }

  /** Calibration was stopped part way: nothing is kept. */
  cancelCalibration(): void {
    if (!this.calibrationPlan) return;
    this.calibrationPlan = null;
    this.calibrationFailed('Calibration was stopped before the end.');
  }

  private calibrationFailed(message: string): void {
    this.update({ status: this.state.value.calibration ? 'listening' : 'needsCalibration', message });
  }

  private async openAudio(stream: MediaStream): Promise<void> {
    const context = new AudioContext({ latencyHint: 'interactive' });
    this.context = context;
    const url = captureWorkletUrlOf();
    try {
      await context.audioWorklet.addModule(url);
    } finally {
      URL.revokeObjectURL(url);
    }
    const source = context.createMediaStreamSource(stream);
    const capture = new AudioWorkletNode(context, CAPTURE_PROCESSOR, { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1 });
    // Silent, but connected: a node nothing pulls on is not run.
    const mute = context.createGain();
    mute.gain.value = 0;
    source.connect(capture).connect(mute).connect(context.destination);

    const worker = new Worker(new URL('../../workers/listen.worker', import.meta.url), { type: 'module' });
    this.worker = worker;
    worker.onmessage = ({ data }: MessageEvent<ListenReply>) => this.zone.run(() => this.onReply(data));
    const channel = new MessageChannel();
    capture.port.postMessage({ port: channel.port1 }, [channel.port1]);
    this.post({ type: 'start', port: channel.port2, sampleRate: context.sampleRate, floorDb: -55 }, [channel.port2]);
    if (context.state === 'suspended') await context.resume();
  }

  private post(request: ListenRequest, transfer: Transferable[] = []): void {
    this.worker?.postMessage(request, transfer);
  }

  /**
   * Follows the player. A jump back while playing - the loop coming round, or the player put back to the start, which
   * it reports before it says it has stopped - closes the pass and starts another; a stop closes it. A pause and a
   * resume are one pass.
   */
  private onClock(clock: PlaybackClock): void {
    const songSec = clock.timeMs / 1000;
    const wasPlaying = this.playing;
    this.playing = clock.playing;
    const jumpedBack = clock.playing && songSec < this.lastSongSec - JUMP_BACK_SEC;
    if (jumpedBack || (wasPlaying && !clock.playing)) this.closeBars(this.lastSongSec);
    if (jumpedBack) this.newPass();
    if (jumpedBack && this.calibrationPlan) this.calibrationPlayed = true;
    if (clock.playing) this.lastSongSec = songSec;

    if (!this.context || !clock.playing) return;
    this.songClock.note(clock, { contextTime: this.context.currentTime, performanceTime: performance.now() });
    if (this.calibrationPlan && !this.calibrationPlayed) this.calibrationOffset = this.songClock.offsetSec;
    if (this.state.value.status === 'listening') this.followBars(songSec);
  }

  /** Clears each bar's marks as it begins, and sends it for its verdict once a beat past its end has been recorded. */
  private followBars(songSec: number): void {
    const latency = this.state.value.calibration?.latencySec ?? 0;
    for (const bar of this.bars) {
      const beatSec = bar.barSec / 4;
      const end = bar.startSec + bar.barSec;
      if (songSec >= bar.startSec + bar.fromSec && songSec < end && this.barPass.get(bar.bar) !== this.pass) {
        this.barPass.set(bar.bar, this.pass);
        this.open.add(bar.bar);
        this.update({
          live: { ...this.state.value.live, [bar.bar]: liveMarksOf(bar.expected.length) },
          verdicts: { ...this.state.value.verdicts, [bar.bar]: { state: 'pending' } }
        });
      }
      if (this.open.has(bar.bar) && songSec >= end + beatSec + latency + SLICE_SETTLE_SEC) {
        this.open.delete(bar.bar);
        this.judgeLater(bar, 0);
      }
    }
  }

  /**
   * The pass is over. A bar played to within a beat of its end is still judged - the last bar of an exercise ends
   * with the score, so no report ever passes its slice - once its slice has been recorded. A bar stopped earlier is not.
   */
  private closeBars(lastSongSec: number): void {
    const latency = this.state.value.calibration?.latencySec ?? 0;
    for (const bar of this.bars) {
      if (!this.open.has(bar.bar)) continue;
      this.open.delete(bar.bar);
      const beatSec = bar.barSec / 4;
      const end = bar.startSec + bar.barSec;
      if (lastSongSec < end - beatSec) {
        this.land(bar, this.pass, { state: 'unavailable', reason: 'Stopped before the bar ended.' });
        continue;
      }
      this.judgeLater(bar, Math.max(0, (end + beatSec - lastSongSec + latency + SLICE_SETTLE_SEC) * 1000));
    }
  }

  /** Cuts the bar out of the mic, a beat either side, after `waitMs` - its range fixed now, while the clock holds. */
  private judgeLater(bar: ListenBar, waitMs: number): void {
    const latency = this.state.value.calibration?.latencySec ?? 0;
    const beatSec = bar.barSec / 4;
    const from = this.songClock.contextTimeOf(bar.startSec - beatSec);
    const to = this.songClock.contextTimeOf(bar.startSec + bar.barSec + beatSec);
    const pass = this.pass;
    if (from === null || to === null) return;
    setTimeout(() => void this.judge(bar, pass, { fromSec: from + latency, toSec: to + latency }), waitMs);
  }

  private async judge(bar: ListenBar, pass: number, range: MicRange): Promise<void> {
    const detected = await this.detectRange(range);
    if (!detected) {
      this.land(bar, pass, { state: 'unavailable', reason: this.detectorBroken ?? 'The detector could not run.' });
      return;
    }
    // The slice began a beat before the bar.
    const beatSec = bar.barSec / 4;
    const played = detected.map(note => ({ midi: note.pitch, onsetSec: note.onsetSec - beatSec }));
    this.land(bar, pass, { state: 'done', verdict: barVerdictOf(bar, played) });
  }

  /** A verdict for the bar as played in `pass`: kept unless the bar has been played again since. */
  private land(bar: ListenBar, pass: number, verdict: AttemptVerdict): void {
    if (this.barPass.get(bar.bar) !== pass) return;
    this.update({ verdicts: { ...this.state.value.verdicts, [bar.bar]: verdict } });
  }

  /** What Basic Pitch hears in a stretch of the mic, onsets from its start; null when it cannot run. */
  private async detectRange(range: MicRange): Promise<DetectedNote[] | null> {
    const audio = await this.sliceOf(range);
    if (!audio || this.detectorBroken) return null;
    const run = this.detections.then(async () => {
      const started = performance.now();
      const result = await this.detector.detect(audio, DETECTION_SAMPLE_RATE, () => undefined);
      this.update({ detectMs: performance.now() - started, backend: this.detector.lastEnvironment?.backend ?? null });
      return result.notes;
    });
    this.detections = run.catch(() => undefined);
    try {
      return await run;
    } catch (error) {
      this.detectorBroken = errorMessageOf(error);
      return null;
    }
  }

  private sliceOf(range: MicRange): Promise<Float32Array | null> {
    if (!this.worker) return Promise.resolve(null);
    const id = this.nextSliceId++;
    return new Promise(resolve => {
      this.slices.set(id, resolve);
      this.post({ type: 'slice', id, fromSec: range.fromSec, toSec: range.toSec });
    });
  }

  private newPass(): void {
    this.pass++;
    this.songClock.reset();
    this.open = new Set();
  }

  private onReply(reply: ListenReply): void {
    if (reply.type === 'slice') {
      this.slices.get(reply.id)?.(reply.audio);
      this.slices.delete(reply.id);
      return;
    }
    if (this.calibrationPlan) {
      this.calibrationHops.push(...reply.hops);
      this.calibrationNotes.push(...reply.notes);
    } else {
      reply.notes.forEach(note => this.markLive(note));
    }
  }

  /** A tracked note lights the next expected note of the bar whose stretch of time it falls in. */
  private markLive(note: TrackedNote): void {
    const offset = this.songClock.offsetSec;
    const latency = this.state.value.calibration?.latencySec;
    if (offset === null || latency === undefined || this.state.value.status !== 'listening') return;
    const songSec = note.timeSec - offset - latency;
    const bar = this.bars.find(
      candidate => songSec >= candidate.startSec + candidate.fromSec && songSec < candidate.startSec + candidate.toSec
    );
    if (!bar || this.barPass.get(bar.bar) !== this.pass) return;
    const current = this.state.value.live[bar.bar] ?? liveMarksOf(bar.expected.length);
    const next = liveMarksAfter(current, bar.expected, note);
    if (next !== current) this.update({ live: { ...this.state.value.live, [bar.bar]: next } });
  }

  private update(change: Partial<ListenState>): void {
    this.state.next({ ...this.state.value, ...change });
  }
}

function storedCalibrationsOf(): Record<string, Calibration> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(CALIBRATION_STORAGE_KEY) ?? '{}');
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, Calibration>) : {};
  } catch {
    return {};
  }
}

function errorMessageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
```

**Step 4: Run it to see it pass** - 8 specs. The worker is not in the build yet: nothing imports the listener until
the page does, in Task 14, and that task checks the worker's chunk.

**Step 5: Commit**

```powershell
cd client; git add src/app/services/workout-listen/listen-protocol.ts src/app/services/workout-listen/capture-worklet.ts src/app/workers/listen.worker.ts src/app/services/workout-listen/workout-listener.service.ts src/app/services/workout-listen/workout-listener.service.spec.ts
```

Commit message (never stage `client/yarn.lock`):

```
feat: Listen to the Mode Workout through the mic, in a worker

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

---

### Task 13: Draw the stage

`WorkoutStageComponent` draws the header strip, the turn (MY TURN - Listen or YOUR TURN - Play it back, the three attempt circles,
each graded once its verdict lands - good at 90%, fair at 75%), the chord, one big bar of tab as SVG (pick strokes,
tuplet brackets broken around their label, ◆ notes, the playhead, the note sounding lit), the NEXT preview and the
progress strip, which selects an exercise. Listening, a row of dots runs under each response's notes - the live marks
while it is played, the verdict's once it lands - and a line says "Attempt 1: 3 of 4 right · 40 ms late on average ·
1 extra".

The tab is an `ng-template` drawn twice, for the bar and for NEXT. The playhead moves on `requestAnimationFrame`
outside Angular's zone and checks only the stage.

**When the player stops, the stage holds the last bar played** (the user's choice): alphaTab puts itself back at the
start on a stop, and at the end of a run, so the stage keeps the last bar past the lead-in that played, with its dots,
circles and verdict line, until Play is pressed again or the exercise or tempo changes. A pause shows where it paused.

**Files:**
- Create: `client/src/app/components/workout/workout-stage/workout-stage.component.ts`
- Create: `client/src/app/components/workout/workout-stage/workout-stage.component.html`
- Create: `client/src/app/components/workout/workout-stage/workout-stage.component.scss`
- Test: `client/src/app/components/workout/workout-stage/workout-stage.component.spec.ts`

**Step 1: Write the failing test**

```typescript
// src/app/components/workout/workout-stage/workout-stage.component.spec.ts
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';
import { modeWorkout } from '../../../services/mode-workout';
import { workoutInputsOf, workoutScalesOf } from '../../../services/mode-workout.spec-helper';
import { PlaybackClock, stageOf } from '../../../services/workout-stage';
import { exerciseViewOf } from '../../../services/workout-views';
import { WorkoutStageComponent } from './workout-stage.component';

describe('WorkoutStageComponent', () => {
  const A = 9;
  const workout = modeWorkout(workoutInputsOf('lydian', A, 'guitar'), workoutScalesOf('lydian', A));
  const stage = stageOf(exerciseViewOf(workout, 1), ['A Maj', 'B Maj', 'A Maj', 'G♯ min']);

  let fixture: ComponentFixture<WorkoutStageComponent>;
  let component: WorkoutStageComponent;
  let clock: BehaviorSubject<PlaybackClock>;

  beforeEach(() => {
    fixture = TestBed.createComponent(WorkoutStageComponent);
    component = fixture.componentInstance;
    clock = new BehaviorSubject<PlaybackClock>({ timeMs: 0, playing: false, stampMs: 0 });
    fixture.componentRef.setInput('stage', stage);
    fixture.componentRef.setInput('exercises', workout.exercises);
    fixture.componentRef.setInput('selection', 1);
    fixture.componentRef.setInput('tempo', 60);
    fixture.componentRef.setInput('clock', clock);
    fixture.detectChanges();
  });

  afterEach(() => fixture.destroy());

  it('waits on the lead-in, showing the first call', () => {
    expect(component.shown.turn).toBeNull();
    expect(component.shown.letter).toBe('A');
    expect(component.shown.quality).toBe('Maj');
    expect(component.shown.nextChord).toBe('B Maj');
    expect(component.shown.bar?.notes.length).toBe(4);
    expect(component.playheadX).toBeNull();
    expect(component.caption).toBe(`Exercise 1/10 · ${workout.exercises[0].title}`);
  });

  it('follows the clock to a response, counting the attempt', () => {
    // 60 BPM: four seconds a bar. Halfway through bar 3, the second response.
    clock.next({ timeMs: 14_000, playing: false, stampMs: performance.now() });
    expect(component.shown.turn?.tone).toBe('response');
    expect(component.shown.turn?.attempt).toBe(2);
    expect(component.circles.map(circle => circle.state)).toEqual(['done', 'current', '']);
    expect(component.progress).toBeCloseTo(3.5 / 17, 5);
  });

  it('draws the playhead and lights the note under it while playing', () => {
    clock.next({ timeMs: 14_000, playing: true, stampMs: performance.now() });
    expect(component.playheadX).not.toBeNull();
    // Half a bar in: the third quarter note.
    expect(component.litNote).toBe(2);
    clock.next({ timeMs: 14_000, playing: false, stampMs: performance.now() });
    expect(component.playheadX).toBeNull();
  });

  it('splits Hear it\'s lines from the letter', () => {
    fixture.componentRef.setInput('stage', stageOf(exerciseViewOf(workout, 1), ['A Maj', 'Hear it line', '', '']));
    clock.next({ timeMs: 22_000, playing: false, stampMs: performance.now() });
    expect(component.shown.letter).toBe('');
    expect(component.shown.quality).toBe('Hear it line');
  });

  describe('listening', () => {
    const right = { mark: 'right' as const, offsetMs: 0, playedMidi: 63 };
    const missed = { mark: 'missed' as const, offsetMs: null, playedMidi: null };

    beforeEach(() => {
      fixture.componentRef.setInput('listening', true);
      // Bar 3, the call's second response.
      clock.next({ timeMs: 14_000, playing: false, stampMs: performance.now() });
    });

    it('lights the live marks under a response being played', () => {
      fixture.componentRef.setInput('live', { 3: { marks: ['hit', 'wrong', null, null], next: 2 } });
      fixture.detectChanges();
      expect(component.dots).toEqual(['hit', 'miss-live', 'waiting', 'waiting']);
    });

    it('puts the verdict in place of the live marks, and grades each attempt by its accuracy', () => {
      fixture.componentRef.setInput('live', { 3: { marks: ['hit', 'hit', 'hit', 'hit'], next: 4 } });
      fixture.componentRef.setInput('verdicts', {
        2: { state: 'done', verdict: { notes: [right, right, right, missed], extras: 1, accuracy: 0.75, meanOffsetMs: 40 } },
        3: { state: 'done', verdict: { notes: [right, right, right, right], extras: 0, accuracy: 1, meanOffsetMs: 0 } },
        4: { state: 'pending' }
      });
      fixture.detectChanges();
      expect(component.dots).toEqual(['right', 'right', 'right', 'right']);
      expect(component.circles.map(circle => circle.grade)).toEqual(['fair', 'good', 'pending']);
      expect(component.verdictLine).toBe('Attempt 2: 4 of 4 right');
    });

    it('says how the attempt went, in words', () => {
      fixture.componentRef.setInput('verdicts', {
        2: { state: 'done', verdict: { notes: [right, right, right, missed], extras: 1, accuracy: 0.75, meanOffsetMs: 40 } }
      });
      fixture.detectChanges();
      expect(component.verdictLine).toBe('Attempt 1: 3 of 4 right · 40 ms late on average · 1 extra');
    });

    it('shows no dots over a call, nor when not listening', () => {
      clock.next({ timeMs: 6_000, playing: false, stampMs: performance.now() });
      expect(component.dots).toBeNull();
      clock.next({ timeMs: 14_000, playing: false, stampMs: performance.now() });
      fixture.componentRef.setInput('listening', false);
      fixture.detectChanges();
      expect(component.dots).toBeNull();
    });
  });

  describe('after a stop', () => {
    const now = (timeMs: number, playing: boolean): PlaybackClock => ({ timeMs, playing, stampMs: performance.now() });

    beforeEach(() => {
      // Bar 2, the first response, playing; then the player stops, which puts it back at the start.
      clock.next(now(9_000, true));
      clock.next(now(0, false));
    });

    it('holds the last bar played, with its marks, instead of going back to the lead-in', () => {
      expect(component.shown.turn?.attempt).toBe(1);
      expect(component.playheadX).toBeNull();
      fixture.componentRef.setInput('listening', true);
      fixture.componentRef.setInput('verdicts', { 2: { state: 'unavailable', reason: 'Stopped before the bar ended.' } });
      fixture.detectChanges();
      expect(component.verdictLine).toBe('Attempt 1: no verdict - Stopped before the bar ended.');
    });

    it('holds the last bar of a run that played to the end, past the player putting itself back at the start', () => {
      clock.next(now(66_000, true));
      clock.next(now(0, true));
      clock.next(now(0, false));
      expect(component.shown.turn?.attempt).toBe(3);
    });

    it('lets go on Play, and for another exercise or tempo', () => {
      clock.next(now(0, true));
      expect(component.shown.turn).toBeNull();
      clock.next(now(9_000, true));
      clock.next(now(0, false));
      fixture.componentRef.setInput('stage', stageOf(exerciseViewOf(workout, 2), ['A Maj', 'B Maj', 'A Maj', 'G♯ min']));
      fixture.detectChanges();
      expect(component.shown.turn).toBeNull();
    });
  });

  it('asks for the segment clicked', () => {
    const picked: (number | 'hearIt')[] = [];
    component.selected.subscribe(selection => picked.push(selection));
    component.select(4);
    component.select('hearIt');
    expect(picked).toEqual([4, 'hearIt']);
  });
});
```

**Step 2: Run it to see it fail**

```powershell
cd client; npx ng test --watch=false --browsers=ChromeHeadless --include="src/app/components/workout/workout-stage/workout-stage.component.spec.ts"
```

Expected: compile error - no `workout-stage.component`.

**Step 3: Implement**

```typescript
// src/app/components/workout/workout-stage/workout-stage.component.ts
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  EventEmitter,
  Input,
  NgZone,
  OnChanges,
  OnDestroy,
  Output,
  SimpleChanges,
  inject
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Observable, Subscription } from 'rxjs';
import { WorkoutExercise } from '../../../models/mode-workout.model';
import { LiveMarks } from '../../../services/workout-listen/live-marks';
import { BarVerdict } from '../../../services/workout-listen/verdict';
import { AttemptVerdict } from '../../../services/workout-listen/workout-listener.service';
import {
  PlaybackClock,
  Stage,
  StageBar,
  StagePosition,
  StageTurn,
  clockTimeOf,
  stagePositionOf,
  stageProgressOf
} from '../../../services/workout-stage';

/** A bar of tab laid out for drawing: where its notes, strings, beats and brackets go. */
interface DrawnBar {
  width: number;
  height: number;
  /** Where the interval labels run, under the lowest string. */
  labelY: number;
  /** Where the listening dots run, under the labels. */
  dotY: number;
  strings: number[];
  beats: number[];
  notes: DrawnNote[];
  tuplets: { x1: number; x2: number; label: string; labelX: number }[];
}

interface DrawnNote {
  x: number;
  y: number;
  /** The note's share of the bar, for the playhead to light it. */
  at: number;
  fret: string;
  colour: string;
  interval: string;
  mark: string;
  pick: string;
}

/** A dot under a note of a YOUR TURN bar: its verdict, or while it is played, its live mark. */
export type DotMark = 'right' | 'early' | 'late' | 'wrong' | 'missed' | 'hit' | 'miss-live' | 'waiting';

/** One of the 1-2-3 circles: where it stands, and how that attempt went. */
export interface AttemptCircle {
  number: number;
  state: 'done' | 'current' | '';
  grade: 'good' | 'fair' | 'poor' | 'pending' | 'unavailable' | '';
  title: string;
}

/** Bar accuracy that reads as good, and as fair: the ladder's own lines (design, Part 4). */
const GOOD_ACCURACY = 0.9;
const FAIR_ACCURACY = 0.75;

/** What the stage shows for the bar the player is in: changes only when the bar does. */
interface Shown {
  bar: DrawnBar | null;
  next: DrawnBar | null;
  turn: StageTurn | null;
  /** The chord, split for the big letter: `G♯` and `min`. Hear it's lines have no letter. */
  letter: string;
  quality: string;
  chord: string;
  nextChord: string;
}

/** The tab's geometry, in the drawing's own units. */
const TAB = {
  width: 800,
  left: 28,
  right: 20,
  top: 58,
  stringGap: 26,
  bottom: 56,
  markY: 16,
  pickY: 33,
  tupletY: 46
} as const;

/** Space left of a note's start for its fret number to sit after the beat line, not on it. */
const NOTE_INSET = 16;

const PICK_GLYPHS: Readonly<Record<string, string>> = { down: '⊓', up: 'V', none: '' };

/**
 * The stage (W4): the exercise drawn the way the call-and-response video draws it - one big bar of tab at a time, the
 * turn and its attempt counter beside it, the chord as a big letter, the next call previewed under it and the ten
 * exercises as a strip along the bottom. The scrolling score still plays it, hidden; the stage follows its clock.
 *
 * Presentational: the page hands it the stage (`stageOf`) and the player's clock, and is told when a segment of the
 * strip is clicked. Between the clock's reports it moves its own playhead, on animation frames outside Angular's zone,
 * checking only itself.
 */
@Component({
  selector: 'app-workout-stage',
  standalone: true,
  imports: [NgTemplateOutlet],
  templateUrl: './workout-stage.component.html',
  styleUrls: ['./workout-stage.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class WorkoutStageComponent implements OnChanges, OnDestroy {
  @Input() stage: Stage | null = null;
  @Input() exercises: readonly WorkoutExercise[] = [];
  @Input() selection: number | 'hearIt' = 1;
  @Input() tempo = 60;
  @Input() stringCount = 6;
  @Input() clock: Observable<PlaybackClock> | null = null;
  /** Listening: the marks lit and the verdicts given, by view bar. */
  @Input() listening = false;
  @Input() live: Readonly<Record<number, LiveMarks>> = {};
  @Input() verdicts: Readonly<Record<number, AttemptVerdict>> = {};

  /** A segment of the strip clicked: an exercise's number, or Hear it. */
  @Output() readonly selected = new EventEmitter<number | 'hearIt'>();

  shown: Shown = blankShown();
  /** The playhead's x in the tab's units, or null when it is not drawn. */
  playheadX: number | null = null;
  /** The note the playhead is on, by index into the shown bar's notes. */
  litNote: number | null = null;
  /** How far through the exercise on screen, 0-1, for its segment of the strip. */
  progress = 0;
  /** Under the shown bar's notes, while listening on a YOUR TURN bar; else null. */
  dots: DotMark[] | null = null;
  circles: AttemptCircle[] = [1, 2, 3].map(number => ({ number, state: '', grade: '', title: '' }));
  /** The latest verdict on this call, in words. */
  verdictLine = '';
  /** The header's first line: `Exercise 3/10 · Sequences in threes`, or Hear it. */
  caption = '';

  private readonly changes = inject(ChangeDetectorRef);
  private readonly zone = inject(NgZone);
  private subscription: Subscription | null = null;
  private latest: PlaybackClock = { timeMs: 0, playing: false, stampMs: 0 };
  private frame: number | null = null;
  /** The view bar `shown` was drawn for; -1 before any. */
  private shownBar = -1;
  /**
   * The last bar past the lead-in that played, held on screen once the player stops - it puts itself back at the start -
   * so the marks of what was just played stay readable. Let go on Play, and for another exercise or tempo.
   */
  private heldBar: number | null = null;

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['clock']) {
      this.subscription?.unsubscribe();
      this.subscription = this.clock?.subscribe(clock => this.onClock(clock)) ?? null;
    }
    if (changes['exercises'] || changes['selection']) this.caption = this.captionOf();
    if (changes['stage'] || changes['stringCount']) {
      this.shownBar = -1;
      if (changes['stage']) this.heldBar = null;
      this.follow();
    } else if (changes['live'] || changes['verdicts'] || changes['listening']) {
      this.refreshMarks();
    }
  }

  ngOnDestroy(): void {
    this.subscription?.unsubscribe();
    this.stopFrames();
  }

  select(selection: number | 'hearIt'): void {
    this.selected.emit(selection);
  }

  isCurrent(selection: number | 'hearIt'): boolean {
    return this.selection === selection;
  }

  private captionOf(): string {
    if (this.selection === 'hearIt') return 'Hear it';
    const exercise = this.exercises.find(candidate => candidate.number === this.selection);
    return exercise ? `Exercise ${exercise.number}/${this.exercises.length} · ${exercise.title}` : '';
  }

  private onClock(clock: PlaybackClock): void {
    if (clock.playing && !this.latest.playing) this.heldBar = null;
    this.latest = clock;
    if (clock.playing) this.startFrames();
    else this.stopFrames();
    this.follow();
  }

  private startFrames(): void {
    if (this.frame !== null) return;
    this.zone.runOutsideAngular(() => {
      const tick = (): void => {
        this.follow();
        this.frame = requestAnimationFrame(tick);
      };
      this.frame = requestAnimationFrame(tick);
    });
  }

  private stopFrames(): void {
    if (this.frame !== null) cancelAnimationFrame(this.frame);
    this.frame = null;
  }

  /** Moves the stage to where the clock is now: the bar, the playhead, the lit note and the strip. */
  private follow(): void {
    const stage = this.stage;
    const barCount = stage?.bars.length ?? 0;
    const position = stage ? stagePositionOf(clockTimeOf(this.latest, performance.now()), this.tempo, barCount) : null;
    let bar = position?.bar ?? 0;
    if (this.latest.playing) {
      if (bar > 0) this.heldBar = bar;
    } else if (bar === 0) {
      // Stopped: the bar last played, or before any, the lead-in, waiting.
      bar = this.heldBar ?? 0;
    }
    if (bar !== this.shownBar) {
      this.shownBar = bar;
      this.shown = stage ? this.shownAt(stage, bar) : blankShown();
      this.refreshMarks();
    }
    this.placePlayhead(this.latest.playing ? position : null);
    this.progress = stageProgressOf(position, barCount);
    this.changes.detectChanges();
  }

  private placePlayhead(position: StagePosition | null): void {
    const drawn = this.shown.bar;
    if (!position || !drawn) {
      this.playheadX = null;
      this.litNote = null;
      return;
    }
    this.playheadX = TAB.left + position.fraction * innerWidth();
    let lit: number | null = null;
    drawn.notes.forEach((note, index) => {
      if (note.at <= position.fraction) lit = index;
    });
    this.litNote = lit;
  }

  /** The dots, the circles and the verdict line, for the bar shown and its call's three attempts. */
  private refreshMarks(): void {
    const turn = this.shown.turn;
    const bar = this.shownBar;
    const count = this.shown.bar?.notes.length ?? 0;
    this.dots = this.listening && turn?.tone === 'response' ? dotsOf(count, this.verdicts[bar], this.live[bar]) : null;

    // The call's three response bars: a call is followed by them, a response is `attempt` bars after its call.
    const call = turn?.tone === 'call' ? bar : turn?.attempt ? bar - turn.attempt : null;
    let line = '';
    this.circles = [1, 2, 3].map(number => {
      const state = !turn?.attempt ? '' : number < turn.attempt ? 'done' : number === turn.attempt ? 'current' : '';
      const verdict = this.listening && call !== null ? this.verdicts[call + number] : undefined;
      if (verdict?.state === 'done') line = verdictLineOf(number, verdict.verdict);
      if (verdict?.state === 'unavailable') line = `Attempt ${number}: no verdict - ${verdict.reason}`;
      return { number, state, grade: gradeOf(verdict), title: verdict?.state === 'done' ? `${Math.round(verdict.verdict.accuracy * 100)}%` : '' };
    });
    this.verdictLine = line;
  }

  private shownAt(stage: Stage, bar: number): Shown {
    const shownBar = stage.bars[bar] ?? null;
    const next = stage.next[bar] ?? null;
    const chord = shownBar?.chord ?? '';
    const split = /^([A-G][#♯b♭]?)\s*(.*)$/.exec(chord);
    return {
      bar: shownBar ? drawnBarOf(shownBar, this.stringCount) : null,
      next: next ? drawnBarOf(next, this.stringCount) : null,
      turn: stage.turns[bar] ?? null,
      letter: split?.[1] ?? '',
      quality: split ? split[2] : chord,
      chord,
      nextChord: next?.chord ?? ''
    };
  }
}

function dotsOf(count: number, verdict: AttemptVerdict | undefined, live: LiveMarks | undefined): DotMark[] {
  if (verdict?.state === 'done') return verdict.verdict.notes.map(note => note.mark);
  return Array.from({ length: count }, (_, index) => {
    const mark = live?.marks[index];
    return mark === 'hit' ? 'hit' : mark === 'wrong' ? 'miss-live' : 'waiting';
  });
}

function gradeOf(verdict: AttemptVerdict | undefined): AttemptCircle['grade'] {
  if (!verdict) return '';
  if (verdict.state === 'pending') return 'pending';
  if (verdict.state === 'unavailable') return 'unavailable';
  const accuracy = verdict.verdict.accuracy;
  return accuracy >= GOOD_ACCURACY ? 'good' : accuracy >= FAIR_ACCURACY ? 'fair' : 'poor';
}

function verdictLineOf(attempt: number, verdict: BarVerdict): string {
  const right = verdict.notes.filter(note => note.mark === 'right').length;
  const parts = [`Attempt ${attempt}: ${right} of ${verdict.notes.length} right`];
  if (verdict.meanOffsetMs !== null && Math.abs(verdict.meanOffsetMs) >= 10) {
    parts.push(`${Math.abs(Math.round(verdict.meanOffsetMs))} ms ${verdict.meanOffsetMs < 0 ? 'early' : 'late'} on average`);
  }
  if (verdict.extras) parts.push(`${verdict.extras} extra`);
  return parts.join(' · ');
}

function blankShown(): Shown {
  return { bar: null, next: null, turn: null, letter: '', quality: '', chord: '', nextChord: '' };
}

function innerWidth(): number {
  return TAB.width - TAB.left - TAB.right;
}

/** A stage bar laid out on `stringCount` strings. */
function drawnBarOf(bar: StageBar, stringCount: number): DrawnBar {
  const stringY = (string: number): number => TAB.top + (string - 1) * TAB.stringGap;
  const noteX = (at: number): number => TAB.left + at * innerWidth() + NOTE_INSET;
  const notes = bar.notes.map(note => ({
    x: noteX(note.at),
    y: stringY(note.string),
    at: note.at,
    fret: `${note.fret}`,
    colour: note.colour,
    interval: note.interval,
    mark: note.mark,
    pick: PICK_GLYPHS[note.pick] ?? ''
  }));
  return {
    width: TAB.width,
    height: stringY(stringCount) + TAB.bottom,
    labelY: stringY(stringCount) + 26,
    dotY: stringY(stringCount) + 44,
    strings: Array.from({ length: stringCount }, (_, index) => stringY(index + 1)),
    beats: [0, 0.25, 0.5, 0.75, 1].map(at => TAB.left + at * innerWidth()),
    notes,
    tuplets: bar.tuplets.map(tuplet => {
      const x1 = (notes[tuplet.first]?.x ?? 0) - 8;
      const x2 = (notes[tuplet.last]?.x ?? 0) + 8;
      return { x1, x2, label: tuplet.label, labelX: (x1 + x2) / 2 };
    })
  };
}
```

```html
<!-- src/app/components/workout/workout-stage/workout-stage.component.html -->
<ng-template #tab let-bar let-lit="lit" let-playhead="playhead" let-dots="dots">
  <svg class="tab" [attr.viewBox]="'0 0 ' + bar.width + ' ' + bar.height" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Tab for the bar">
    @for (y of bar.strings; track $index) {
      <line class="string" x1="28" [attr.x2]="bar.width - 20" [attr.y1]="y" [attr.y2]="y" />
    }
    @for (x of bar.beats; track $index) {
      <line class="beat" [class.edge]="$first || $last" [attr.x1]="x" [attr.x2]="x" [attr.y1]="bar.strings[0]" [attr.y2]="bar.strings[bar.strings.length - 1]" />
    }
    @for (tuplet of bar.tuplets; track $index) {
      <!-- Broken around its number, as engraved tuplets are. -->
      <path class="tuplet" [attr.d]="'M' + tuplet.x1 + ' 51 V45 H' + (tuplet.labelX - 7) + ' M' + (tuplet.labelX + 7) + ' 45 H' + tuplet.x2 + ' V51'" />
      <text class="tuplet-label" [attr.x]="tuplet.labelX" y="49">{{ tuplet.label }}</text>
    }
    @if (playhead !== null) {
      <line class="playhead" [attr.x1]="playhead" [attr.x2]="playhead" y1="8" [attr.y2]="bar.height - 4" />
    }
    @for (note of bar.notes; track $index) {
      <g [class.lit]="lit === $index">
        @if (note.mark) {
          <text class="mark" [attr.x]="note.x" y="16">{{ note.mark }}</text>
        }
        @if (note.pick) {
          <text class="pick" [attr.x]="note.x" y="33">{{ note.pick }}</text>
        }
        <rect class="fret-ground" [attr.x]="note.x - 11" [attr.y]="note.y - 11" width="22" height="22" rx="5" />
        <text class="fret" [attr.x]="note.x" [attr.y]="note.y" [attr.fill]="note.colour">{{ note.fret }}</text>
        <text class="interval" [attr.x]="note.x" [attr.y]="bar.labelY" [attr.fill]="note.colour">{{ note.interval }}</text>
        @if (dots?.[$index]; as dot) {
          <circle class="dot" [class]="'dot ' + dot" [attr.cx]="note.x" [attr.cy]="bar.dotY" r="6">
            <title>{{ dot }}</title>
          </circle>
          @if (dot === 'early' || dot === 'late') {
            <text class="dot-arrow" [attr.x]="note.x + (dot === 'early' ? -11 : 11)" [attr.y]="bar.dotY">{{ dot === 'early' ? '‹' : '›' }}</text>
          }
        }
      </g>
    }
  </svg>
</ng-template>

<section class="stage" aria-label="Stage">
  <header class="strip">
    <span class="caption">{{ caption }}</span>
    <span class="field">Chord <strong>{{ shown.chord || '-' }}</strong></span>
    <span class="field">Next <strong>{{ shown.nextChord || '-' }}</strong></span>
    <span class="field">♩ = <strong>{{ tempo }}</strong></span>
  </header>

  <div class="main">
    <div class="turn" [class.call]="shown.turn?.tone === 'call'" [class.response]="shown.turn?.tone === 'response'">
      <span class="label">{{ shown.turn?.label ?? 'READY' }}</span>
      <span class="prompt">{{ shown.turn?.prompt ?? 'Play counts you in' }}</span>
      <span class="counter" aria-label="Attempt">
        @for (circle of circles; track circle.number) {
          <span class="attempt" [class]="'attempt ' + circle.state + ' ' + circle.grade" [title]="circle.title">{{ circle.number }}</span>
        }
      </span>
      @if (verdictLine) {
        <span class="verdict">{{ verdictLine }}</span>
      }
      @if (shown.letter) {
        <span class="letter">{{ shown.letter }}<small>{{ shown.quality }}</small></span>
      } @else {
        <span class="line">{{ shown.quality }}</span>
      }
    </div>
    <div class="bar">
      @if (shown.bar) {
        <ng-container *ngTemplateOutlet="tab; context: { $implicit: shown.bar, lit: litNote, playhead: playheadX, dots: dots }" />
      }
    </div>
  </div>

  <div class="next">
    <span class="next-label">NEXT<small>{{ shown.nextChord }}</small></span>
    <div class="bar small">
      @if (shown.next) {
        <ng-container *ngTemplateOutlet="tab; context: { $implicit: shown.next, lit: null, playhead: null, dots: null }" />
      } @else {
        <span class="end">Last chord</span>
      }
    </div>
  </div>

  <ol class="progress" aria-label="Exercises">
    <li>
      <button type="button" [class.current]="isCurrent('hearIt')" (click)="select('hearIt')">
        <span class="fill" [style.width.%]="isCurrent('hearIt') ? progress * 100 : 0"></span>
        <span class="name">Hear it</span>
      </button>
    </li>
    @for (exercise of exercises; track exercise.number) {
      <li>
        <button type="button" [class.current]="isCurrent(exercise.number)" [title]="exercise.title" (click)="select(exercise.number)">
          <span class="fill" [style.width.%]="isCurrent(exercise.number) ? progress * 100 : 0"></span>
          <span class="name">{{ exercise.number }}</span>
        </button>
      </li>
    }
  </ol>
</section>
```

```scss
// src/app/components/workout/workout-stage/workout-stage.component.scss
// The stage: the video's layout in the page's own colours - the turn amber over a call and green over a response, as
// the score's frames were, the tab on a light panel, the strip flat with colour only on the exercise on screen.
:host {
  display: block;
  --stage-call: #f1c40f;
  --stage-response: #27ae60;
  --stage-panel: #fdfefe;
  --stage-ink: #1b2631;
}

.stage {
  display: grid;
  gap: 0.6rem;
}

.strip {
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

  .field {
    color: var(--workout-muted, #adbcc8);

    strong {
      color: var(--workout-ink, #ecf0f1);
    }
  }
}

.main {
  display: grid;
  grid-template-columns: minmax(10rem, 13rem) 1fr;
  gap: 0.6rem;
}

.turn {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.35rem;
  padding: 0.8rem 0.6rem;
  border: 3px solid var(--workout-line, #46617c);
  border-radius: 8px;
  text-align: center;

  &.call {
    border-color: var(--stage-call);

    .label {
      color: var(--stage-call);
    }
  }

  &.response {
    border-color: var(--stage-response);

    .label {
      color: var(--stage-response);
    }
  }

  .label {
    font-size: 1.5rem;
    font-weight: 800;
    letter-spacing: 0.05em;
  }

  .prompt {
    color: var(--workout-muted, #adbcc8);
  }

  .counter {
    display: flex;
    gap: 0.4rem;
    margin: 0.3rem 0;
  }

  .attempt {
    display: grid;
    place-items: center;
    width: 1.9rem;
    height: 1.9rem;
    border: 2px solid var(--workout-line, #46617c);
    border-radius: 50%;
    font-weight: 700;
    color: var(--workout-muted, #adbcc8);

    &.done {
      border-color: var(--stage-response);
      color: var(--stage-response);
    }

    &.current {
      border-color: var(--stage-response);
      background: var(--stage-response);
      color: #fff;
    }
  }

  // How each attempt went, once its verdict is in: the ladder's lines, 90% and 75%.
  .attempt.good {
    box-shadow: 0 0 0 3px #27ae60;
  }

  .attempt.fair {
    box-shadow: 0 0 0 3px #f5b041;
  }

  .attempt.poor {
    box-shadow: 0 0 0 3px #e74c3c;
  }

  .attempt.pending {
    box-shadow: 0 0 0 3px rgba(173, 188, 200, 0.35);
  }

  .verdict {
    font-size: 0.8rem;
    color: var(--workout-ink, #ecf0f1);
  }

  .letter {
    font-size: 4.2rem;
    font-weight: 800;
    line-height: 1;

    small {
      font-size: 1.2rem;
      font-weight: 600;
      margin-left: 0.2rem;
      color: var(--workout-muted, #adbcc8);
    }
  }

  .line {
    font-weight: 600;
  }
}

.bar {
  display: flex;
  align-items: center;
  padding: 0.3rem 0.5rem;
  border-radius: 8px;
  background: var(--stage-panel);
  min-height: 12rem;

  &.small {
    min-height: 0;
    max-width: 32rem;
    opacity: 0.85;
  }

  .end {
    padding: 0.6rem;
    color: #7f8c8d;
  }
}

.next {
  display: grid;
  grid-template-columns: minmax(10rem, 13rem) 1fr;
  gap: 0.6rem;
  align-items: center;

  .next-label {
    text-align: center;
    font-weight: 800;
    letter-spacing: 0.05em;
    color: var(--workout-muted, #adbcc8);

    small {
      display: block;
      font-weight: 600;
      letter-spacing: 0;
      color: var(--workout-ink, #ecf0f1);
    }
  }
}

.tab {
  width: 100%;
  height: auto;
  font-family: system-ui, sans-serif;

  .string {
    stroke: #95a5a6;
    stroke-width: 1;
  }

  .beat {
    stroke: #d5dbdb;
    stroke-width: 1;

    &.edge {
      stroke: #566573;
      stroke-width: 2;
    }
  }

  .tuplet {
    fill: none;
    stroke: #566573;
    stroke-width: 1.2;
  }

  .tuplet-label,
  .pick,
  .mark {
    text-anchor: middle;
    font-size: 13px;
    fill: #566573;
  }

  .mark {
    fill: #d68910;
    font-size: 15px;
  }

  .fret-ground {
    fill: var(--stage-panel);
  }

  .fret {
    text-anchor: middle;
    dominant-baseline: central;
    font-size: 18px;
    font-weight: 700;
  }

  .interval {
    text-anchor: middle;
    font-size: 12px;
    font-weight: 600;
  }

  .dot {
    stroke-width: 2;

    &.right {
      fill: #27ae60;
      stroke: #27ae60;
    }

    &.early,
    &.late {
      fill: #f5b041;
      stroke: #f5b041;
    }

    &.wrong {
      fill: #e74c3c;
      stroke: #e74c3c;
    }

    &.missed {
      fill: none;
      stroke: #95a5a6;
      stroke-dasharray: 3 2;
    }

    &.hit {
      fill: none;
      stroke: #27ae60;
      stroke-width: 3;
    }

    &.miss-live {
      fill: none;
      stroke: #e74c3c;
      stroke-width: 3;
    }

    &.waiting {
      fill: none;
      stroke: #d5dbdb;
    }
  }

  .dot-arrow {
    text-anchor: middle;
    dominant-baseline: central;
    font-size: 16px;
    font-weight: 700;
    fill: #b9770e;
  }

  .playhead {
    stroke: var(--stage-response);
    stroke-width: 2;
    opacity: 0.7;
  }

  .lit .fret-ground {
    fill: #fdebd0;
    stroke: #d68910;
    stroke-width: 2;
  }
}

.progress {
  display: grid;
  grid-template-columns: 1.6fr repeat(10, 1fr);
  gap: 0.25rem;
  margin: 0;
  padding: 0;
  list-style: none;

  button {
    position: relative;
    width: 100%;
    overflow: hidden;
    padding: 0.3rem 0;
    border: 1px solid var(--workout-line, #46617c);
    border-radius: 4px;
    background: none;
    color: inherit;
    font: inherit;
    cursor: pointer;

    &.current {
      border-color: var(--workout-current, #3498db);
    }

    &:hover:not(.current) {
      border-color: var(--workout-muted, #adbcc8);
    }
  }

  .fill {
    position: absolute;
    inset: 0 auto 0 0;
    background: var(--workout-current, #3498db);
    opacity: 0.55;
  }

  .name {
    position: relative;
    font-weight: 600;
  }
}
```

**Step 4: Run it to see it pass** - 12 specs.

**Step 5: Commit**

```powershell
cd client; git add src/app/components/workout/workout-stage/workout-stage.component.ts src/app/components/workout/workout-stage/workout-stage.component.html src/app/components/workout/workout-stage/workout-stage.component.scss src/app/components/workout/workout-stage/workout-stage.component.spec.ts
```

Commit message (never stage `client/yarn.lock`):

```
feat: Draw the Mode Workout's stage, with the marks on it

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

---

### Task 14: Put the stage and listening on the page

The page opens on the stage, with a **Stage | Tab** toggle. The score publishes its clock and plays offstage. A listen
row: **Listen** (the headphones ask first), a mic picker when there is more than one, **Calibrate**, the message, and
"Last verdict took N ms (webgl)". While calibrating, a panel names each of its five steps in place of the stage, and
the score plays the calibration instead of the exercise; when it ends, the exercise comes back and the running-all-ten
advance does not fire.

**Files:**
- Modify: `client/src/app/services/workout-page.ts`
- Modify: `client/src/app/services/workout.service.ts`
- Modify: `client/src/app/components/workout/workout-score/workout-score.component.ts`
- Modify: `client/src/app/components/workout/workout.component.ts`
- Modify: `client/src/app/components/workout/workout.component.html`
- Modify: `client/src/app/components/workout/workout.component.scss`
- Test: `client/src/app/components/workout/workout.component.spec.ts`
- Test: `client/src/app/services/workout.service.spec.ts`

**Step 1: Write the failing tests.** The page's stand-in score gains `offstage` and `clock$`.

```diff
diff --git a/client/src/app/components/workout/workout.component.spec.ts b/client/src/app/components/workout/workout.component.spec.ts
index 8fef1e9..2cb9962 100644
--- a/client/src/app/components/workout/workout.component.spec.ts
+++ b/client/src/app/components/workout/workout.component.spec.ts
@@ -1,7 +1,10 @@
 import { Component, EventEmitter, Input, Output } from '@angular/core';
 import { ComponentFixture, TestBed } from '@angular/core/testing';
+import { BehaviorSubject } from 'rxjs';
 import { Router, provideRouter } from '@angular/router';
 import { ComposerService } from '../../services/composer.service';
+import { WorkoutListenerService } from '../../services/workout-listen/workout-listener.service';
+import { PlaybackClock } from '../../services/workout-stage';
 import { WorkoutView } from '../../services/workout-views';
 import { WorkoutService } from '../../services/workout.service';
 import { WorkoutComponent } from './workout.component';
@@ -14,9 +17,11 @@ class StubScoreComponent {
   @Input() chordNames: readonly string[] = [];
   @Input() looping = false;
   @Input() metronome = false;
+  @Input() offstage = false;
   @Output() readonly beatPlayed = new EventEmitter<PlayedBeat | null>();
   @Output() readonly finished = new EventEmitter<void>();
   @Output() readonly playingChange = new EventEmitter<boolean>();
+  readonly clock$ = new BehaviorSubject<PlaybackClock>({ timeMs: 0, playing: false, stampMs: 0 });
   playPauses = 0;
   playOnLoads = 0;
 
@@ -111,4 +116,63 @@ describe('WorkoutComponent', () => {
     expect(replace.calls.mostRecent().args[0].masterBars.length).toBe(17);
     expect(navigate).toHaveBeenCalledWith(['/composer']);
   });
+
+  describe('the stage and listening', () => {
+    let listener: WorkoutListenerService;
+
+    beforeEach(() => {
+      listener = fixture.debugElement.injector.get(WorkoutListenerService);
+    });
+
+    it('draws the stage, with the score playing offstage, and the tab on asking', () => {
+      expect(fixture.nativeElement.querySelector('app-workout-stage')).not.toBeNull();
+      expect(score.offstage).toBeTrue();
+      workout.setDisplay('tab');
+      fixture.detectChanges();
+      expect(fixture.nativeElement.querySelector('app-workout-stage')).toBeNull();
+      expect(score.offstage).toBeFalse();
+    });
+
+    it('asks about headphones before it asks for the mic, and Not now leaves it off', () => {
+      const start = spyOn(listener, 'start').and.resolveTo();
+      fixture.componentInstance.toggleListening();
+      expect(fixture.componentInstance.askingHeadphones).toBeTrue();
+      expect(start).not.toHaveBeenCalled();
+      fixture.componentInstance.dismissHeadphones();
+      expect(start).not.toHaveBeenCalled();
+
+      fixture.componentInstance.toggleListening();
+      fixture.componentInstance.startListening();
+      expect(start).toHaveBeenCalledTimes(1);
+      expect(fixture.componentInstance.askingHeadphones).toBeFalse();
+    });
+
+    it('listens for the responses of the exercise on screen', () => {
+      const listenTo = spyOn(listener, 'listenTo');
+      workout.select(2);
+      expect(listenTo).toHaveBeenCalledTimes(1);
+      expect(listenTo.calls.mostRecent().args[0].length).toBe(12);
+      workout.select('hearIt');
+      expect(listenTo.calls.mostRecent().args[0]).toEqual([]);
+    });
+
+    it('plays the calibration through the score in place of the exercise, and hands back when it ends', () => {
+      const begin = spyOn(listener, 'beginCalibration');
+      const finish = spyOn(listener, 'finishCalibration').and.resolveTo();
+      fixture.componentInstance.calibrate();
+      fixture.detectChanges();
+      expect(begin).toHaveBeenCalledTimes(1);
+      expect(score.view).toBe(fixture.componentInstance.calibration?.view ?? null);
+      expect(score.view?.score.masterBars.length).toBe(5);
+      expect(score.offstage).toBeTrue();
+      expect(score.playOnLoads).toBe(1);
+
+      score.finished.emit();
+      fixture.detectChanges();
+      expect(finish).toHaveBeenCalledTimes(1);
+      expect(score.view).toBe(workout.getPage().view);
+      // The calibration's end is not the exercise's: running all ten does not move on.
+      expect(workout.getPage().state.selection).toBe(1);
+    });
+  });
 });
```

```diff
diff --git a/client/src/app/services/workout.service.spec.ts b/client/src/app/services/workout.service.spec.ts
index 14fc11d..eaa5232 100644
--- a/client/src/app/services/workout.service.spec.ts
+++ b/client/src/app/services/workout.service.spec.ts
@@ -34,6 +34,12 @@ describe('WorkoutService', () => {
     expect(service.getPage().view?.score.tempo).toBe(80);
   });
 
+  it('opens on the stage, and shows the tab on asking', () => {
+    expect(service.getPage().state.display).toBe('stage');
+    service.setDisplay('tab');
+    expect(service.getPage().state.display).toBe('tab');
+  });
+
   it('puts Hear it on screen', () => {
     service.select('hearIt');
     expect(service.getPage().view?.frames[1]?.label).toBe('Ionian (Major), up');
```

**Step 2: Run them to see them fail**

```powershell
cd client; npx ng test --watch=false --browsers=ChromeHeadless --include="src/app/components/workout/workout.component.spec.ts" --include="src/app/services/workout.service.spec.ts"
```

Expected: compile errors - no `setDisplay`, no `display`.

**Step 3: Implement**

```diff
diff --git a/client/src/app/services/workout-page.ts b/client/src/app/services/workout-page.ts
index 1dc8209..ce6dae6 100644
--- a/client/src/app/services/workout-page.ts
+++ b/client/src/app/services/workout-page.ts
@@ -29,6 +29,8 @@ export interface WorkoutPageState {
   /** Play the exercise once, loop it, or run on through all ten. */
   playMode: 'once' | 'loop' | 'all';
   metronome: boolean;
+  /** The stage - one big bar at a time, as the video draws it - or the whole exercise as scrolling tab. */
+  display: 'stage' | 'tab';
 }
 
 /** A Lydian in A on standard guitar, the workout the page was designed around, at the tempo ladder's first step. */
@@ -41,7 +43,8 @@ export const DEFAULT_WORKOUT_STATE: WorkoutPageState = {
   loop: null,
   selection: 1,
   playMode: 'once',
-  metronome: false
+  metronome: false,
+  display: 'stage'
 };
 
 /** The tempos the page accepts, in BPM: the composer's own range (`MIN_TEMPO_BPM`, `MAX_TEMPO_BPM`). */
```

```diff
diff --git a/client/src/app/services/workout.service.ts b/client/src/app/services/workout.service.ts
index 44e5ec4..38111f2 100644
--- a/client/src/app/services/workout.service.ts
+++ b/client/src/app/services/workout.service.ts
@@ -131,6 +131,10 @@ export class WorkoutService {
     this.update({ metronome });
   }
 
+  setDisplay(display: WorkoutPageState['display']): void {
+    this.update({ display });
+  }
+
   /**
    * The player reached the end of what is on screen. Running all ten, puts the next exercise on screen and answers
    * true - play it; otherwise, and after the tenth, false.
```

```diff
diff --git a/client/src/app/components/workout/workout-score/workout-score.component.ts b/client/src/app/components/workout/workout-score/workout-score.component.ts
index 6c8b488..acb7f4c 100644
--- a/client/src/app/components/workout/workout-score/workout-score.component.ts
+++ b/client/src/app/components/workout/workout-score/workout-score.component.ts
@@ -14,10 +14,11 @@ import {
   inject
 } from '@angular/core';
 import * as alphaTab from '@coderline/alphatab';
-import { Subject, takeUntil } from 'rxjs';
+import { BehaviorSubject, Subject, distinctUntilChanged, map, takeUntil } from 'rxjs';
 import { AlphaTabService } from '../../../services/alpha-tab.service';
 import { ScoreDocMapperService } from '../../../services/score-doc-mapper.service';
 import { StaffHitTestService } from '../../../services/staff-hit-test.service';
+import { PlaybackClock } from '../../../services/workout-stage';
 import { WorkoutView, noteColourOf } from '../../../services/workout-views';
 
 /** Where the player is: a bar of the view, and a beat of the exercise track's voice in it. */
@@ -54,7 +55,7 @@ const SCROLL_HEADROOM = 24;
   selector: 'app-workout-score',
   standalone: true,
   template: `
-    <div class="score" #wrapper>
+    <div class="score" [class.offstage]="offstage" #wrapper>
       <div class="host" #host></div>
       @if (frame) {
         <div
@@ -82,6 +83,17 @@ const SCROLL_HEADROOM = 24;
         max-height: 60vh;
         overflow-y: auto;
       }
+      /*
+       * Hidden behind the stage, still laid out: alphaTab renders and plays only what has a width. Off the page and
+       * invisible, not display: none.
+       */
+      .score.offstage {
+        position: fixed;
+        left: -10000px;
+        top: 0;
+        width: 960px;
+        visibility: hidden;
+      }
       .turn {
         position: absolute;
         border: 3px solid;
@@ -125,6 +137,8 @@ export class WorkoutScoreComponent implements AfterViewInit, OnChanges, OnDestro
   @Input() chordNames: readonly string[] = [];
   @Input() looping = false;
   @Input() metronome = false;
+  /** Plays without being seen: the stage draws the exercise instead. */
+  @Input() offstage = false;
 
   /** The beat being played, and null once playback stops or finishes. */
   @Output() readonly beatPlayed = new EventEmitter<PlayedBeat | null>();
@@ -137,6 +151,9 @@ export class WorkoutScoreComponent implements AfterViewInit, OnChanges, OnDestro
 
   frame: PlacedFrame | null = null;
 
+  /** The player's position as alphaTab reports it, for the stage to follow and the listener to line the mic up with. */
+  readonly clock$ = new BehaviorSubject<PlaybackClock>({ timeMs: 0, playing: false, stampMs: 0 });
+
   private readonly alphaTab = inject(AlphaTabService);
   private readonly mapper = inject(ScoreDocMapperService);
   private readonly hitTest = inject(StaffHitTestService);
@@ -183,10 +200,16 @@ export class WorkoutScoreComponent implements AfterViewInit, OnChanges, OnDestro
       this.showBar(null);
       this.finished.emit();
     });
-    this.alphaTab
-      .getState()
-      .pipe(takeUntil(this.destroy$))
-      .subscribe(state => this.playingChange.emit(state.isPlaying));
+    const state$ = this.alphaTab.getState().pipe(takeUntil(this.destroy$));
+    state$
+      .pipe(
+        map(state => state.isPlaying),
+        distinctUntilChanged()
+      )
+      .subscribe(playing => this.playingChange.emit(playing));
+    state$
+      .pipe(distinctUntilChanged((a, b) => a.timePosition === b.timePosition && a.isPlaying === b.isPlaying))
+      .subscribe(state => this.clock$.next({ timeMs: state.timePosition, playing: state.isPlaying, stampMs: performance.now() }));
     this.ready = true;
     this.applyPlayback();
     this.render();
@@ -202,6 +225,7 @@ export class WorkoutScoreComponent implements AfterViewInit, OnChanges, OnDestro
   ngOnDestroy(): void {
     this.destroy$.next();
     this.destroy$.complete();
+    this.clock$.complete();
     this.alphaTab.dispose();
   }
 
```

```diff
diff --git a/client/src/app/components/workout/workout.component.ts b/client/src/app/components/workout/workout.component.ts
index d2e91a5..e4e73ae 100644
--- a/client/src/app/components/workout/workout.component.ts
+++ b/client/src/app/components/workout/workout.component.ts
@@ -1,14 +1,42 @@
-import { ChangeDetectionStrategy, ChangeDetectorRef, Component, HostListener, OnDestroy, OnInit, ViewChild, inject } from '@angular/core';
+import {
+  AfterViewInit,
+  ChangeDetectionStrategy,
+  ChangeDetectorRef,
+  Component,
+  HostListener,
+  OnDestroy,
+  OnInit,
+  ViewChild,
+  inject
+} from '@angular/core';
 import { Router } from '@angular/router';
+import { DecimalPipe } from '@angular/common';
 import { Subject, takeUntil } from 'rxjs';
 import { LoopChord, WorkoutInstrument } from '../../models/mode-workout.model';
 import { ComposerService } from '../../services/composer.service';
 import { sameLoopChord } from '../../services/mode-workout.data';
 import { WORKOUT_TEMPO_RANGE, WorkoutPageState } from '../../services/workout-page';
+import { CalibrationPlan, calibrationPlanOf } from '../../services/workout-listen/calibration-view';
+import { listenBarsOf } from '../../services/workout-listen/listen-bars';
+import { ListenState, WorkoutListenerService } from '../../services/workout-listen/workout-listener.service';
+import { Stage, stageOf, stagePositionOf } from '../../services/workout-stage';
+import { WorkoutView } from '../../services/workout-views';
 import { NeckDot, neckDotsOf } from '../../services/workout-views';
 import { WorkoutPage, WorkoutService } from '../../services/workout.service';
 import { WorkoutNeckComponent } from './workout-neck/workout-neck.component';
 import { PlayedBeat, WorkoutScoreComponent } from './workout-score/workout-score.component';
+import { WorkoutStageComponent } from './workout-stage/workout-stage.component';
+
+const LISTENING_ON: readonly ListenState['status'][] = ['starting', 'needsCalibration', 'calibrating', 'listening'];
+
+/** What calibration asks for in each of its bars (`calibration-view.ts`). */
+const CALIBRATION_STEPS: readonly string[] = [
+  'Stay quiet: listening to the room.',
+  'Stay quiet: a chord plays - does the mic hear it?',
+  'Play one note on each click.',
+  'Play one note on each click.',
+  'Done - working it out.'
+];
 
 /** The neck as it is drawn now: its window, the box's dots and the note sounding. */
 interface NeckState {
@@ -31,16 +59,18 @@ interface NeckState {
 @Component({
   selector: 'app-workout',
   standalone: true,
-  imports: [WorkoutScoreComponent, WorkoutNeckComponent],
+  imports: [DecimalPipe, WorkoutScoreComponent, WorkoutNeckComponent, WorkoutStageComponent],
   templateUrl: './workout.component.html',
   styleUrls: ['./workout.component.scss'],
-  changeDetection: ChangeDetectionStrategy.OnPush
+  changeDetection: ChangeDetectionStrategy.OnPush,
+  providers: [WorkoutListenerService]
 })
-export class WorkoutComponent implements OnInit, OnDestroy {
+export class WorkoutComponent implements OnInit, AfterViewInit, OnDestroy {
   /** By its template name, so a spec's stand-in score is found as the real one is. */
   @ViewChild('score') private score?: WorkoutScoreComponent;
 
   readonly workout = inject(WorkoutService);
+  readonly listener = inject(WorkoutListenerService);
   private readonly composer = inject(ComposerService);
   private readonly router = inject(Router);
   private readonly changes = inject(ChangeDetectorRef);
@@ -51,6 +81,10 @@ export class WorkoutComponent implements OnInit, OnDestroy {
     { id: 'guitar', name: 'Guitar' },
     { id: 'bass', name: 'Bass' }
   ];
+  readonly displays: readonly { id: WorkoutPageState['display']; name: string }[] = [
+    { id: 'stage', name: 'Stage' },
+    { id: 'tab', name: 'Tab' }
+  ];
   readonly playModes: readonly { id: WorkoutPageState['playMode']; name: string }[] = [
     { id: 'once', name: 'Once' },
     { id: 'loop', name: 'Loop' },
@@ -63,22 +97,52 @@ export class WorkoutComponent implements OnInit, OnDestroy {
 
   page: WorkoutPage = this.workout.getPage();
   chordNames: string[] = [];
+  /** The view as the stage draws it; rebuilt when the view or the loop's names change. */
+  stage: Stage | null = null;
   /** The loop chip whose picker is open. */
   editing: number | null = null;
   playing = false;
   neck: NeckState = { key: '', window: null, dots: [], lit: null };
+  listen: ListenState = this.listener.snapshot;
+  /** While calibrating: what plays instead of the exercise, and which of its steps is on. */
+  calibration: CalibrationPlan | null = null;
+  calibrationStep = 0;
+  /** Listening was asked for and the headphones notice has not been answered. */
+  askingHeadphones = false;
 
   ngOnInit(): void {
     this.workout.page$.pipe(takeUntil(this.destroy$)).subscribe(page => {
       const viewChanged = page.view !== this.page.view;
+      const chordNames = page.loop.map(chip => chip.name);
+      if (viewChanged || !this.stage || chordNames.join('|') !== this.chordNames.join('|') || page.state.tempo !== this.page.state.tempo) {
+        this.stage = page.view ? stageOf(page.view, chordNames) : null;
+        this.listener.listenTo(this.stage ? listenBarsOf(this.stage, page.state.tempo) : []);
+      }
       this.page = page;
-      this.chordNames = page.loop.map(chip => chip.name);
+      this.chordNames = chordNames;
       if (viewChanged) this.showNeckAt(null);
       this.changes.markForCheck();
     });
+    this.listener.state$.pipe(takeUntil(this.destroy$)).subscribe(listen => {
+      this.listen = listen;
+      this.changes.markForCheck();
+    });
     this.showNeckAt(null);
   }
 
+  ngAfterViewInit(): void {
+    const clock$ = this.score?.clock$;
+    if (!clock$) return;
+    this.listener.follow(clock$);
+    clock$.pipe(takeUntil(this.destroy$)).subscribe(clock => {
+      if (!this.calibration) return;
+      const step = stagePositionOf(clock.timeMs, this.calibration.tempo, CALIBRATION_STEPS.length)?.bar ?? 0;
+      if (step === this.calibrationStep) return;
+      this.calibrationStep = step;
+      this.changes.markForCheck();
+    });
+  }
+
   ngOnDestroy(): void {
     this.destroy$.next();
     this.destroy$.complete();
@@ -139,8 +203,69 @@ export class WorkoutComponent implements OnInit, OnDestroy {
     this.showNeckAt(played);
   }
 
+  /** What the score plays: the calibration while it runs, else the exercise on screen. */
+  get scoreView(): WorkoutView | null {
+    return this.calibration?.view ?? this.page.view;
+  }
+
+  readonly calibrationSteps = CALIBRATION_STEPS;
+
+  /** Listen asks about headphones first: the chord track plays through YOUR TURN. */
+  toggleListening(): void {
+    if (this.listen.status === 'off' || this.listen.status === 'denied' || this.listen.status === 'failed') {
+      this.askingHeadphones = true;
+    } else {
+      this.cancelCalibration();
+      this.listener.stop();
+    }
+  }
+
+  /** True from asking for the mic until listening is turned off - including while it waits for calibration. */
+  get listeningOn(): boolean {
+    return LISTENING_ON.includes(this.listen.status);
+  }
+
+  dismissHeadphones(): void {
+    this.askingHeadphones = false;
+  }
+
+  startListening(): void {
+    this.askingHeadphones = false;
+    void this.listener.start(this.listen.deviceId);
+  }
+
+  pickDevice(event: Event): void {
+    void this.listener.start(this.valueOf(event));
+  }
+
+  /** Plays the calibration through the workout's own player, as soon as it is drawn. */
+  calibrate(): void {
+    const view = this.page.view;
+    if (!view || this.calibration) return;
+    this.score?.stop();
+    this.calibration = calibrationPlanOf(view);
+    this.calibrationStep = 0;
+    this.listener.beginCalibration(this.calibration);
+    this.score?.playOnNextLoad();
+    this.changes.markForCheck();
+  }
+
+  cancelCalibration(): void {
+    if (!this.calibration) return;
+    this.score?.stop();
+    this.calibration = null;
+    this.listener.cancelCalibration();
+    this.changes.markForCheck();
+  }
+
   /** Running all ten, the next exercise goes on screen and plays as soon as it is drawn. */
   onFinished(): void {
+    if (this.calibration) {
+      this.calibration = null;
+      void this.listener.finishCalibration();
+      this.changes.markForCheck();
+      return;
+    }
     if (this.workout.advanceAfterFinish()) this.score?.playOnNextLoad();
   }
 
```

```diff
diff --git a/client/src/app/components/workout/workout.component.html b/client/src/app/components/workout/workout.component.html
index 60319d4..dff4fc0 100644
--- a/client/src/app/components/workout/workout.component.html
+++ b/client/src/app/components/workout/workout.component.html
@@ -129,6 +129,19 @@
             </button>
           }
         </span>
+        <span class="modes" role="radiogroup" aria-label="Show">
+          @for (display of displays; track display.id) {
+            <button
+              type="button"
+              role="radio"
+              [attr.aria-checked]="page.state.display === display.id"
+              [class.current]="page.state.display === display.id"
+              (click)="workout.setDisplay(display.id)"
+            >
+              {{ display.name }}
+            </button>
+          }
+        </span>
         <label class="metronome">
           <input type="checkbox" [checked]="page.state.metronome" (change)="workout.setMetronome($any($event.target).checked)" />
           Metronome
@@ -136,6 +149,38 @@
         <span class="hint">Space plays and pauses</span>
       </div>
 
+      <div class="listen">
+        <button type="button" [class.current]="listeningOn" (click)="toggleListening()">{{ listeningOn ? 'Stop listening' : 'Listen' }}</button>
+        @if (askingHeadphones) {
+          <span class="ask">
+            Headphones on? The chords play while you answer, and through speakers the mic hears them as your playing.
+            <button type="button" class="current" (click)="startListening()">Headphones on - listen</button>
+            <button type="button" (click)="dismissHeadphones()">Not now</button>
+          </span>
+        }
+        @if (listeningOn && listen.devices.length > 1) {
+          <select aria-label="Microphone" (change)="pickDevice($event)">
+            @for (device of listen.devices; track device.id) {
+              <option [value]="device.id" [selected]="device.id === listen.deviceId">{{ device.label }}</option>
+            }
+          </select>
+        }
+        @if (listeningOn && !calibration) {
+          <button type="button" [disabled]="!page.view || listen.status === 'starting'" (click)="calibrate()">
+            {{ listen.calibration ? 'Calibrate again' : 'Calibrate' }}
+          </button>
+        }
+        @if (calibration) {
+          <button type="button" (click)="cancelCalibration()">Stop calibrating</button>
+        }
+        @if (listen.message) {
+          <span class="message" role="status">{{ listen.message }}</span>
+        }
+        @if (listen.detectMs !== null) {
+          <span class="speed">Last verdict took {{ listen.detectMs | number: '1.0-0' }} ms ({{ listen.backend ?? '?' }})</span>
+        }
+      </div>
+
       @if (page.error) {
         <p class="error" role="alert">This workout cannot be built: {{ page.error }}.</p>
       }
@@ -152,6 +197,26 @@
         </p>
       }
 
+      @if (calibration) {
+        <section class="calibrating" aria-live="polite">
+          <span class="caption">Calibrating · step {{ calibrationStep + 1 }} of {{ calibrationSteps.length }}</span>
+          <strong>{{ calibrationSteps[calibrationStep] }}</strong>
+        </section>
+      } @else if (page.state.display === 'stage') {
+        <app-workout-stage
+          [stage]="stage"
+          [exercises]="page.exercises"
+          [selection]="page.state.selection"
+          [tempo]="page.state.tempo"
+          [stringCount]="page.tuning.tuning.length"
+          [clock]="score.clock$"
+          [listening]="listen.status === 'listening'"
+          [live]="listen.live"
+          [verdicts]="listen.verdicts"
+          (selected)="workout.select($event)"
+        />
+      }
+
       <!-- Above the score, which runs to four systems: the neck stays in sight while it plays. -->
       <app-workout-neck
         [tuning]="page.tuning.tuning"
@@ -163,10 +228,11 @@
 
       <app-workout-score
         #score
-        [view]="page.view"
+        [view]="scoreView"
         [chordNames]="chordNames"
         [looping]="page.state.playMode === 'loop'"
         [metronome]="page.state.metronome"
+        [offstage]="page.state.display === 'stage' || !!calibration"
         (beatPlayed)="onBeatPlayed($event)"
         (finished)="onFinished()"
         (playingChange)="onPlayingChange($event)"
```

```diff
diff --git a/client/src/app/components/workout/workout.component.scss b/client/src/app/components/workout/workout.component.scss
index 426748f..765df50 100644
--- a/client/src/app/components/workout/workout.component.scss
+++ b/client/src/app/components/workout/workout.component.scss
@@ -240,3 +240,41 @@ input[type='number'] {
     }
   }
 }
+
+// Listening: off until asked, its notices plain text beside the controls.
+.listen {
+  display: flex;
+  flex-wrap: wrap;
+  align-items: center;
+  gap: 0.4rem 0.8rem;
+  margin: 0.5rem 0;
+
+  .ask,
+  .message,
+  .speed {
+    color: var(--workout-muted);
+    font-size: 0.9rem;
+  }
+
+  .ask {
+    color: var(--workout-amber);
+  }
+}
+
+.calibrating {
+  display: grid;
+  place-items: center;
+  gap: 0.6rem;
+  min-height: 14rem;
+  border: 3px solid var(--workout-amber);
+  border-radius: 8px;
+  margin-bottom: 0.6rem;
+
+  .caption {
+    color: var(--workout-muted);
+  }
+
+  strong {
+    font-size: 1.6rem;
+  }
+}
```

**Step 4: Run them to see them pass** - 19 specs. Then type-check the app and the specs: no output. Then
`cd client; npx ng build`: no errors, and a new lazy chunk of about 6 kB - the listening worker, which the page now
reaches through the listener (`new Worker(new URL('../../workers/listen.worker', import.meta.url))`).

**Step 5: Commit**

```powershell
cd client; git add src/app/services/workout-page.ts src/app/services/workout.service.ts src/app/components/workout/workout-score/workout-score.component.ts src/app/components/workout/workout.component.ts src/app/components/workout/workout.component.html src/app/components/workout/workout.component.scss src/app/components/workout/workout.component.spec.ts src/app/services/workout.service.spec.ts
```

Commit message (never stage `client/yarn.lock`):

```
feat: Put the stage and listening on the Mode Workout page

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

---

### Task 15: Verify the whole

**Step 1: Full suite and build**

```powershell
cd client; npx ng test --watch=false --browsers=ChromeHeadless
```

Expected: every spec passes - 4,883 when this was planned (W3 left 4,782; W4 adds 101).

```powershell
cd client; npx ng build
```

Expected: no errors; the `/workout` chunk grows to about 94 kB (52 kB after W3), and the listening worker is its
own chunk of about 6 kB.

**Step 2: The stage, in the browser** (`npm start`, then `/workout`). Each was checked while proving the plan:

1. The page opens on the stage: the header strip (Exercise 1/10 and its title, the chord, the next chord, BPM); MY TURN
   (Listen) over each call, YOUR TURN (Play it back) with three circles over each response; the big chord letter; the
   bar; NEXT; and the ten-step strip, filling as it plays.
2. Play: the playhead runs across the bar and the sounding note lights; the stage turns bar by bar with the score.
3. **Tab** shows W3's page, alphaTab drawing the whole exercise; **Stage** brings the stage back, the sound unchanged.
4. Exercise 10: two sextuplet brackets in the bar, their `6` clear of the pick strokes.

**Step 3: Listening, with a stand-in mic.** The browser pane has no usable microphone, so the page's
`getUserMedia` is replaced from the dev tools console by a synthesized one that plays the exercise's notes - or chosen
mistakes - in time with the player. Paste on `/workout`:

```javascript
const fake = { ctx: new AudioContext() };
fake.dest = fake.ctx.createMediaStreamDestination();
fake.pluck = (midi, at) => {
  const osc = fake.ctx.createOscillator(), filter = fake.ctx.createBiquadFilter(), gain = fake.ctx.createGain();
  osc.type = 'sawtooth'; osc.frequency.value = 440 * 2 ** ((midi - 69) / 12);
  filter.frequency.value = 2500;
  gain.gain.setValueAtTime(0, at); gain.gain.linearRampToValueAtTime(0.5, at + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0005, at + 0.3);
  osc.connect(filter).connect(gain).connect(fake.dest); osc.start(at); osc.stop(at + 0.32);
};
navigator.mediaDevices.getUserMedia = async () => { await fake.ctx.resume(); return fake.dest.stream; };
const page = ng.getComponent(document.querySelector('app-workout'));
// Plays `events` ({ midi, songSec }) against the player, synced by the median of its first 1.5 s of reports.
fake.play = events => {
  const zeros = [];
  const sub = page.score.clock$.subscribe(clock => {
    if (!clock.playing) return;
    zeros.push(fake.ctx.currentTime - clock.timeMs / 1000 - (performance.now() - clock.stampMs) / 1000);
    if (clock.timeMs < 1500) return;
    sub.unsubscribe();
    const zero = [...zeros].sort((a, b) => a - b)[zeros.length >> 1];
    events.forEach(e => fake.pluck(e.midi, zero + e.songSec + 0.08));
  });
};
// Every response bar played as written; change an entry's midi or songSec to inject a mistake.
fake.written = tempo => page.stage.turns.flatMap((turn, bar) => turn?.tone !== 'response' ? [] :
  page.stage.bars[bar].notes.map(note => ({ midi: note.midi, songSec: (bar + note.at) * 240 / tempo })));
```

Then:

1. **Listen** → "Headphones on - listen" → the message asks for calibration.
2. **Calibrate**, then right away `fake.play([0, 1, 2, 3, 4, 5, 6, 7].map(i => ({ midi: 64, songSec: (8 + i) * 2 / 3 })))`
   (the clicks at 90 BPM; any pitch answers them). The panel steps through its five bars; then "Calibrated: your notes land about 100 ms after
   the player's" - the 80 ms the stand-in adds plus the machine's own.
3. Exercise 1, 100 BPM, Once. `const e = fake.written(100); e[1].midi += 1; e.splice(6, 1); e[9].songSec += 0.3;
   fake.play(e);` then Play. The live dots light as bars are played; each verdict replaces them: one **wrong**, one
   **missed**, one **late** (about +300 ms), the rest **right**; the circles grade; the verdict line counts them.
4. "Last verdict took N ms (webgl)" - N well under 2,400.
5. When the run ends, the stage holds its last bar - YOUR TURN, attempt 3 - with that bar's dots, circles and line.
6. Play again and stop part way through a response: the stage holds that bar, its circle stays ungraded, and the line
   reads "Attempt n: no verdict - Stopped before the bar ended." - never missed. Play goes back to the lead-in.

**Step 4:** if anything differs, stop: it is a bug in this plan's code, not in the check.

---

### Task 16: Real takes as fixtures - with the user

The design asks for "recorded guitar and bass takes as fixtures, after `harmonic-eval/real-detections.fixture.ts`".
Synthetic tones proved the plumbing; they cannot say how Basic Pitch hears a real string ringing into the next note,
which is where the finale lost points. **Tune nothing before this.**

**Step 1: Record, with the user.** On their guitar and their bass, through the mic they will use, on headphones:
exercise 1 and exercise 10 of A Lydian at 80 and 100 BPM, each played once as written and once with mistakes they call
out as they make them (a wrong note, a skipped note, one late). Save the mic's audio of each response bar - the
listener's slice, one beat either side - as a WAV in a folder outside the repo, with a note of what was played.

**Step 2: Freeze the detections.** For each take, run Basic Pitch (`WorkerDetector`, as the listener does) and write
what it reports into `client/src/app/services/workout-listen/real-takes.fixture.ts` - `[onsetSec, midi, durationSec,
confidence]` rows, as `real-detections.fixture.ts` does, with a header saying what was played, on what, and where the
audio lives. The audio itself is the user's and is not committed.

**Step 3: Spec the verdicts against them** in `real-takes.spec.ts`: each as-written take scores what the user heard
themselves play, and each mistake take marks the mistakes they called out, and no others.

**Step 4: Only then, tune** - `COST` in `verdict.ts`, `ON_TIME_SHARE`, the live marks' look-ahead - against those
specs, each change its own commit saying which take it fixes. If a take cannot pass without breaking another, record
it as a known limit in the design rather than over-fit.

---

### Task 17: Hand checks - the user's

The design's hand checks for listening. Nothing here has been performed: the browser pane lists one unlabelled audio
input and its permission prompt was not approved. A check not done is recorded as not done, never as passed.

| # | Check | How | Result |
|---|---|---|---|
| 1 | Real guitar, headphones | Calibrate, then play exercise 1 and the finale at 80 BPM. Do the live marks follow, and do the verdicts match what you played? | not performed |
| 2 | Real bass | The same on bass, 4 strings. Do the low notes (E1-A1) light? | not performed |
| 3 | Bleed | Calibrate once on speakers: is "The mic heard the chord track" shown? | not performed |
| 4 | Two devices | Calibrate on two mics (built-in and interface); switch with the picker: each keeps its own calibration, and the latencies differ. | not performed |
| 5 | Mic refused | Block the mic in the browser, press Listen: the message says listening is off and the workout plays on. | not performed |
| 6 | Speed on your machine | After a run, the "Last verdict took" line: under a bar at the tempo you play (2.4 s at 100 BPM)? | not performed |
| 7 | The stage by eye | Is the stage readable at playing distance; do the circles and dots say what you need between attempts? | not performed |

---

### Task 18: Record W4 in the design

**Files:**
- Modify: `docs/plans/2026-12-01-mode-workout-design.md`

**Step 1:** Change the status line to say W4 is implemented and on main, with its date, linking this plan.

**Step 2:** Append `## What building W4 corrected`: the suite and the chunk sizes; anything the build turned up beyond
the corrections already recorded under "What planning W4 changed"; what Task 16's takes changed, by take; and the hand
checks from Task 17 - which were performed, with what result, and which are still owed.

**Step 3: Commit and push to main** (no PR)

```powershell
git add docs/plans/2026-12-01-mode-workout-design.md
```

Commit message:

```
docs: Record Mode Workout W4 - what shipped and what building it corrected

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

Then merge the branch to main and push.
