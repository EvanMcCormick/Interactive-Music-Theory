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
