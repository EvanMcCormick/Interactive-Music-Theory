import { MusicTheoryService } from './music-theory.service';
import { ProgressionKeyContext } from './progression-key-context';
import { workoutScalesOf } from './workout-scales';

describe('workoutScalesOf', () => {
  const keys = new ProgressionKeyContext(new MusicTheoryService());

  it('resolves a mode and its comparison from the scale list, spelt for the key', () => {
    expect(workoutScalesOf(keys, 'lydian', 9)).toEqual({
      modeName: 'Lydian',
      mode: [0, 2, 4, 6, 7, 9, 11],
      compareWith: [0, 2, 4, 5, 7, 9, 11],
      compareWithName: 'Ionian (Major)',
      preferSharps: true
    });
    expect(workoutScalesOf(keys, 'lydian', 1)?.preferSharps).toBeFalse();
  });

  it('is null for a mode with no workout', () => {
    expect(workoutScalesOf(keys, 'majorPentatonic', 0)).toBeNull();
    expect(workoutScalesOf(keys, 'nope', 0)).toBeNull();
  });
});
