import { MODE_WORKOUTS, modeWorkoutDataOf } from './mode-workout.data';
import { characteristicIntervalsOf } from './mode-characteristic';
import { intervalsOf } from './mode-workout.spec-helper';
import { degreePitchClasses, isHeptatonic } from './progression-harmony';

describe('mode-workout.data', () => {
  it('ships the 21 modes of the three families, once each', () => {
    const ids = MODE_WORKOUTS.map(entry => entry.modeId);
    expect(ids.length).toBe(21);
    expect(new Set(ids).size).toBe(21);
  });

  it('finds an entry by mode id, and answers null for a mode it does not ship', () => {
    expect(modeWorkoutDataOf('lydian')?.compareWith).toBe('ionian');
    expect(modeWorkoutDataOf('majorPentatonic')).toBeNull();
  });

  for (const entry of MODE_WORKOUTS) {
    describe(entry.modeId, () => {
      const mode = intervalsOf(entry.modeId);
      const characteristics = characteristicIntervalsOf(mode, intervalsOf(entry.compareWith));
      const triadOf = (degree: number): number[] => degreePitchClasses(mode, degree, 3).map(pc => pc % 12);

      it('is a seven-note mode with exactly one note its comparison lacks', () => {
        expect(isHeptatonic(mode)).toBeTrue();
        expect(characteristics.length).toBe(1);
      });

      it('loops four plain triads, starting on the tonic', () => {
        expect(entry.loop.length).toBe(4);
        expect(entry.loop[0].degree).toBe(0);
        for (const chord of entry.loop) {
          expect(chord).toEqual({ degree: chord.degree, alter: 0, quality: null, extent: 3 });
        }
      });

      it('puts the characteristic note inside one chord and over another', () => {
        const holding = entry.loop.map(chord => triadOf(chord.degree).includes(characteristics[0]));
        expect(holding).toContain(true);
        expect(holding).toContain(false);
      });
    });
  }
});
