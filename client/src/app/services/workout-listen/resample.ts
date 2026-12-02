/**
 * Band-limited resampling of a live stream, for the listener (W4): the microphone runs at whatever rate the device
 * gives - 44.1 or 48 kHz - and both the pitch tracker and Basic Pitch want `DETECTION_SAMPLE_RATE`, 22050 Hz.
 *
 * Not an `OfflineAudioContext`: `audio-decode.ts` records why - its source node interpolates without a low-pass, so
 * everything above the new Nyquist folds back into the band, and a pitch detector hears notes that were never played.
 * Nor an `AudioContext` opened at 22050 Hz, which Chrome resamples the mic into properly but Firefox has refused to
 * connect a mic to. A windowed sinc, here, works the same everywhere and can be tested.
 *
 * Each output sample is a Blackman-windowed sinc over `2 * halfTaps` input samples, the sinc's cutoff just under the
 * lower of the two Nyquists. The stream keeps the input it still needs between chunks, so chunks of any size give the
 * same output as one long buffer.
 */

/** Taps either side of each output sample: 16 gives a stopband better than 60 dB, at 32 multiplies a sample. */
const DEFAULT_HALF_TAPS = 16;

/** The cutoff as a share of the lower Nyquist: room for the window's transition band. */
const CUTOFF_SHARE = 0.9;

export class StreamResampler {
  /** Input samples per output sample. */
  private readonly step: number;
  private readonly cutoff: number;
  /** Input not yet used up: `history[0]` is input sample `historyStart`. */
  private history = new Float32Array(0);
  private historyStart = 0;
  /** The next output sample's position, in input samples from the start of the stream. */
  private position = 0;

  constructor(
    readonly fromRate: number,
    readonly toRate: number,
    private readonly halfTaps = DEFAULT_HALF_TAPS
  ) {
    this.step = fromRate / toRate;
    this.cutoff = Math.min(1, toRate / fromRate) * CUTOFF_SHARE;
  }

  /** The output this chunk completes. An output sample waits for `halfTaps` input samples after it. */
  push(chunk: Float32Array): Float32Array {
    const joined = new Float32Array(this.history.length + chunk.length);
    joined.set(this.history);
    joined.set(chunk, this.history.length);
    const end = this.historyStart + joined.length;

    const out: number[] = [];
    while (Math.floor(this.position) + this.halfTaps < end) {
      out.push(this.sampleAt(joined, this.position));
      this.position += this.step;
    }

    // Keep what the next output sample's taps still reach back to.
    const keepFrom = Math.max(this.historyStart, Math.floor(this.position) - this.halfTaps + 1);
    this.history = joined.slice(keepFrom - this.historyStart);
    this.historyStart = keepFrom;
    return Float32Array.from(out);
  }

  private sampleAt(input: Float32Array, at: number): number {
    const centre = Math.floor(at);
    const fraction = at - centre;
    let sum = 0;
    for (let tap = -this.halfTaps + 1; tap <= this.halfTaps; tap++) {
      const index = centre + tap - this.historyStart;
      // Before the stream started: silence.
      if (index < 0 || index >= input.length) continue;
      const distance = tap - fraction;
      sum += input[index] * this.cutoff * sincOf(this.cutoff * distance) * blackmanOf(distance / this.halfTaps);
    }
    return sum;
  }
}

/** The whole of `samples` resampled at once: what a test, or a one-off clip, wants. */
export function resampledOf(samples: Float32Array, fromRate: number, toRate: number): Float32Array {
  if (fromRate === toRate) return samples.slice();
  const resampler = new StreamResampler(fromRate, toRate);
  const head = resampler.push(samples);
  // Flush: the last outputs wait on taps past the end, which are silence.
  const tail = resampler.push(new Float32Array(Math.ceil(DEFAULT_HALF_TAPS + fromRate / toRate) + 1));
  const length = Math.round((samples.length * toRate) / fromRate);
  const out = new Float32Array(length);
  out.set(head.subarray(0, length));
  if (head.length < length) out.set(tail.subarray(0, length - head.length), head.length);
  return out;
}

function sincOf(x: number): number {
  if (x === 0) return 1;
  const angle = Math.PI * x;
  return Math.sin(angle) / angle;
}

/** A Blackman window over -1..1, zero outside. */
function blackmanOf(x: number): number {
  if (x <= -1 || x >= 1) return 0;
  const phase = Math.PI * (x + 1);
  return 0.42 - 0.5 * Math.cos(phase) + 0.08 * Math.cos(2 * phase);
}
