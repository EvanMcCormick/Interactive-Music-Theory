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
