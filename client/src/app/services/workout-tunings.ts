import { WorkoutInstrument } from '../models/mode-workout.model';
import { Tunings } from '../models/music-theory.model';

/**
 * The tunings the Mode Workout offers, from the app's own tuning tables (design, decision 5): every tuning the table
 * defines for each string count the instrument supports, as open-string MIDI notes, string 1 (the highest) first - the
 * order `StaffDoc.tuning` and the generator take. Pure.
 */

export interface WorkoutTuning {
  /** `<table key>-<string count>`: `'standardGuitar-6'`. */
  id: string;
  /** `'Standard, 6 strings'`. */
  label: string;
  /** Open-string MIDI, highest string first. */
  tuning: number[];
}

/** C-1 is MIDI 0, so a note in octave n sits at (n + 1) * 12 above its pitch class. */
const OCTAVE_SIZE = 12;

/** The string counts the workout offers: the fretboard's own (`Instrument.supportedStringCounts`). */
export const WORKOUT_STRING_COUNTS: Readonly<Record<WorkoutInstrument, readonly number[]>> = {
  guitar: [6, 7, 8],
  bass: [4, 5, 6]
};

/**
 * Octaves from the table's pitch to the sounding one. The bass table is written as bass parts are, an octave above
 * where it sounds - its low E is E2, the guitar's low E - and the workout plays sounding pitch, as the composer's
 * `STANDARD_BASS_TUNING` does.
 */
const WRITTEN_OCTAVES_UP: Readonly<Record<WorkoutInstrument, number>> = { guitar: 0, bass: 1 };

/**
 * Every tuning in `tunings` - an instrument's table, `MusicTheoryService.getInstrumentTunings` - with a string set for
 * one of the instrument's string counts, in table order then string-count order. A string set without octaves cannot
 * be placed and is left out.
 */
export function workoutTuningsOf(instrument: WorkoutInstrument, tunings: Tunings): WorkoutTuning[] {
  const found: WorkoutTuning[] = [];
  const shift = WRITTEN_OCTAVES_UP[instrument] * OCTAVE_SIZE;
  for (const [key, tuning] of Object.entries(tunings)) {
    for (const count of WORKOUT_STRING_COUNTS[instrument]) {
      const strings = tuning.strings[`${count}`];
      if (!strings?.octaves || strings.octaves.length !== strings.notes.length) continue;
      const octaves = strings.octaves;
      found.push({
        id: `${key}-${count}`,
        label: `${tuning.name}, ${count} strings`,
        tuning: strings.notes.map((note, index) => (octaves[index] + 1) * OCTAVE_SIZE + note - shift)
      });
    }
  }
  return found;
}
