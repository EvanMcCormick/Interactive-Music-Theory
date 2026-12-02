import { MODE_WORKOUTS, modeWorkoutDataOf } from './mode-workout.data';
import { characteristicIntervalsOf } from './mode-characteristic';
import { intervalsOf } from './mode-workout.spec-helper';
import { degreePitchClasses, isHeptatonic } from './progression-harmony';
import { FinaleBar, finaleBarOf } from './workout-finale';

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

      describe('its finale', () => {
        const barsOf = (): FinaleBar[] => entry.finale.bars.map(finaleBarOf);
        const degreeOf = (step: number): number => ((step % 7) + 7) % 7;
        const characteristicDegree = mode.indexOf(characteristics[0]);

        it('writes one bar of 4/4 per loop chord, each of 12 to 18 notes', () => {
          expect(entry.finale.title.length).toBeGreaterThan(0);
          expect(() => barsOf()).not.toThrow();
          const bars = barsOf();
          expect(bars.length).toBe(entry.loop.length);
          for (const bar of bars) {
            expect(bar.steps.length).toBeGreaterThanOrEqual(12);
            expect(bar.steps.length).toBeLessThanOrEqual(18);
          }
        });

        it('plays the characteristic note in every bar', () => {
          barsOf().forEach((bar, index) => {
            expect(bar.steps.some(step => degreeOf(step) === characteristicDegree)).withContext(`bar ${index + 1}`).toBeTrue();
          });
        });

        it('lands - holds a quarter or a half - only on a tone of the bar\'s chord or the characteristic note', () => {
          barsOf().forEach((bar, index) => {
            const chord = [0, 2, 4].map(third => (entry.loop[index].degree + third) % 7);
            bar.steps.forEach((step, at) => {
              if (bar.values[at].duration > 4) return;
              const degree = degreeOf(step);
              expect(chord.includes(degree) || degree === characteristicDegree)
                .withContext(`bar ${index + 1}, note ${at + 1}: degree ${step + 1}`)
                .toBeTrue();
            });
          });
        });

        it('keeps each bar within nine scale steps, which one bass position reaches', () => {
          barsOf().forEach((bar, index) => {
            expect(Math.max(...bar.steps) - Math.min(...bar.steps)).withContext(`bar ${index + 1}`).toBeLessThanOrEqual(9);
          });
        });
      });
    });
  }
});
