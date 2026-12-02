import { ExerciseKind, LoopChord, MODE_WORKOUT_GENERATOR_VERSION, WorkoutInstrument } from '../../models/mode-workout.model';
import { ListenBar } from '../workout-listen/listen-bars';
import { BarVerdict, NoteMark } from '../workout-listen/verdict';
import { AttemptVerdict, ListenedPass } from '../workout-listen/workout-listener.service';

/**
 * A run (W5, design Part 4): one exercise played through once - to its end, or stopped part way - with what listening
 * heard in each response. Pure: built from what the page was playing and the pass the listener reports.
 *
 * A workout is derived from its inputs, never stored, so a run keeps only those inputs and the verdicts. While the
 * generator is the same version, the inputs rebuild the run's tab exactly and its marks go back on it.
 *
 * **The player can correct any mark** (W6, the user's decision of 2026-12-02): they heard themselves better than the
 * app did. The correction is the verdict from then on - the response, the run and the ladder are scored by it - and the
 * marks listening gave are kept beside it, so the run can be saved as takes to tune listening against.
 */

/** What a run was played with: enough to rebuild its tab exactly while `generatorVersion` is the generator's own. */
export interface RunInputs {
  modeId: string;
  /** 0-11: progress is per mode, not per key, but each run says which key it was in. */
  tonic: number;
  instrument: WorkoutInstrument;
  /** A `WorkoutTuning.id`, to put the page back on it. */
  tuningId: string;
  tuningLabel: string;
  tempo: number;
  /** The loop played. */
  loop: LoopChord[];
  /** Whether that loop was edited from the mode's shipped one: opening the run sets the page's loop only then. */
  loopEdited: boolean;
  generatorVersion: number;
}

/** One response as it was heard. */
export interface RunAttempt {
  /** The view bar. */
  bar: number;
  /** The loop chord whose call it answers: 0-3. */
  chordIndex: number;
  /** 1-3. */
  attempt: number;
  /** Basic Pitch's verdict; null with a `reason` when there is none. */
  verdict: BarVerdict | null;
  reason: string | null;
  /**
   * The marks listening gave, once the player has corrected any (W6): `verdict` then holds the corrected marks. Absent
   * while nothing is corrected - every run before W6, and most after.
   */
  heardMarks?: NoteMark[];
}

export interface WorkoutRun {
  id: string;
  /** `Date.now()` when it began to play. */
  startedAt: number;
  inputs: RunInputs;
  /** 1-10. */
  exercise: number;
  /** The exercise its slot names, when another stood in for it: a run of the finale's stand-in never moves the ladder. */
  replaces: ExerciseKind | null;
  /** Listening was on and calibrated as it began. A run without it is "practised": no attempts, no score. */
  listened: boolean;
  /** Played to the end of its last response, or stopped before. */
  ended: 'finished' | 'stopped';
  /** How long it played, in seconds of the exercise. */
  playedSec: number;
  /** The exercise's responses, and how many of them were begun. */
  responses: number;
  responsesBegun: number;
  /** Each response begun, while listening. */
  attempts: RunAttempt[];
  /** The share of notes right across the whole exercise - only for a listened run, finished, with every response judged. */
  accuracy: number | null;
  /** The mean offset of every note played at the right pitch, + late; null with `accuracy`, or when none were. */
  meanOffsetMs: number | null;
}

/** What the page was playing when it began to listen for an exercise: the run's half that the pass does not know. */
export interface RunStart {
  inputs: RunInputs;
  exercise: number;
  replaces: ExerciseKind | null;
}

/** The run a pass of an exercise makes; null when the pass never reached the first response - nothing to keep. */
export function workoutRunOf(start: RunStart, pass: ListenedPass, id: string): WorkoutRun | null {
  const bars = [...pass.bars].sort((a, b) => a.bar - b.bar);
  if (bars.length === 0) return null;
  // Begun as the listener opens a response: from the start of its stretch of time, just before the bar.
  const begun = bars.filter(bar => pass.reachedSec >= bar.startSec + bar.fromSec);
  if (begun.length === 0) return null;

  const last = bars[bars.length - 1];
  const beatSec = last.barSec / 4;
  // As the listener judges a bar: played to within a beat of its end.
  const finished = pass.reachedSec >= last.startSec + last.barSec - beatSec;
  const attempts = pass.listened ? begun.map(bar => attemptOf(bar, pass.verdicts[bar.bar])) : [];
  const judged = attempts.flatMap(attempt => (attempt.verdict ? [attempt.verdict] : []));
  const scored = pass.listened && finished && judged.length === bars.length;

  return {
    id,
    startedAt: pass.startedAt,
    inputs: start.inputs,
    exercise: start.exercise,
    replaces: start.replaces,
    listened: pass.listened,
    ended: finished ? 'finished' : 'stopped',
    playedSec: Math.round(pass.reachedSec * 10) / 10,
    responses: bars.length,
    responsesBegun: begun.length,
    attempts,
    accuracy: scored ? accuracyOf(judged) : null,
    meanOffsetMs: scored ? meanOffsetOf(judged) : null
  };
}

