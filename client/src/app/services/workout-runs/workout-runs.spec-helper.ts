import { MODE_WORKOUT_GENERATOR_VERSION } from '../../models/mode-workout.model';
import { ListenBar } from '../workout-listen/listen-bars';
import { BarVerdict, NoteMark } from '../workout-listen/verdict';
import { RunAttempt, RunInputs, RunStart, WorkoutRun } from './workout-run';

/** The view bars of an exercise's twelve responses: three after each of the calls at 1, 5, 9 and 13. */
export const RESPONSE_BARS: readonly number[] = [2, 3, 4, 6, 7, 8, 10, 11, 12, 14, 15, 16];

/** An exercise's twelve responses at `tempo`, four quarters each, as `listenBarsOf` would give them. */
export function exerciseBarsAt(tempo = 100): ListenBar[] {
  const barSec = 240 / tempo;
  const beatSec = barSec / 4;
  return RESPONSE_BARS.map(bar => ({
    bar,
    attempt: (bar - 1) % 4,
    startSec: bar * barSec,
    barSec,
    expected: [64, 66, 68, 69].map((midi, index) => ({ midi, onsetSec: index * beatSec, windowSec: 0.35 * beatSec })),
    fromSec: -beatSec / 2,
    toSec: barSec + beatSec / 2
  }));
}

/** A verdict on four notes with `right` of them right and the rest missed, landing `offsetMs` off. */
export function verdictWith(right: number, of = 4, offsetMs = 0): BarVerdict {
  const notes = Array.from({ length: of }, (_, index) => {
    const mark: NoteMark = index < right ? 'right' : 'missed';
    return { mark, offsetMs: mark === 'missed' ? null : offsetMs, playedMidi: mark === 'missed' ? null : 64 };
  });
  return { notes, extras: 0, accuracy: right / of, meanOffsetMs: right ? offsetMs : null };
}

export function runInputsOf(partial: Partial<RunInputs> = {}): RunInputs {
  return {
    modeId: 'lydian',
    tonic: 9,
    instrument: 'guitar',
    tuningId: 'standardGuitar-6',
    tuningLabel: 'Standard',
    tempo: 100,
    loop: [
      { degree: 0, alter: 0, quality: null, extent: 3 },
      { degree: 1, alter: 0, quality: null, extent: 3 },
      { degree: 0, alter: 0, quality: null, extent: 3 },
      { degree: 6, alter: 0, quality: null, extent: 3 }
    ],
    loopEdited: false,
    generatorVersion: MODE_WORKOUT_GENERATOR_VERSION,
    ...partial
  };
}

export function runStartOf(partial: Partial<RunInputs> = {}, exercise = 1): RunStart {
  return { inputs: runInputsOf(partial), exercise, replaces: null };
}

/**
 * A listened, finished run whose twelve responses each got `right` of four right - or, with an array, each its own -
 * and whatever else `partial` says.
 */
export function scoredRunOf(right: number | readonly number[], partial: Partial<WorkoutRun> = {}): WorkoutRun {
  const rights = typeof right === 'number' ? RESPONSE_BARS.map(() => right) : right;
  const attempts: RunAttempt[] = RESPONSE_BARS.map((bar, index) => ({
    bar,
    chordIndex: Math.floor((bar - 1) / 4),
    attempt: (bar - 1) % 4,
    verdict: verdictWith(rights[index]),
    reason: null
  }));
  const total = rights.reduce((sum, count) => sum + count, 0);
  return {
    id: `run-${Math.random()}`,
    startedAt: 1_000,
    inputs: runInputsOf(),
    exercise: 1,
    replaces: null,
    listened: true,
    ended: 'finished',
    playedSec: 40.8,
    responses: 12,
    responsesBegun: 12,
    attempts,
    accuracy: total / 48,
    meanOffsetMs: 0,
    ...partial
  };
}
