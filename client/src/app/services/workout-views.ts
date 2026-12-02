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
