import { karplusStrong, midiToHz } from '../harmonic-eval/karplus-strong';
import { PitchTracker, TrackedNote } from './pitch-tracker';

describe('PitchTracker', () => {
  const RATE = 22050;

  /** Plucks `midis` one after another, `gapSec` apart, each ringing on under the next as a string would. */
  function phraseOf(midis: readonly number[], gapSec: number, leadSec = 0.3): Float32Array {
    const total = Math.round((leadSec + gapSec * midis.length + 0.5) * RATE);
    const out = new Float32Array(total);
    midis.forEach((midi, index) => {
      const pluck = karplusStrong(midiToHz(midi), gapSec + 0.5, RATE, 1.5, index + 1, 0.6);
      const start = Math.round((leadSec + index * gapSec) * RATE);
      // Each new pick damps the note before it on the same string: the phrase plays one string's worth at a time.
      for (let sample = start; sample < total; sample++) out[sample] *= 0.15;
      out.set(pluck.subarray(0, total - start), start);
    });
    return out;
  }

  function trackedOf(samples: Float32Array, chunk = 128, startSec = 0): TrackedNote[] {
    const tracker = new PitchTracker(RATE, startSec);
    const notes: TrackedNote[] = [];
    for (let at = 0; at < samples.length; at += chunk) notes.push(...tracker.push(samples.subarray(at, at + chunk)).notes);
    return notes;
  }

  it('reports each picked note once, at its pitch, near when it was picked', () => {
    // A Lydian's ♯4 call: D♯ E F♯ G♯ on the guitar's top strings.
    const midis = [63, 64, 66, 68];
    const notes = trackedOf(phraseOf(midis, 0.4));
    expect(notes.map(note => note.midi)).toEqual(midis);
    // Within four hops (46 ms): a pluck's level can take a few hops to clear the onset rise. The live marks need no
    // better - the verdict's timing is Basic Pitch's.
    notes.forEach((note, index) => expect(Math.abs(note.timeSec - (0.3 + index * 0.4))).toBeLessThan(0.046));
  });

  it('hears the same note picked again', () => {
    const notes = trackedOf(phraseOf([57, 57, 57], 0.35));
    expect(notes.map(note => note.midi)).toEqual([57, 57, 57]);
  });

  it('follows a bass line down to low E', () => {
    const midis = [33, 31, 28];
    const notes = trackedOf(phraseOf(midis, 0.5));
    expect(notes.map(note => note.midi)).toEqual(midis);
  });

  it('keeps up with sixteenths at 100 BPM', () => {
    const midis = [64, 66, 68, 69, 71, 69, 68, 66];
    expect(trackedOf(phraseOf(midis, 0.15)).map(note => note.midi)).toEqual(midis);
  });

  it('stamps notes in stream time', () => {
    const notes = trackedOf(phraseOf([64], 0.4), 128, 12.5);
    expect(notes[0].timeSec).toBeCloseTo(12.8, 1);
  });

  it('reports nothing in silence', () => {
    expect(trackedOf(new Float32Array(RATE))).toEqual([]);
  });
});
