/**
 * YIN (de Cheveigné and Kawahara, 2002): a frame's fundamental, for the live tracker (W4). Pure.
 *
 * The difference function `d(τ)` measures how unlike the frame is to itself shifted by τ samples; dividing by its
 * running mean (the "cumulative mean normalised difference") leaves dips at the period and its multiples, and the
 * first dip under `threshold` is the period. Parabolic interpolation then places it between samples.
 *
 * **The frame has to hold two periods of the lowest note.** The design asked for 2048-sample windows "long enough for
 * a bass's low E" - at the mic's 48 kHz that is 43 ms, and two periods of 41.2 Hz take 49 ms, so it was not. The
 * tracker runs at 22050 Hz, where 2048 samples are 93 ms: lags up to 580 samples reach 38 Hz with 1468 samples left to
 * compare. That is W4's correction.
 */

export interface YinPitch {
  frequency: number;
  /** 1 minus the normalised difference at the period: near 1 for a clean tone, low for noise. */
  probability: number;
}

export interface YinOptions {
  /** The normalised difference a dip must fall under. 0.15 is the paper's. */
  threshold: number;
  minFrequency: number;
  maxFrequency: number;
}

/** Bass low B (30.9 Hz) is left out: the workout's bass is four strings down to E, 41.2 Hz. */
export const YIN_DEFAULTS: YinOptions = { threshold: 0.15, minFrequency: 38, maxFrequency: 1400 };

/** The fundamental of `frame` at `sampleRate`, or null when it has none - silence, noise, a frame too short. */
export function yinPitchOf(frame: Float32Array, sampleRate: number, options: YinOptions = YIN_DEFAULTS): YinPitch | null {
  const maxLag = Math.ceil(sampleRate / options.minFrequency);
  const minLag = Math.max(2, Math.floor(sampleRate / options.maxFrequency));
  const width = frame.length - maxLag;
  if (width < maxLag) return null;

  const normalised = new Float32Array(maxLag + 1);
  normalised[0] = 1;
  let running = 0;
  for (let lag = 1; lag <= maxLag; lag++) {
    let difference = 0;
    for (let index = 0; index < width; index++) {
      const delta = frame[index] - frame[index + lag];
      difference += delta * delta;
    }
    running += difference;
    normalised[lag] = running === 0 ? 1 : (difference * lag) / running;
  }

  let period = -1;
  for (let lag = minLag; lag <= maxLag; lag++) {
    if (normalised[lag] < options.threshold) {
      // Down to the bottom of this dip.
      while (lag + 1 <= maxLag && normalised[lag + 1] < normalised[lag]) lag++;
      period = lag;
      break;
    }
  }
  if (period < 0) return null;

  const refined = parabolicPeakOf(normalised, period);
  return { frequency: sampleRate / refined, probability: 1 - normalised[period] };
}

/** The frequency's nearest MIDI note. */
export function midiOf(frequency: number): number {
  return Math.round(69 + 12 * Math.log2(frequency / 440));
}

/** Where the dip at `index` bottoms out between samples. */
function parabolicPeakOf(values: Float32Array, index: number): number {
  if (index <= 0 || index >= values.length - 1) return index;
  const before = values[index - 1];
  const at = values[index];
  const after = values[index + 1];
  const curve = before - 2 * at + after;
  return curve === 0 ? index : index + (before - after) / (2 * curve);
}
