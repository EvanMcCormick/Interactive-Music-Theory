import { StreamResampler, resampledOf } from './resample';

describe('resample', () => {
  function sineOf(frequency: number, rate: number, seconds: number): Float32Array {
    return Float32Array.from({ length: Math.round(rate * seconds) }, (_, index) => Math.sin((2 * Math.PI * frequency * index) / rate));
  }

  /** RMS over the middle half, clear of the edges. */
  function middleRmsOf(samples: Float32Array): number {
    const middle = samples.subarray(samples.length / 4, (samples.length * 3) / 4);
    return Math.sqrt(middle.reduce((sum, sample) => sum + sample * sample, 0) / middle.length);
  }

  /** The sine of `frequency` that fits `samples` best, as an amplitude: a one-bin DFT. */
  function amplitudeAt(samples: Float32Array, frequency: number, rate: number): number {
    let re = 0;
    let im = 0;
    samples.forEach((sample, index) => {
      re += sample * Math.cos((2 * Math.PI * frequency * index) / rate);
      im += sample * Math.sin((2 * Math.PI * frequency * index) / rate);
    });
    return (2 * Math.hypot(re, im)) / samples.length;
  }

  for (const from of [44_100, 48_000]) {
    it(`keeps a 440 Hz tone at full strength from ${from} Hz`, () => {
      const out = resampledOf(sineOf(440, from, 1), from, 22_050);
      expect(out.length).toBe(22_050);
      expect(amplitudeAt(out.subarray(2000, 20_000), 440, 22_050)).toBeCloseTo(1, 2);
    });

    it(`stops a 15 kHz tone from ${from} Hz folding back into the band`, () => {
      const out = resampledOf(sineOf(15_000, from, 0.5), from, 22_050);
      // A plain interpolator leaves 0.4 RMS of it, mirrored to 7 kHz.
      expect(middleRmsOf(out)).toBeLessThan(0.01);
    });
  }

  it('gives the same stream in chunks as in one piece', () => {
    const input = sineOf(220, 48_000, 0.3);
    const whole = new StreamResampler(48_000, 22_050).push(input);
    const streamed = new StreamResampler(48_000, 22_050);
    const parts: number[] = [];
    for (let at = 0; at < input.length; at += 128) parts.push(...streamed.push(input.subarray(at, at + 128)));
    expect(parts.length).toBe(whole.length);
    parts.forEach((value, index) => expect(value).toBeCloseTo(whole[index], 6));
  });

  it('copies when the rates are the same', () => {
    const input = Float32Array.from([0.1, 0.2, 0.3]);
    expect(Array.from(resampledOf(input, 22_050, 22_050))).toEqual(Array.from(input));
  });
});
