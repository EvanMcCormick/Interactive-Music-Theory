/**
 * The capture worklet (W4): the smallest `AudioWorkletProcessor` that will do - it copies the mic's first channel into
 * blocks of 1024 samples and posts each, with the context time of its first sample, down a port to the listening
 * worker. Everything else happens there.
 *
 * **Why it is a string.** The design put YIN in the worklet. Angular's browser builder bundles `new Worker(new
 * URL(...))` into a chunk of its own but has no such rule for `audioWorklet.addModule`, so a worklet written in
 * TypeScript would never reach the build. A worklet that only copies needs nothing imported, so it is written as
 * JavaScript here and loaded from a Blob URL - and YIN runs in a Web Worker, which the builder does bundle. That is the
 * design's correction.
 */
export const CAPTURE_PROCESSOR = 'workout-capture';

const BLOCK = 1024;

const SOURCE = `
class CaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.out = null;
    this.block = new Float32Array(${BLOCK});
    this.filled = 0;
    this.startFrame = 0;
    this.port.onmessage = event => { this.out = event.data.port; };
  }
  process(inputs) {
    const channel = inputs[0] && inputs[0][0];
    if (!channel || !this.out) return true;
    if (this.filled === 0) this.startFrame = currentFrame;
    this.block.set(channel, this.filled);
    this.filled += channel.length;
    if (this.filled >= this.block.length) {
      this.out.postMessage({ samples: this.block, timeSec: this.startFrame / sampleRate }, [this.block.buffer]);
      this.block = new Float32Array(${BLOCK});
      this.filled = 0;
    }
    return true;
  }
}
registerProcessor('${CAPTURE_PROCESSOR}', CaptureProcessor);
`;

/** A URL `audioWorklet.addModule` can load the capture processor from. The caller revokes it once loaded. */
export function captureWorkletUrlOf(): string {
  return URL.createObjectURL(new Blob([SOURCE], { type: 'text/javascript' }));
}
