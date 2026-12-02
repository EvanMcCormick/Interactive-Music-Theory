import { karplusStrong, midiToHz } from '../harmonic-eval/karplus-strong';
import { midiOf, yinPitchOf } from './yin';

describe('yinPitchOf', () => {
  const RATE = 22050;
  const FRAME = 2048;

  function sineOf(frequency: number, length = FRAME): Float32Array {
    return Float32Array.from({ length }, (_, index) => 0.5 * Math.sin((2 * Math.PI * frequency * index) / RATE));
  }

  /** A frame from 120 ms into a plucked string: past the pick's noise, as the tracker would hear it settled. */
  function pluckOf(midi: number, seed: number): Float32Array {
    const start = Math.round(0.12 * RATE);
    return karplusStrong(midiToHz(midi), 0.5, RATE, 2, seed).slice(start, start + FRAME);
  }

  // Bass low E (28) and A (33), guitar low E (40), open G (55), high E (64), and up the neck to the 17th fret (81).
  for (const midi of [28, 33, 40, 45, 55, 64, 76, 81]) {
    it(`names MIDI ${midi} (${midiToHz(midi).toFixed(1)} Hz) as a sine`, () => {
      const pitch = yinPitchOf(sineOf(midiToHz(midi)), RATE);
      expect(pitch).not.toBeNull();
      expect(Math.abs(1200 * Math.log2((pitch?.frequency ?? 1) / midiToHz(midi)))).toBeLessThan(5);
      expect(midiOf(pitch?.frequency ?? 0)).toBe(midi);
    });

    it(`names MIDI ${midi} plucked`, () => {
      const pitch = yinPitchOf(pluckOf(midi, midi), RATE);
      expect(pitch).not.toBeNull();
      expect(midiOf(pitch?.frequency ?? 0)).toBe(midi);
    });
  }

  it('hears nothing in silence or noise', () => {
    expect(yinPitchOf(new Float32Array(FRAME), RATE)).toBeNull();
    let seed = 7;
    const noise = Float32Array.from({ length: FRAME }, () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648 - 0.5;
    });
    expect(yinPitchOf(noise, RATE)).toBeNull();
  });

  it('needs a frame of two periods of the lowest note', () => {
    expect(yinPitchOf(sineOf(110, 1000), RATE)).toBeNull();
  });
});
