import { MODE_WORKOUTS } from './mode-workout.data';
import { MusicTheoryService } from './music-theory.service';
import { ProgressionKeyContext } from './progression-key-context';
import {
  WORKOUT_TEMPO_RANGE,
  loopChipsOf,
  loopOptionsOf,
  sameLoopChord,
  tonicNamesOf,
  workoutModeOptionsOf,
  workoutTempoOf
} from './workout-page';

describe('workout page choices', () => {
  const keys = new ProgressionKeyContext(new MusicTheoryService());
  const A = 9;

  it('offers every mode with a workout, seven to a family', () => {
    const options = workoutModeOptionsOf(keys);
    expect(options.map(option => option.id)).toEqual(MODE_WORKOUTS.map(entry => entry.modeId));
    expect(options.find(option => option.id === 'lydian')).toEqual({ id: 'lydian', name: 'Lydian', group: 'Diatonic' });
    expect(options.filter(option => option.group === 'Melodic minor').map(option => option.id)).toContain('lydianDominant');
    expect(options.filter(option => option.group === 'Harmonic minor').map(option => option.id)).toContain('phrygianDominantMode');
    expect(options.every(option => option.name !== option.id)).toBeTrue();
  });

  it('names each key as the mode spells its tonic', () => {
    const names = tonicNamesOf(keys, 'lydian');
    expect(names.length).toBe(12);
    expect(names[A]).toBe('A');
    expect(names[5]).toBe('F');
  });

  it('offers the mode own triads, then its sevenths', () => {
    const options = loopOptionsOf(keys, 'lydian', A);
    expect(options.length).toBe(14);
    expect(options.slice(0, 7).every(option => option.chord.extent === 3)).toBeTrue();
    expect(options.slice(7).every(option => option.chord.extent === 7)).toBeTrue();
    expect(options.map(option => option.numeral)).toEqual(['I', 'II', 'iii', 'iv°', 'V', 'vi', 'vii', 'Imaj7', 'II7', 'iii7', 'ivø7', 'Vmaj7', 'vi7', 'vii7']);
    expect(options[1].name).toBe('B Maj');
  });

  it('shows the shipped loop as chips from those options', () => {
    const options = loopOptionsOf(keys, 'lydian', A);
    const chips = loopChipsOf(options, [{ degree: 0, alter: 0, quality: null, extent: 3 }, { degree: 1, alter: 0, quality: null, extent: 7 }]);
    expect(chips.map(chip => chip.numeral)).toEqual(['I', 'II7']);
    expect(sameLoopChord(chips[0].chord, { degree: 0, alter: 0, quality: null, extent: 3 })).toBeTrue();
    expect(sameLoopChord(chips[0].chord, chips[1].chord)).toBeFalse();
  });

  it('keeps a typed tempo whole and in range', () => {
    expect(workoutTempoOf(99.6)).toBe(100);
    expect(workoutTempoOf(1)).toBe(WORKOUT_TEMPO_RANGE.min);
    expect(workoutTempoOf(1000)).toBe(WORKOUT_TEMPO_RANGE.max);
    expect(workoutTempoOf(Number.NaN)).toBe(60);
  });
});
