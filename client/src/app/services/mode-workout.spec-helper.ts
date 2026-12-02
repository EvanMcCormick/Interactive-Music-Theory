import { STANDARD_BASS_TUNING, STANDARD_GUITAR_TUNING } from '../models/composer.model';
import { WorkoutInputs, WorkoutInstrument, WorkoutScales } from '../models/mode-workout.model';
import { modeWorkoutDataOf } from './mode-workout.data';
import { MusicTheoryService } from './music-theory.service';
import { ProgressionKeyContext } from './progression-key-context';

/**
 * Scales and inputs for Mode Workout specs, resolved the way the page will resolve them (W2): through
 * `ProgressionKeyContext` over the real scale list, so a spec never carries its own copy of an interval array.
 */

const keys = new ProgressionKeyContext(new MusicTheoryService());

/** A scale's intervals by id; throws on an id the scale list does not have. */
export function intervalsOf(scaleId: string): readonly number[] {
  const scale = keys.findScale(scaleId);
  if (!scale) throw new Error(`No scale '${scaleId}'`);
  return scale.intervals;
}

/** What W2 will hand `modeWorkout` for a mode in a key. */
export function workoutScalesOf(modeId: string, tonic: number): WorkoutScales {
  const data = modeWorkoutDataOf(modeId);
  const scale = keys.findScale(modeId);
  if (!data || !scale) throw new Error(`No workout for '${modeId}'`);
  return {
    modeName: scale.name,
    mode: scale.intervals,
    compareWith: intervalsOf(data.compareWith),
    preferSharps: keys.spellingFor(tonic, modeId, scale, scale.preferSharps)
  };
}

/** A mode's shipped workout in a key, on standard guitar or bass, at 100 BPM. */
export function workoutInputsOf(modeId: string, tonic: number, instrument: WorkoutInstrument): WorkoutInputs {
  const data = modeWorkoutDataOf(modeId);
  if (!data) throw new Error(`No workout for '${modeId}'`);
  return {
    modeId,
    tonic,
    loop: data.loop,
    instrument,
    tuning: instrument === 'guitar' ? STANDARD_GUITAR_TUNING : STANDARD_BASS_TUNING,
    tuningLabel: 'Standard',
    tempo: 100
  };
}
