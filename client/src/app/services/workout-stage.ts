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
