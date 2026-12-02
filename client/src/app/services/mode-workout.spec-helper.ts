import { STANDARD_BASS_TUNING, STANDARD_GUITAR_TUNING } from '../models/composer.model';
import { WorkoutInputs, WorkoutInstrument, WorkoutScales } from '../models/mode-workout.model';
import { modeWorkoutDataOf } from './mode-workout.data';
import { MusicTheoryService } from './music-theory.service';
import { ProgressionKeyContext } from './progression-key-context';
import { workoutScalesOf as resolvedScalesOf } from './workout-scales';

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

/** What the page hands `modeWorkout` for a mode in a key (`workoutScalesOf`); throws where it would get null. */
export function workoutScalesOf(modeId: string, tonic: number): WorkoutScales {
  const scales = resolvedScalesOf(keys, modeId, tonic);
  if (!scales) throw new Error(`No workout for '${modeId}'`);
  return scales;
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
