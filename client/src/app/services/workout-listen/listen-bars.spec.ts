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
