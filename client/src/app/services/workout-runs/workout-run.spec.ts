import { AttemptVerdict, ListenedPass } from '../workout-listen/workout-listener.service';
import { MODE_WORKOUT_GENERATOR_VERSION } from '../../models/mode-workout.model';
import { correctedNotesOf, correctedRunOf, correctionsIn, rebuildableRun, workoutRunOf, workoutRunRecordOf } from './workout-run';
import { runPassesStep } from './workout-ladder';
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

describe('correctedRunOf (W6)', () => {
  // Twelve responses of four quarters, each all right but the first, which missed its last note: 47 of 48.
  const runWithAMiss = () => scoredRunOf([3, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4], { id: 'run-a' });

  it("takes the player's mark as the verdict, scores the response and the run by it, and keeps what listening heard", () => {
    const corrected = correctedRunOf(runWithAMiss(), 2, 3, 'right');
    const first = corrected.attempts[0];
    expect(first.verdict?.notes[3].mark).toBe('right');
    expect(first.verdict?.accuracy).toBe(1);
    expect(first.heardMarks).toEqual(['right', 'right', 'right', 'missed']);
    expect(corrected.accuracy).toBe(1);
    expect(correctedNotesOf(first)).toEqual([3]);
    expect(correctionsIn(corrected)).toBe(1);
  });

  it('puts a note back as heard - by null, or by its heard mark - and forgets the correction', () => {
    const corrected = correctedRunOf(runWithAMiss(), 2, 3, 'right');
    for (const back of [correctedRunOf(corrected, 2, 3, null), correctedRunOf(corrected, 2, 3, 'missed')]) {
      expect(back).toEqual(runWithAMiss() as never);
      expect(back.attempts[0].heardMarks).toBeUndefined();
      expect(back.accuracy).toBe(47 / 48);
    }
  });

  it('can take a pass away: a response marked down under the floor fails the step', () => {
    const run = scoredRunOf(4);
    expect(runPassesStep(run)).toBeTrue();
    const marked = correctedRunOf(correctedRunOf(run, 3, 0, 'wrong'), 3, 1, 'late');
    expect(marked.attempts[1].verdict?.accuracy).toBe(0.5);
    expect(marked.accuracy).toBe(46 / 48);
    expect(runPassesStep(marked)).toBeFalse();
  });

  it('keeps a note\'s timing as heard: a late correction still has its offset, a missed one none', () => {
    const marked = correctedRunOf(scoredRunOf(4, { meanOffsetMs: 0 }), 2, 0, 'late');
    expect(marked.attempts[0].verdict?.notes[0]).toEqual({ mark: 'late', offsetMs: 0, playedMidi: 64 });
    expect(marked.meanOffsetMs).toBe(0);
  });

  it('corrects a response of a run that was not scored, and leaves the run unscored', () => {
    const stopped = { ...runWithAMiss(), ended: 'stopped' as const, accuracy: null, meanOffsetMs: null };
    const corrected = correctedRunOf(stopped, 2, 3, 'right');
    expect(corrected.attempts[0].verdict?.accuracy).toBe(1);
    expect(corrected.accuracy).toBeNull();
  });

  it('leaves a response with no verdict, or a note it does not have, as it was', () => {
    const unheard = { ...scoredRunOf(4), attempts: scoredRunOf(4).attempts.map(attempt => ({ ...attempt, verdict: null, reason: 'Stopped before the bar ended.' })) };
    expect(correctedRunOf(unheard, 2, 0, 'wrong').attempts).toEqual(unheard.attempts);
    const run = scoredRunOf(4);
    expect(correctedRunOf(run, 2, 9, 'wrong').attempts).toEqual(run.attempts);
  });
});