function attemptOf(bar: ListenBar, verdict: AttemptVerdict | undefined): RunAttempt {
  const base = { bar: bar.bar, chordIndex: Math.floor((bar.bar - bar.attempt - 1) / 4), attempt: bar.attempt };
  if (verdict?.state === 'done') return { ...base, verdict: verdict.verdict, reason: null };
  if (verdict?.state === 'unavailable') return { ...base, verdict: null, reason: verdict.reason };
  return { ...base, verdict: null, reason: 'Not heard: listening was not on as it began.' };
}

/** Right notes over expected notes, every bar together: a bar of sixteenths weighs more than a bar of quarters. */
function accuracyOf(verdicts: readonly BarVerdict[]): number {
  const right = verdicts.reduce((sum, verdict) => sum + verdict.notes.filter(note => note.mark === 'right').length, 0);
  const expected = verdicts.reduce((sum, verdict) => sum + verdict.notes.length, 0);
  return expected ? right / expected : 0;
}

function meanOffsetOf(verdicts: readonly BarVerdict[]): number | null {
  const offsets = verdicts.flatMap(verdict =>
    verdict.notes.filter(note => note.mark !== 'missed' && note.mark !== 'wrong' && note.offsetMs !== null).map(note => note.offsetMs ?? 0)
  );
  return offsets.length ? Math.round(offsets.reduce((sum, offset) => sum + offset, 0) / offsets.length) : null;
}

/** The notes of a response the player has corrected: their indexes. */
export function correctedNotesOf(attempt: RunAttempt): number[] {
  const heard = attempt.heardMarks;
  const notes = attempt.verdict?.notes ?? [];
  return heard ? notes.flatMap((note, index) => (note.mark !== heard[index] ? [index] : [])) : [];
}

/** How many notes of a run the player has corrected. */
export function correctionsIn(run: WorkoutRun): number {
  return run.attempts.reduce((sum, attempt) => sum + correctedNotesOf(attempt).length, 0);
}

/**
 * `run` with note `note` of the response at view bar `bar` marked `mark` by the player - or put back as listening heard
 * it, when `mark` is null - and scored again: the response, and the run if it was scored. A response with no verdict has
 * nothing to correct, and comes back as it was.
 */
export function correctedRunOf(run: WorkoutRun, bar: number, note: number, mark: NoteMark | null): WorkoutRun {
  const attempts = run.attempts.map(attempt => {
    const verdict = attempt.verdict;
    if (attempt.bar !== bar || !verdict || note < 0 || note >= verdict.notes.length) return attempt;
    const heard = attempt.heardMarks ?? verdict.notes.map(each => each.mark);
    const marks = verdict.notes.map((each, index) => (index === note ? (mark ?? heard[index]) : each.mark));
    const { heardMarks: _, ...rest } = attempt;
    const corrected = marks.some((each, index) => each !== heard[index]);
    return { ...rest, verdict: verdictMarked(verdict, marks), ...(corrected ? { heardMarks: heard } : {}) };
  });
  const judged = attempts.flatMap(attempt => (attempt.verdict ? [attempt.verdict] : []));
  return {
    ...run,
    attempts,
    accuracy: run.accuracy === null ? null : accuracyOf(judged),
    meanOffsetMs: run.accuracy === null ? run.meanOffsetMs : meanOffsetOf(judged)
  };
}

/** `verdict` with its notes marked `marks`, its accuracy and mean offset worked out again as `barVerdictOf` does. */
function verdictMarked(verdict: BarVerdict, marks: readonly NoteMark[]): BarVerdict {
  const notes = verdict.notes.map((each, index) => ({ ...each, mark: marks[index] }));
  const right = notes.filter(each => each.mark === 'right').length;
  const offsets = notes.flatMap(each =>
    (each.mark === 'right' || each.mark === 'early' || each.mark === 'late') && each.offsetMs !== null ? [each.offsetMs] : []
  );
  return {
    notes,
    extras: verdict.extras,
    accuracy: notes.length ? right / notes.length : 0,
    meanOffsetMs: offsets.length ? offsets.reduce((sum, offset) => sum + offset, 0) / offsets.length : null
  };
}

/** Whether a run's tab can be rebuilt as it was: the generator has not changed since. */
export function rebuildableRun(run: WorkoutRun): boolean {
  return run.inputs.generatorVersion === MODE_WORKOUT_GENERATOR_VERSION;
}

/**
 * A stored value as a run, or null when it is not one. Records come back from IndexedDB, which a bug or another
 * version of the page may have written: what is read is checked before anything relies on it.
 */
export function workoutRunRecordOf(value: unknown): WorkoutRun | null {
  if (typeof value !== 'object' || value === null) return null;
  const run = value as Partial<WorkoutRun>;
  const inputs = run.inputs as Partial<RunInputs> | undefined;
  const fine =
    typeof run.id === 'string' &&
    typeof run.startedAt === 'number' &&
    typeof run.exercise === 'number' &&
    typeof run.listened === 'boolean' &&
    (run.ended === 'finished' || run.ended === 'stopped') &&
    Array.isArray(run.attempts) &&
    (run.accuracy === null || typeof run.accuracy === 'number') &&
    typeof inputs === 'object' &&
    inputs !== null &&
    typeof inputs.modeId === 'string' &&
    typeof inputs.tonic === 'number' &&
    (inputs.instrument === 'guitar' || inputs.instrument === 'bass') &&
    typeof inputs.tempo === 'number' &&
    typeof inputs.generatorVersion === 'number' &&
    Array.isArray(inputs.loop);
  return fine ? (run as WorkoutRun) : null;
}
