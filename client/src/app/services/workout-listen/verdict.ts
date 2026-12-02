import { DetectedNote } from '../../models/transcription.model';
import { ExpectedNote, ListenBar } from './listen-bars';

/**
 * The per-bar verdict (W4, design Part 3): what Basic Pitch heard in a YOUR TURN bar, lined up against the call. Pure.
 *
 * A sequence alignment - the notes stay in order - that matches pitch and costs timing. Each expected note is matched
 * to one played note or missed; each played note left over is an extra, counted apart. The cheapest alignment wins:
 * - a right pitch costs its timing, 0 on the beat up to 1 at `reach`;
 * - a wrong pitch costs more than a miss, so it is only called where a played note sits where the expected one
 *   should, and a stray far off is a miss and an extra instead;
 * - nothing matches across more than `reach`, a beat.
 *
 * **Pitch is compared by pitch class.** Basic Pitch's octave errors on low strings are far commoner than a player
 * landing the right note an octave out inside a five-fret window, and calling them wrong would punish the detector's
 * mistakes. It also means a bass's low notes heard an octave up still count.
 */

export type NoteMark = 'right' | 'early' | 'late' | 'wrong' | 'missed';

export interface NoteVerdict {
  mark: NoteMark;
  /** How far the matched note landed from where it should, + late; null when missed. */
  offsetMs: number | null;
  /** What was played in its place; null when missed. */
  playedMidi: number | null;
}

export interface BarVerdict {
  notes: NoteVerdict[];
  /** Played notes matched to nothing. */
  extras: number;
  /** The share of expected notes right. */
  accuracy: number;
  /** The mean offset of the notes played at the right pitch, + late; null when there were none. Reported apart. */
  meanOffsetMs: number | null;
}

/** A note Basic Pitch heard, its onset from the bar's start, the calibrated latency taken off. */
export interface PlayedNote {
  midi: number;
  onsetSec: number;
}

/**
 * What Basic Pitch reported for a bar's slice, as the notes its verdict lines up: onsets from the bar's start. The slice
 * begins `leadSec` - a beat - before the bar, and the calibrated latency was taken off as it was cut. The listener and
 * the real-take specs (W6) both go through here, so a take is judged exactly as it was on the page.
 */
export function playedNotesOf(detected: readonly Pick<DetectedNote, 'pitch' | 'onsetSec'>[], leadSec: number): PlayedNote[] {
  return detected.map(note => ({ midi: note.pitch, onsetSec: note.onsetSec - leadSec }));
}

const COST = { missed: 1, extra: 0.4, wrongBase: 1.2, wrongTiming: 0.3 } as const;

/** Lines `played` up against the bar's expected notes. Only what was played in the bar's own stretch of time counts. */
export function barVerdictOf(bar: Pick<ListenBar, 'expected' | 'barSec' | 'fromSec' | 'toSec'>, played: readonly PlayedNote[]): BarVerdict {
  const { expected, barSec, fromSec, toSec } = bar;
  const reach = barSec / 4;
  const heard = [...played].filter(note => note.onsetSec >= fromSec && note.onsetSec < toSec).sort((a, b) => a.onsetSec - b.onsetSec);

  const rows = expected.length + 1;
  const columns = heard.length + 1;
  // cost[i][j]: the cheapest alignment of the first i expected notes with the first j heard.
  const cost = Array.from({ length: rows }, () => new Float64Array(columns));
  const step = Array.from({ length: rows }, () => new Uint8Array(columns));
  const MATCH = 1;
  const MISS = 2;
  const EXTRA = 3;
  for (let i = 1; i < rows; i++) {
    cost[i][0] = i * COST.missed;
    step[i][0] = MISS;
  }
  for (let j = 1; j < columns; j++) {
    cost[0][j] = j * COST.extra;
    step[0][j] = EXTRA;
  }
  for (let i = 1; i < rows; i++) {
    for (let j = 1; j < columns; j++) {
      const pairing = pairingCostOf(expected[i - 1], heard[j - 1], reach);
      const options: [number, number][] = [
        [cost[i - 1][j - 1] + pairing, MATCH],
        [cost[i - 1][j] + COST.missed, MISS],
        [cost[i][j - 1] + COST.extra, EXTRA]
      ];
      const [best, move] = options.reduce((a, b) => (b[0] < a[0] ? b : a));
      cost[i][j] = best;
      step[i][j] = move;
    }
  }

  const notes: NoteVerdict[] = new Array(expected.length);
  let extras = 0;
  let i = expected.length;
  let j = heard.length;
  while (i > 0 || j > 0) {
    const move = step[i][j];
    if (move === MATCH) {
      notes[i - 1] = verdictOf(expected[i - 1], heard[j - 1]);
      i--;
      j--;
    } else if (move === MISS) {
      notes[i - 1] = { mark: 'missed', offsetMs: null, playedMidi: null };
      i--;
    } else {
      extras++;
      j--;
    }
  }

  const right = notes.filter(note => note.mark === 'right').length;
  const offsets = notes.filter(note => note.mark === 'right' || note.mark === 'early' || note.mark === 'late').map(note => note.offsetMs ?? 0);
  return {
    notes,
    extras,
    accuracy: expected.length ? right / expected.length : 0,
    meanOffsetMs: offsets.length ? offsets.reduce((sum, offset) => sum + offset, 0) / offsets.length : null
  };
}

function pairingCostOf(expected: ExpectedNote, played: PlayedNote, reach: number): number {
  const distance = Math.abs(played.onsetSec - expected.onsetSec);
  if (distance > reach) return Infinity;
  const timing = distance / reach;
  return samePitchClass(expected.midi, played.midi) ? timing : COST.wrongBase + COST.wrongTiming * timing;
}

function verdictOf(expected: ExpectedNote, played: PlayedNote): NoteVerdict {
  const offsetSec = played.onsetSec - expected.onsetSec;
  const offsetMs = Math.round(offsetSec * 1000);
  if (!samePitchClass(expected.midi, played.midi)) return { mark: 'wrong', offsetMs, playedMidi: played.midi };
  const mark: NoteMark = Math.abs(offsetSec) <= expected.windowSec ? 'right' : offsetSec < 0 ? 'early' : 'late';
  return { mark, offsetMs, playedMidi: played.midi };
}

export function samePitchClass(a: number, b: number): boolean {
  return (((a - b) % 12) + 12) % 12 === 0;
}
