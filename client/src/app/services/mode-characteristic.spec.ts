import { characteristicIntervalsOf, degreeLabelOf, intervalLabelOf, noteLabelOf } from './mode-characteristic';
import { modeWorkoutDataOf } from './mode-workout.data';
import { intervalsOf } from './mode-workout.spec-helper';
import { SpelledNote } from './note-spelling';

/** Letters by index: C D E F G A B. */
const note = (letter: number, accidental = 0): SpelledNote => ({ letter, accidental });
const C = 0;
const D = 1;
const E = 2;
const F = 3;
const G = 4;
const A = 5;
const B = 6;

describe('mode-characteristic', () => {
  describe('the characteristic notes of the 21 modes (the design\'s table)', () => {
    const table: readonly (readonly [string, string])[] = [
      ['ionian', '♮4'],
      ['dorian', '♮6'],
      ['phrygian', '♭2'],
      ['lydian', '♯4'],
      ['mixolydian', '♭7'],
      ['aeolian', '♭6'],
      ['locrian', '♭5'],
      ['melodicMinorMode1', '♮7'],
      ['dorianB2', '♭2'],
      ['lydianAugmented', '♯5'],
      ['lydianDominant', '♯4'],
      ['mixolydianB6', '♭6'],
      ['locrianNat2', '♮2'],
      ['superLocrian', '♭4'],
      ['harmonicMinorMode1', '♮7'],
      ['locrianNat6', '♮6'],
      ['ionianAugmented', '♯5'],
      ['dorianSharp4', '♯4'],
      ['phrygianDominantMode', '♮3'],
      ['lydianSharp2', '♯2'],
      ['ultraLocrian', '𝄫7']
    ];

    for (const [modeId, label] of table) {
      it(`${modeId} differs from its comparison by one note, a ${label}`, () => {
        const data = modeWorkoutDataOf(modeId);
        expect(data).not.toBeNull();
        const mode = intervalsOf(modeId);
        const characteristics = characteristicIntervalsOf(mode, intervalsOf(data?.compareWith ?? ''));
        expect(characteristics.length).toBe(1);
        expect(degreeLabelOf(mode, characteristics[0])).toBe(label);
      });
    }
  });

  describe('degreeLabelOf', () => {
    it('refuses an interval the mode does not have', () => {
      expect(() => degreeLabelOf([0, 2, 4, 5, 7, 9, 11], 6)).toThrowError(/not in the mode/);
    });
  });

  describe('intervalLabelOf', () => {
    it('counts the letters for the number and the semitones for the sign', () => {
      expect(intervalLabelOf(note(A), note(D, 1))).toBe('♯4');
      expect(intervalLabelOf(note(B), note(D, 1))).toBe('3');
      expect(intervalLabelOf(note(G, 1), note(D, 1))).toBe('5');
      expect(intervalLabelOf(note(A), note(G))).toBe('♭7');
      expect(intervalLabelOf(note(C), note(G, -1))).toBe('♭5');
      expect(intervalLabelOf(note(C), note(F, 1))).toBe('♯4');
      expect(intervalLabelOf(note(C), note(E, -2))).toBe('𝄫3');
    });

    it('calls the root R', () => {
      expect(intervalLabelOf(note(A), note(A))).toBe('R');
      expect(intervalLabelOf(note(F, 1), note(F, 1))).toBe('R');
    });
  });

  describe('noteLabelOf', () => {
    it('writes accidentals as signs', () => {
      expect(noteLabelOf(note(D, 1))).toBe('D♯');
      expect(noteLabelOf(note(B, -1))).toBe('B♭');
      expect(noteLabelOf(note(G, -2))).toBe('G𝄫');
      expect(noteLabelOf(note(C))).toBe('C');
    });
  });
});
