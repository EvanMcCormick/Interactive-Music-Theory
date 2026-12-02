/// <reference lib="webworker" />

import { DETECTION_SAMPLE_RATE } from '../services/note-detector';
import { CapturedBlock, GAP_SEC, KEPT_SECONDS, ListenReply, ListenRequest } from '../services/workout-listen/listen-protocol';
import { PitchTracker } from '../services/workout-listen/pitch-tracker';
import { StreamResampler } from '../services/workout-listen/resample';
import { SampleRing } from '../services/workout-listen/sample-ring';

/**
 * The listener's worker (W4): takes the mic from the capture worklet, brings it to 22050 Hz, tracks its notes live,
 * and keeps the last `KEPT_SECONDS` for the per-bar verdict to slice. Off the main thread because YIN at 86 hops a
 * second is tens of millions of multiplies a second, and the stage animates there.
 *
 * Time is the mic context's: stream sample `n` sounded at `streamStartSec + n / 22050`. A gap in the blocks restarts
 * the stream, so that stays true.
 */

let tracker: PitchTracker | null = null;
let resampler: StreamResampler | null = null;
const ring = new SampleRing(KEPT_SECONDS * DETECTION_SAMPLE_RATE);
let micRate = 0;
let floorDb = -55;
/** The context time of stream sample 0, and of ring sample `ringBase`. */
let streamStartSec = 0;
let ringBase = 0;
/** When the next block should start, to spot a gap. */
let expectedSec: number | null = null;

function post(reply: ListenReply, transfer: Transferable[] = []): void {
  postMessage(reply, transfer);
}

function restart(atSec: number): void {
  resampler = new StreamResampler(micRate, DETECTION_SAMPLE_RATE);
  tracker = new PitchTracker(DETECTION_SAMPLE_RATE, atSec, { floorDb });
  streamStartSec = atSec;
  ringBase = ring.length;
}

function onBlock(block: CapturedBlock): void {
  if (expectedSec === null || Math.abs(block.timeSec - expectedSec) > GAP_SEC) restart(block.timeSec);
  expectedSec = block.timeSec + block.samples.length / micRate;
  const samples = resampler?.push(block.samples) ?? new Float32Array(0);
  ring.write(samples);
  const heard = tracker?.push(samples) ?? { notes: [], hops: [] };
  post({ type: 'heard', notes: heard.notes, hops: heard.hops });
}

/** The ring's sample number for a context time. */
function sampleAt(timeSec: number): number {
  return ringBase + Math.round((timeSec - streamStartSec) * DETECTION_SAMPLE_RATE);
}

addEventListener('message', ({ data }: MessageEvent<ListenRequest>) => {
  switch (data.type) {
    case 'start':
      micRate = data.sampleRate;
      floorDb = data.floorDb;
      expectedSec = null;
      data.port.onmessage = (event: MessageEvent<CapturedBlock>) => onBlock(event.data);
      break;
    case 'floor':
      floorDb = data.floorDb;
      if (tracker) tracker.floorDb = data.floorDb;
      break;
    case 'slice': {
      const audio = ring.slice(sampleAt(data.fromSec), sampleAt(data.toSec));
      post({ type: 'slice', id: data.id, audio }, [audio.buffer]);
      break;
    }
  }
});
