import { NoteMark } from '../workout-listen/verdict';
import { AttemptVerdict } from '../workout-listen/workout-listener.service';
import { PASS_ACCURACY, PASS_FLOOR, onLadder, runPassesStep } from './workout-ladder';
import { WorkoutRun, correctedNotesOf, correctionsIn, rebuildableRun } from './workout-run';

/**
 * What the History view shows of an exercise's runs (W5, design Part 4), and what opening one puts back on the stage.
 * Pure.
 */

/** One run as a line of the history. */
export interface HistoryRow {
  run: WorkoutRun;
  /** When it was played: `2 Dec, 09:14`. */
  when: string;
  /** The key it was played in: `A`. */
  key: string;
  tempo: number;
  /** A tempo between the ladder's steps: kept and scored, but it moves no ladder. */
  offLadder: boolean;
  /** `86%`, `Practised`, `Stopped · 5 of 12 responses`, `Not scored: 2 responses had no verdict`. */
  result: string;
  /** `12 ms late`, `On time`, or ''. */
  timing: string;
  /** How many of its notes the player corrected (W6): its score is theirs. */
  corrections: number;
  /** It passed its step. */
  passed: boolean;
  /** Its marks can go back on its tab: it was listened to, and the generator has not changed since. */
  openable: boolean;
  /** Why a listened run cannot be opened; null when it can, or was never listened to. */
  note: string | null;
}

/**
 * Built once. `Intl`, not Angular's `DatePipe`: nothing else in the app formats a date, and the pipe would pull its
 * formatting code into the first bundle every page loads.
 */
const WHEN = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** When a run was played, in the viewer's own time zone: `2 Dec, 09:14`. */
export function runTimeOf(startedAt: number): string {
  return WHEN.format(startedAt);
}

/** Within this, either way, a run's mean offset reads as on time. */
const ON_TIME_MS = 10;
/** How many scored runs the trend draws, the latest. */
export const TREND_RUNS = 20;
/**
 * The trend's bottom. Runs worth practising lie between here and 100%, and on a scale from 0 the step between 88% and a
 * pass at 92% would be a pixel or two; anything lower sits on the bottom.
 */
export const TREND_FLOOR = 0.5;

/** An exercise's runs as history lines, newest first. `tonicNames` names the keys as the page does, 0-11. */
export function historyRowsOf(runs: readonly WorkoutRun[], tonicNames: readonly string[]): HistoryRow[] {
  return [...runs]
    .sort((a, b) => b.startedAt - a.startedAt)
    .map(run => {
      const rebuildable = rebuildableRun(run);
      return {
        run,
        when: runTimeOf(run.startedAt),
        key: tonicNames[run.inputs.tonic] ?? `${run.inputs.tonic}`,
        tempo: run.inputs.tempo,
        offLadder: !onLadder(run.inputs.tempo),
        result: resultOf(run),
        timing: timingOf(run.meanOffsetMs),
        corrections: correctionsIn(run),
        passed: runPassesStep(run),
        openable: run.attempts.length > 0 && rebuildable,
        note: run.attempts.length > 0 && !rebuildable ? 'Made by an earlier generator: its tab cannot be rebuilt, so only its numbers are shown.' : null
      };
    });
}

function resultOf(run: WorkoutRun): string {
  const stopped = `${run.responsesBegun} of ${run.responses} responses`;
  if (!run.listened) return run.ended === 'finished' ? 'Practised' : `Practised · stopped, ${stopped}`;
  if (run.accuracy !== null) return `${Math.round(run.accuracy * 100)}%`;
  if (run.ended === 'stopped') return `Stopped · ${stopped}`;
  const unheard = run.responses - run.attempts.filter(attempt => attempt.verdict !== null).length;
  return `Not scored: ${unheard} ${unheard === 1 ? 'response' : 'responses'} had no verdict`;
}

function timingOf(meanOffsetMs: number | null): string {
  if (meanOffsetMs === null) return '';
  if (Math.abs(meanOffsetMs) < ON_TIME_MS) return 'On time';
  return `${Math.abs(meanOffsetMs)} ms ${meanOffsetMs < 0 ? 'early' : 'late'}`;
}

