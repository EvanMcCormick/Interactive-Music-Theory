import { WorkoutFamily } from '../models/mode-workout.model';
import { MODE_WORKOUTS } from './mode-workout.data';
import { intervalsOf } from './mode-workout.spec-helper';
import {
  FamilyContext,
  barStepsOf,
  familyCellOf,
  pentatonicPlusDegreesOf,
  stepIntervalOf,
  substitutePentatonicOf
} from './workout-families';

describe('workout-families', () => {
  const lydian = intervalsOf('lydian');

  /** Lydian, characteristic ♯4 at step 3, over a chord with these pitch classes on this degree. */
  const lydianOver = (chordDegree: number, chordPitchClasses: number[]): FamilyContext => ({
    mode: lydian,
    characteristic: 6,
    characteristicStep: 3,
    chordDegree,
    chordPitchClasses
  });
  const overI = lydianOver(0, [0, 4, 7]);
  const overII = lydianOver(1, [2, 6, 9]);

  describe('stepIntervalOf', () => {
    it('climbs the mode through every octave', () => {
      expect(stepIntervalOf(lydian, 3)).toBe(6);
      expect(stepIntervalOf(lydian, 7)).toBe(12);
      expect(stepIntervalOf(lydian, 10)).toBe(18);
      expect(stepIntervalOf(lydian, -1)).toBe(-1);
      expect(stepIntervalOf(lydian, -7)).toBe(-12);
    });
  });

  describe('barStepsOf', () => {
    it('repeats the cell and lands the last note on the goal', () => {
      expect(barStepsOf({ cell: [1, 2, 3], goal: 9 }, 4)).toEqual([1, 2, 3, 9]);
      expect(barStepsOf({ cell: [1, 2, 3], goal: 9 }, 8)).toEqual([1, 2, 3, 1, 2, 3, 1, 9]);
    });
  });

  describe('familyCellOf, in Lydian with the ♯4 at step 3', () => {
    const cases: readonly (readonly [WorkoutFamily, FamilyContext, number[], number])[] = [
      ['resolve', overI, [3, 2, 3, 4], 4],
      ['resolve', overII, [3, 2, 3, 5], 5],
      ['descend', overI, [5, 4, 3, 2], 0],
      ['holdingTriad', overI, [1, 3, 5, 3], 3],
      ['triadPairs', overI, [1, 3, 5, 2, 4, 6], 3],
      ['arpeggioOnTop', overI, [-5, -3, 0, 3, 0, -3], -3],
      ['seventhArpeggios', overII, [1, 3, 5, 7, 5, 3], 1],
      ['pentatonicPlus', overI, [0, 1, 2, 3, 2, 1], 3],
      ['substitutePentatonic', overI, [-1, 1, 2, 3, 2, 1], 3],
      ['enclosure', overI, [5, 4, 1, 2, 3, 4], 4]
    ];

    for (const [family, context, cell, goal] of cases) {
      it(`builds ${family} over the chord on degree ${context.chordDegree}`, () => {
        expect(familyCellOf(family, context)).toEqual({ cell, goal });
      });
    }

    it('keeps a third between the arpeggio\'s top chord tone and the characteristic note', () => {
      const built = familyCellOf('arpeggioOnTop', overI);
      if (typeof built === 'string') return fail(built);
      expect(built.cell[3] - built.cell[2]).toBeGreaterThanOrEqual(2);
    });
  });

  describe('pentatonicPlusDegreesOf', () => {
    it('adds the characteristic note to the pentatonic the mode\'s third chooses', () => {
      // A Lydian's major pentatonic, A B C♯ E F♯, plus D♯.
      expect(pentatonicPlusDegreesOf(lydian, 6)).toEqual([0, 1, 2, 3, 4, 5]);
    });

    it('has no form where fewer than four notes remain', () => {
      expect(pentatonicPlusDegreesOf(intervalsOf('phrygianDominantMode'), 4)).toBeNull();
      expect(pentatonicPlusDegreesOf(intervalsOf('ultraLocrian'), 9)).toBeNull();
    });
  });

  describe('substitutePentatonicOf', () => {
    it('finds Lydian\'s major pentatonic a whole step up', () => {
      // In A Lydian: B major pentatonic, B C♯ D♯ F♯ G♯.
      expect(substitutePentatonicOf(lydian, 6)).toEqual({ degree: 1, kind: 'major', degrees: [1, 2, 3, 5, 6] });
    });

    it('looks beyond major and minor in the melodic minor modes', () => {
      expect(substitutePentatonicOf(intervalsOf('melodicMinorMode1'), 11)?.kind).toBe('minor 6');
      expect(substitutePentatonicOf(intervalsOf('lydianDominant'), 6)?.kind).toBe('dominant');
    });

    it('finds none in any harmonic minor mode, and one in every other', () => {
      const harmonic = new Set([
        'harmonicMinorMode1',
        'locrianNat6',
        'ionianAugmented',
        'dorianSharp4',
        'phrygianDominantMode',
        'lydianSharp2',
        'ultraLocrian'
      ]);
      for (const entry of MODE_WORKOUTS) {
        const mode = intervalsOf(entry.modeId);
        const characteristic = mode.find(interval => !intervalsOf(entry.compareWith).includes(interval)) ?? -1;
        const found = substitutePentatonicOf(mode, characteristic);
        expect(found === null).withContext(entry.modeId).toBe(harmonic.has(entry.modeId));
      }
    });
  });

  it('says why a family has no form, rather than building one', () => {
    const harmonicMinor: FamilyContext = {
      mode: intervalsOf('harmonicMinorMode1'),
      characteristic: 11,
      characteristicStep: 6,
      chordDegree: 0,
      chordPitchClasses: [0, 3, 7]
    };
    expect(familyCellOf('substitutePentatonic', harmonicMinor)).toEqual(jasmine.any(String));
  });
});
