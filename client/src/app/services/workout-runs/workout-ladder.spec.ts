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
