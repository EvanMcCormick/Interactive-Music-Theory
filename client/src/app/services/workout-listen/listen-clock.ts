import { PlaybackClock } from '../workout-stage';

/**
 * Song time to microphone time (W4). alphaTab plays in its own audio context and reports where it is in song time; the
 * microphone is recorded in another, in that context's time. Both are tied to `performance.now()`: the player's
 * reports are stamped with it, and the mic context pairs its time with it. So each report while playing gives the
 * offset between the two clocks, and the median of the recent ones - reports arrive with tens of milliseconds of
 * jitter - is the offset used. Pure, but for the history it keeps.
 *
 * The calibrated latency is added on top: the offset says when alphaTab played a note, the latency how much later the
 * player is heard playing back along with it.
 */

/** A context's time paired with `performance.now()` at the same instant: `AudioContext.getOutputTimestamp()`. */
export interface ClockPair {
  /** Seconds. */
  contextTime: number;
  /** Milliseconds. */
  performanceTime: number;
}

/** The context's time at `performanceMs`. */
export function contextTimeAt(performanceMs: number, pair: ClockPair): number {
  return pair.contextTime + (performanceMs - pair.performanceTime) / 1000;
}

/** Reports kept: about two seconds of alphaTab's. */
const KEPT = 40;

export class SongClock {
  private offsets: number[] = [];

  /** Takes a player report, with the mic context's clock read now. Reports while stopped say nothing and are skipped. */
  note(clock: PlaybackClock, pair: ClockPair): void {
    if (!clock.playing) return;
    this.offsets.push(contextTimeAt(clock.stampMs, pair) - clock.timeMs / 1000);
    if (this.offsets.length > KEPT) this.offsets.shift();
  }

  /** Forgets the history: playback restarted, or the player seeked. */
  reset(): void {
    this.offsets = [];
  }

  /** Mic context time minus song time; null before any report. */
  get offsetSec(): number | null {
    return this.offsets.length ? medianOf(this.offsets) : null;
  }

  /** Where song time `songSec` falls in the mic context, or null before any report. */
  contextTimeOf(songSec: number): number | null {
    const offset = this.offsetSec;
    return offset === null ? null : songSec + offset;
  }
}

export function medianOf(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}
