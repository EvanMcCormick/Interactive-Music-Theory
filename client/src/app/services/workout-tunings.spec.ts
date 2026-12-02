import { STANDARD_BASS_TUNING, STANDARD_GUITAR_TUNING } from '../models/composer.model';
import { WorkoutInstrument } from '../models/mode-workout.model';
import { MusicTheoryService } from './music-theory.service';
import { WorkoutTuning, workoutTuningsOf } from './workout-tunings';

describe('workoutTuningsOf', () => {
  const music = new MusicTheoryService();
  const tuningsOf = (instrument: WorkoutInstrument): WorkoutTuning[] =>
    workoutTuningsOf(instrument, music.getInstrumentTunings(instrument === 'guitar' ? 'guitar' : 'bassGuitar'));

  it('reads standard guitar as the composer standard tuning', () => {
    const tunings = tuningsOf('guitar');
    expect(tunings.find(tuning => tuning.id === 'standardGuitar-6')).toEqual({
      id: 'standardGuitar-6',
      label: 'Standard, 6 strings',
      tuning: STANDARD_GUITAR_TUNING
    });
    expect(tunings.find(tuning => tuning.id === 'standardGuitar-7')?.tuning).toEqual([...STANDARD_GUITAR_TUNING, 35]);
  });

  it('reads standard bass at sounding pitch, an octave below the table: the composer standard bass tuning', () => {
    const tunings = tuningsOf('bass');
    expect(tunings.find(tuning => tuning.id === 'standard-4')?.tuning).toEqual(STANDARD_BASS_TUNING);
    expect(tunings.find(tuning => tuning.id === 'standard-5')?.tuning).toEqual([...STANDARD_BASS_TUNING, 23]);
  });

  it('offers only the instrument string counts', () => {
    const counts = (instrument: WorkoutInstrument): number[] => [...new Set(tuningsOf(instrument).map(tuning => tuning.tuning.length))];
    expect(counts('guitar')).toEqual([6, 7, 8]);
    expect(counts('bass')).toEqual([4, 5, 6]);
  });

  it('hands out copies: the fretboard selection and tables are untouched', () => {
    const before = music.getTunings();
    const copy = music.getInstrumentTunings('bassGuitar');
    copy['standard'].name = 'changed';
    expect(music.getInstrumentTunings('bassGuitar')['standard'].name).toBe('Standard');
    expect(music.getTunings()).toBe(before);
  });
});
