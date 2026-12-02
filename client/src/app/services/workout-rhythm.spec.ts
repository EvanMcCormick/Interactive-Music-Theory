import { RhythmLevel } from '../models/mode-workout.model';
import { EXERCISE_RHYTHMS, barRhythmOf, barValuesOf } from './workout-rhythm';

describe('workout-rhythm', () => {
  const levels: readonly RhythmLevel[] = ['quarter', 'eighth', 'triplet', 'sixteenth', 'sextuplet'];

  for (const level of levels) {
    it(`fills one bar of 4/4 exactly with ${level}s`, () => {
      const { notesPerBar, duration, tuplet } = barRhythmOf(level);
      const each = (1 / duration) * (tuplet ? tuplet.denominator / tuplet.numerator : 1);
      expect(notesPerBar * each).toBeCloseTo(1, 10);
    });
  }

  it('spells a level out note by note, each note with its own tuplet', () => {
    const values = barValuesOf('triplet');
    expect(values.length).toBe(12);
    expect(values.every(value => value.duration === 8 && value.tuplet?.numerator === 3 && value.tuplet.denominator === 2)).toBeTrue();
    expect(values[0].tuplet).not.toBe(values[1].tuplet);
    expect(barValuesOf('quarter')).toEqual([1, 2, 3, 4].map(() => ({ duration: 4, tuplet: null })));
  });

  it('gets busier through the ten exercises and ends on sextuplets', () => {
    expect(EXERCISE_RHYTHMS.length).toBe(10);
    const counts = EXERCISE_RHYTHMS.map(level => barRhythmOf(level).notesPerBar);
    counts.slice(1).forEach((count, index) => expect(count).toBeGreaterThanOrEqual(counts[index]));
    expect(EXERCISE_RHYTHMS[0]).toBe('quarter');
    expect(EXERCISE_RHYTHMS[9]).toBe('sextuplet');
  });
});