/** Where `accuracy` falls in a trend `height` high: 100% at the top, `TREND_FLOOR` and below at the bottom. */
export function trendYOf(accuracy: number, height: number): number {
  const share = (Math.min(1, Math.max(TREND_FLOOR, accuracy)) - TREND_FLOOR) / (1 - TREND_FLOOR);
  return round(height - share * height);
}

/** The accuracy trend: the latest scored runs, oldest first, as polyline points in a `width` x `height` box. */
export function accuracyTrendOf(runs: readonly WorkoutRun[], width: number, height: number): string {
  const scored = [...runs]
    .filter(run => run.accuracy !== null)
    .sort((a, b) => a.startedAt - b.startedAt)
    .slice(-TREND_RUNS);
  if (scored.length < 2) return '';
  const step = width / (scored.length - 1);
  return scored.map((run, index) => `${round(index * step)},${trendYOf(run.accuracy ?? 0, height)}`).join(' ');
}

function round(value: number): number {
  return Math.round(value * 10) / 10;
}

/** One response on the review's grid. */
export interface ReviewCell {
  bar: number;
  chordIndex: number;
  attempt: number;
  grade: 'good' | 'fair' | 'poor' | 'unavailable';
  /** `Attempt 2: 83%`, or why it has no verdict. */
  title: string;
}

/** A run opened on the stage: its verdicts by view bar, for the stage's marks, and its responses as a grid. */
export interface RunReview {
  run: WorkoutRun;
  /** `2 Dec, 09:14 · 86%`, or `not scored`. */
  caption: string;
  verdicts: Record<number, AttemptVerdict>;
  cells: ReviewCell[];
}

export function runReviewOf(run: WorkoutRun): RunReview {
  const verdicts: Record<number, AttemptVerdict> = {};
  const cells = run.attempts.map(attempt => {
    const verdict = attempt.verdict;
    verdicts[attempt.bar] = verdict ? { state: 'done', verdict } : { state: 'unavailable', reason: attempt.reason ?? 'No verdict.' };
    const grade: ReviewCell['grade'] = !verdict
      ? 'unavailable'
      : verdict.accuracy >= PASS_ACCURACY
        ? 'good'
        : verdict.accuracy >= PASS_FLOOR
          ? 'fair'
          : 'poor';
    const title = verdict ? `Attempt ${attempt.attempt}: ${Math.round(verdict.accuracy * 100)}%` : `Attempt ${attempt.attempt}: ${attempt.reason ?? 'no verdict'}`;
    return { bar: attempt.bar, chordIndex: attempt.chordIndex, attempt: attempt.attempt, grade, title };
  });
  const result = run.accuracy === null ? 'not scored' : `${Math.round(run.accuracy * 100)}%`;
  return { run, caption: `${runTimeOf(run.startedAt)} · ${result}`, verdicts, cells };
}

/** The marks a player can give a note, in the palette's order, with their names. */
export const NOTE_MARKS: readonly { mark: NoteMark; name: string }[] = [
  { mark: 'right', name: 'Right' },
  { mark: 'early', name: 'Early' },
  { mark: 'late', name: 'Late' },
  { mark: 'wrong', name: 'Wrong note' },
  { mark: 'missed', name: 'Missed' }
];

/** One note of a response under review (W6): its mark, what listening heard, and whether the player corrected it. */
export interface ReviewNote {
  index: number;
  mark: NoteMark;
  heard: NoteMark;
  corrected: boolean;
  /** `Note 3: late`, or `Note 3: right - heard late`. */
  title: string;
}

/** The notes of the response at view bar `bar` of `run`; none when it has no verdict. */
export function reviewNotesOf(run: WorkoutRun, bar: number): ReviewNote[] {
  const attempt = run.attempts.find(each => each.bar === bar);
  if (!attempt?.verdict) return [];
  const corrected = new Set(correctedNotesOf(attempt));
  const nameOf = (mark: NoteMark): string => (NOTE_MARKS.find(each => each.mark === mark)?.name ?? mark).toLowerCase();
  return attempt.verdict.notes.map((note, index) => {
    const heard = attempt.heardMarks?.[index] ?? note.mark;
    const changed = corrected.has(index);
    const title = `Note ${index + 1}: ${nameOf(note.mark)}${changed ? ` - heard ${nameOf(heard)}` : ''}`;
    return { index, mark: note.mark, heard, corrected: changed, title };
  });
}
