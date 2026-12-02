/**
 * The last stretch of the microphone, kept for the per-bar verdict (W4): when a YOUR TURN bar ends, its audio - a beat
 * either side - is cut from here and sent to Basic Pitch. Samples are numbered from the start of the stream, so a
 * slice is asked for by number; what has already been overwritten, or not yet recorded, comes back as silence.
 */
export class SampleRing {
  private readonly buffer: Float32Array;
  /** Samples written in all: the next one written is numbered this. */
  private written = 0;

  constructor(readonly capacity: number) {
    this.buffer = new Float32Array(capacity);
  }

  get length(): number {
    return this.written;
  }

  write(samples: Float32Array): void {
    // Only the newest `capacity` can be kept.
    const from = Math.max(0, samples.length - this.capacity);
    for (let index = from; index < samples.length; index++) {
      this.buffer[(this.written + index) % this.capacity] = samples[index];
    }
    this.written += samples.length;
  }

  /** Samples numbered `start` up to (not including) `end`. */
  slice(start: number, end: number): Float32Array {
    const out = new Float32Array(Math.max(0, end - start));
    const oldest = this.written - Math.min(this.written, this.capacity);
    for (let number = Math.max(start, oldest); number < Math.min(end, this.written); number++) {
      out[number - start] = this.buffer[number % this.capacity];
    }
    return out;
  }
}
