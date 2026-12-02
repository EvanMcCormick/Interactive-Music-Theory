import { MAX_TEMPO_BPM } from '../beat-grid-edit';
import { WorkoutRun } from './workout-run';

/**
 * The tempo ladder (W5, design Part 4). Pure, and derived from the runs kept - never stored - so clearing an exercise's
 * history clears its ladder, and a generator change carries every step over: a step is only a tempo.
 *
 * - Steps of 10 BPM from 60.
 * - **A step is passed** by a run at that tempo that scores 90% or better over the whole exercise, with no response
 *   under 75%.
 * - **Any step counts, not only the next one** (the user's decision, 2026-12-02): a pass at 90 with nothing passed
 *   before is a pass at 90, and 100 opens. Only a tempo between steps - 95 - is off the ladder: kept and scored, but it
 *   moves nothing.
 * - The ladder never sets the tempo itself: the page offers its next step as a button (the user's decision).
 */

export const LADDER_FIRST = 60;
export const LADDER_STEP = 10;
/** The highest step: the page's highest tempo, or the step below it. */
export const LADDER_LAST = LADDER_FIRST + Math.floor((MAX_TEMPO_BPM - LADDER_FIRST) / LADDER_STEP) * LADDER_STEP;

/** A whole exercise at this share right or better passes its step... */
export const PASS_ACCURACY = 0.9;
/** ...with no response under this. */
export const PASS_FLOOR = 0.75;

/** Where one exercise stands on its ladder. */
export interface ExerciseLadder {
  /** The highest step passed, or null before any. */
  passed: number | null;
  /** The step to play next: the one above `passed`, or the first. At the top, the top. */
  next: number;
}

export function onLadder(tempo: number): boolean {
  return Number.isInteger(tempo) && tempo >= LADDER_FIRST && tempo <= LADDER_LAST && (tempo - LADDER_FIRST) % LADDER_STEP === 0;
}

/** Whether `run` passes its step. A run of the finale's stand-in, over an edited loop, is not the finale. */
export function runPassesStep(run: WorkoutRun): boolean {
  return (
    run.accuracy !== null &&
    run.accuracy >= PASS_ACCURACY &&
    run.attempts.every(attempt => (attempt.verdict?.accuracy ?? 0) >= PASS_FLOOR) &&
    onLadder(run.inputs.tempo) &&
    run.replaces !== 'finale'
  );
}

/** One exercise's ladder, from its runs. */
export function exerciseLadderOf(runs: readonly WorkoutRun[]): ExerciseLadder {
  const passed = runs.filter(runPassesStep).reduce<number | null>((top, run) => Math.max(top ?? 0, run.inputs.tempo), null);
  return { passed, next: passed === null ? LADDER_FIRST : Math.min(passed + LADDER_STEP, LADDER_LAST) };
}

/** Every exercise's ladder, 1-10, from the runs of one mode on one instrument. */
export function laddersOf(runs: readonly WorkoutRun[], exercises = 10): Record<number, ExerciseLadder> {
  const ladders: Record<number, ExerciseLadder> = {};
  for (let exercise = 1; exercise <= exercises; exercise++) {
    ladders[exercise] = exerciseLadderOf(runs.filter(run => run.exercise === exercise));
  }
  return ladders;
}
