import { MODE_WORKOUT_GENERATOR_VERSION } from '../../models/mode-workout.model';
import { accuracyTrendOf, historyRowsOf, reviewNotesOf, runReviewOf, runTimeOf, trendYOf } from './run-history';
import { correctedRunOf } from './workout-run';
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

  it("counts a run's corrected notes, and grades and scores a corrected response by its corrected marks (W6)", () => {
    const run = correctedRunOf(correctedRunOf(scoredRunOf(4), 2, 0, 'wrong'), 2, 1, 'missed');
    const [row] = historyRowsOf([run], ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B']);
    expect(row.corrections).toBe(2);
    expect(row.result).toBe('96%');
    expect(row.passed).toBeFalse();
    const review = runReviewOf(run);
    expect(review.cells[0].grade).toBe('poor');
    expect(review.verdicts[2]).toEqual({ state: 'done', verdict: run.attempts[0].verdict } as never);
    expect(historyRowsOf([scoredRunOf(4)], [])[0].corrections).toBe(0);
  });

  it('lists the notes of a response under review, each with its mark and what was heard, for correcting (W6)', () => {
    const run = correctedRunOf(scoredRunOf(3), 2, 3, 'late');
    expect(reviewNotesOf(run, 2)).toEqual([
      { index: 0, mark: 'right', heard: 'right', corrected: false, title: 'Note 1: right' },
      { index: 1, mark: 'right', heard: 'right', corrected: false, title: 'Note 2: right' },
      { index: 2, mark: 'right', heard: 'right', corrected: false, title: 'Note 3: right' },
      { index: 3, mark: 'late', heard: 'missed', corrected: true, title: 'Note 4: late - heard missed' }
    ]);
    const unheard = { ...run, attempts: run.attempts.map(attempt => ({ ...attempt, verdict: null })) };
    expect(reviewNotesOf(unheard, 2)).toEqual([]);
    expect(reviewNotesOf(run, 99)).toEqual([]);
  });
});
