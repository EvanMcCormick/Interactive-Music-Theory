import { DETECTION_SAMPLE_RATE } from '../note-detector';
import { ExpectedNote } from '../workout-listen/listen-bars';
import { NoteMark } from '../workout-listen/verdict';
import { RunInputs, WorkoutRun } from './workout-run';
import { HeardRun } from './workout-runs.service';

/**
 * A run saved as takes (W6): what the player played into the mic, what listening made of it, and what they say they
 * played - the truth listening is tuned against. Pure.
 *
 * **Save takes** downloads one as a JSON file, the audio in it, to keep outside the repository. The fixture script
 * (`client/tools/workout-takes-fixture.cjs`) takes a folder of them to `real-takes.fixture.ts`, without the audio:
 * what Basic Pitch reported is enough to judge a take again, so the specs run with no audio, model or GPU - the way
 * `harmonic-eval/real-detections.fixture.ts` keeps a real recording.
 */

export const TAKE_FORMAT = 'mode-workout-take';
export const TAKE_VERSION = 1;

/** A note Basic Pitch reported: `[onsetSec, midi, durationSec, confidence]`, the onset from the audio's start. */
export type TakeNote = [number, number, number, number];

/** One response of a take. */
export interface TakeBar {
  /** The view bar. */
  bar: number;
  /** The loop chord whose call it answers, 0-3, and which answer, 1-3. */
  chordIndex: number;
  attempt: number;
  /** As the listener had it (`ListenBar`): the bar's length, its stretch of time, and the call's notes. */
  barSec: number;
  fromSec: number;
  toSec: number;
  expected: ExpectedNote[];
  /** What Basic Pitch reported for the audio. */
  detected: TakeNote[];
  /** How far the audio begins before the bar: a beat. */
  leadSec: number;
  /** The calibrated latency taken off as it was cut. */
  latencySec: number;
  /** Where Basic Pitch ran: `webgl`, `cpu`. */
  backend: string | null;
  /** The marks listening gave as it was played. */
  heard: NoteMark[];
  /** The marks as the player says they played: the truth. */
  truth: NoteMark[];
  /** The audio Basic Pitch was given: 16-bit PCM, mono, at the take's `sampleRate`, in base64. Not in the fixture. */
  audio?: string;
}

export interface WorkoutTake {
  format: typeof TAKE_FORMAT;
  version: typeof TAKE_VERSION;
  /** When it was saved, ISO 8601. */
  savedAt: string;
  run: { id: string; startedAt: number; exercise: number; inputs: RunInputs };
  /** The mic it was played into, as the browser names it; null when it gave no name. */
  device: string | null;
  sampleRate: number;
  /** Each response judged, in order. */
  bars: TakeBar[];
}

/**
 * `run` as takes: each response listening judged and still holds the audio of. The truth is the run's marks as they
 * stand - Save takes says so: the player corrects first, then saves.
 */
export function workoutTakeOf(run: WorkoutRun, heard: HeardRun, device: string | null, savedAt: Date): WorkoutTake {
  const bars = run.attempts.flatMap(attempt => {
    const verdict = attempt.verdict;
    const listened = heard.heard[attempt.bar];
    const bar = heard.bars.find(each => each.bar === attempt.bar);
    if (!verdict || !listened || !bar) return [];
    const truth = verdict.notes.map(note => note.mark);
    const take: TakeBar = {
      bar: attempt.bar,
      chordIndex: attempt.chordIndex,
      attempt: attempt.attempt,
      barSec: bar.barSec,
      fromSec: bar.fromSec,
      toSec: bar.toSec,
      expected: bar.expected,
      detected: listened.detected.map(note => [
        roundTo(note.onsetSec, 4),
        note.pitch,
        roundTo(note.offsetSec - note.onsetSec, 4),
        roundTo(note.confidence, 3)
      ]),
      leadSec: listened.leadSec,
      latencySec: listened.latencySec,
      backend: listened.backend,
      heard: attempt.heardMarks ?? truth,
      truth,
      audio: pcm16Base64Of(listened.audio)
    };
    return [take];
  });
  return {
    format: TAKE_FORMAT,
    version: TAKE_VERSION,
    savedAt: savedAt.toISOString(),
    run: { id: run.id, startedAt: run.startedAt, exercise: run.exercise, inputs: run.inputs },
    device,
    sampleRate: DETECTION_SAMPLE_RATE,
    bars
  };
}

/** `take-lydian-ex1-100bpm-2026-12-02-0914.json`: the mode, exercise, tempo and when it was played, in local time. */
export function takeFileNameOf(take: WorkoutTake): string {
  const at = new Date(take.run.startedAt);
  const two = (value: number): string => `${value}`.padStart(2, '0');
  const when = `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}-${two(at.getHours())}${two(at.getMinutes())}`;
  return `take-${take.run.inputs.modeId}-ex${take.run.exercise}-${take.run.inputs.tempo}bpm-${when}.json`;
}

/** Audio as 16-bit PCM in base64: half the size of floats, and as much as a mic gives. */
export function pcm16Base64Of(audio: Float32Array): string {
  const bytes = new Uint8Array(audio.length * 2);
  const view = new DataView(bytes.buffer);
  audio.forEach((sample, index) => {
    const clamped = Math.max(-1, Math.min(1, sample));
    view.setInt16(index * 2, Math.round(clamped * 0x7fff), true);
  });
  // In chunks: `String.fromCharCode` takes its arguments on the stack.
  let binary = '';
  for (let at = 0; at < bytes.length; at += 0x8000) binary += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  return btoa(binary);
}

/** `pcm16Base64Of` read back. */
export function audioOfPcm16Base64(text: string): Float32Array {
  const binary = atob(text);
  const view = new DataView(new ArrayBuffer(binary.length));
  for (let index = 0; index < binary.length; index++) view.setUint8(index, binary.charCodeAt(index));
  return Float32Array.from({ length: binary.length / 2 }, (_, index) => view.getInt16(index * 2, true) / 0x7fff);
}

const MARKS: readonly string[] = ['right', 'early', 'late', 'wrong', 'missed'];

/**
 * A value as a take, or null when it is not one. Takes come from files on disk and a fixture written by a script: what
 * is read is checked before anything is judged against it.
 */
export function workoutTakeRecordOf(value: unknown): WorkoutTake | null {
  if (typeof value !== 'object' || value === null) return null;
  const take = value as Partial<WorkoutTake>;
  const marks = (list: unknown, length: number): boolean =>
    Array.isArray(list) && list.length === length && list.every(mark => MARKS.includes(mark as string));
  const fine =
    take.format === TAKE_FORMAT &&
    take.version === TAKE_VERSION &&
    typeof take.savedAt === 'string' &&
    typeof take.run === 'object' &&
    take.run !== null &&
    typeof take.run.inputs?.modeId === 'string' &&
    typeof take.sampleRate === 'number' &&
    Array.isArray(take.bars) &&
    take.bars.every(
      bar =>
        typeof bar === 'object' &&
        bar !== null &&
        Array.isArray(bar.expected) &&
        Array.isArray(bar.detected) &&
        bar.detected.every(note => Array.isArray(note) && note.length === 4 && note.every(part => typeof part === 'number')) &&
        typeof bar.leadSec === 'number' &&
        marks(bar.heard, bar.expected.length) &&
        marks(bar.truth, bar.expected.length)
    );
  return fine ? (take as WorkoutTake) : null;
}

function roundTo(value: number, places: number): number {
  const scale = 10 ** places;
  return Math.round(value * scale) / scale;
}
