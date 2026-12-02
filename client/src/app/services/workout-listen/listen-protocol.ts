import { TrackedHop, TrackedNote } from './pitch-tracker';

/**
 * The listening worker's messages (W4). The capture worklet posts the mic to the worker directly, over a
 * `MessagePort` handed to both, so the samples never cross the main thread; the main thread only starts it, moves the
 * floor, and asks for slices.
 */

/** From the capture worklet: a block of the mic at the context's rate, and the context time of its first sample. */
export interface CapturedBlock {
  samples: Float32Array;
  timeSec: number;
}

export type ListenRequest =
  | { type: 'start'; port: MessagePort; sampleRate: number; floorDb: number }
  | { type: 'floor'; floorDb: number }
  /** The mic between two context times, at `DETECTION_SAMPLE_RATE`: a YOUR TURN bar, for its verdict. */
  | { type: 'slice'; id: number; fromSec: number; toSec: number };

export type ListenReply =
  /** What the tracker heard in the last block, in context seconds. */
  | { type: 'heard'; notes: TrackedNote[]; hops: TrackedHop[] }
  | { type: 'slice'; id: number; audio: Float32Array };

/** Seconds of the mic kept for slicing: a bar at the slowest tempo, twice over, and the verdict queue's slack. */
export const KEPT_SECONDS = 40;

/** A gap in the blocks longer than this restarts the stream: the context was suspended, or blocks were dropped. */
export const GAP_SEC = 0.05;
