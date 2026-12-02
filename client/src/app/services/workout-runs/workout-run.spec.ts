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
    heard: {},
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
