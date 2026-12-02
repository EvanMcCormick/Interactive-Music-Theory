import { WorkoutScales } from '../models/mode-workout.model';
import { modeWorkoutDataOf } from './mode-workout.data';
import { ProgressionKeyContext } from './progression-key-context';

/**
 * What the generator is handed for a mode in a key (`WorkoutScales`), resolved through `ProgressionKeyContext` over the
 * app's scale list - so neither the page nor a spec ever carries its own copy of an interval array. Null for a mode
 * with no shipped workout, or whose comparison the scale list does not have.
 */
export function workoutScalesOf(keys: ProgressionKeyContext, modeId: string, tonic: number): WorkoutScales | null {
  const data = modeWorkoutDataOf(modeId);
  const scale = keys.findScale(modeId);
  const compare = data ? keys.findScale(data.compareWith) : null;
  if (!data || !scale || !compare) return null;
  return {
    modeName: scale.name,
    mode: scale.intervals,
    compareWith: compare.intervals,
    compareWithName: compare.name,
    preferSharps: keys.spellingFor(tonic, modeId, scale, scale.preferSharps)
  };
}
