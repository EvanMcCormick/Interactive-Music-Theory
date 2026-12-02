import { RhythmLevel } from '../models/mode-workout.model';
import { EXERCISE_RHYTHMS, barRhythmOf } from './workout-rhythm';

describe('workout-rhythm', () => {
  const levels: readonly RhythmLevel[] = ['quarter', 'eighth', 'triplet', 'sixteenth', 'sextuplet'];

  for (const level of levels) {
    it(`fills one bar of 4/4 exactly with ${level}s`, () => {
      const { notesPerBar, duration, tuplet } = barRhythmOf(level);
      const each = (1 / duration) * (tuplet ? tuplet.denominator / tuplet.numerator : 1);
      expect(notesPerBar * each).toBeCloseTo(1, 10);
    });
  }

  it('gets busier through the ten exercises and ends on sextuplets', () => {
    expect(EXERCISE_RHYTHMS.length).toBe(10);
    const counts = EXERCISE_RHYTHMS.map(level => barRhythmOf(level).notesPerBar);
    counts.slice(1).forEach((count, index) => expect(count).toBeGreaterThanOrEqual(counts[index]));
    expect(EXERCISE_RHYTHMS[0]).toBe('quarter');
    expect(EXERCISE_RHYTHMS[9]).toBe('sextuplet');
  });
});
