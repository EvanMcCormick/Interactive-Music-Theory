import { LoopChord, ModeWorkoutData } from '../models/mode-workout.model';

/**
 * What each of the Mode Workout's 21 modes ships with (design, Part 1). Reference data, like the scale list: change it
 * deliberately, and bump `MODE_WORKOUT_GENERATOR_VERSION` when a change moves any tab.
 *
 * ## `compareWith`
 *
 * The familiar scale a mode is heard against, chosen so the two differ by **exactly one note**: that note is the
 * mode's characteristic note, derived by `characteristicIntervalsOf` and never typed here. A diatonic mode is compared
 * with its neighbour on the brightness ladder; a melodic or harmonic minor mode with the diatonic mode it alters
 * (Lydian Dominant against Mixolydian gives its ♯4), and Ultra Locrian with Super Locrian (its 𝄫7).
 *
 * ## The loops
 *
 * Four plain triads by scale degree (0-6), each sounding for four bars. Every loop puts the characteristic note
 * **inside** a chord that holds it and **over** a chord that lacks it - the two marks the page shows, ◇ and ◆ - and a
 * spec holds every entry to that. The diatonic loops are written for how the mode is usually heard (Mixolydian's
 * I - ♭VII, Phrygian's i - ♭II); the minor-family loops follow one rule: the tonic, then the triad whose third is the
 * characteristic note, the tonic, and the triad whose fifth is (when the tonic holds the note itself, a chord that
 * lacks it comes second). Each is ear-checked by hand before W1 is called done.
 *
 * Ids are the mode families' own (`melodicMinorMode1`, `phrygianDominantMode`), not the near-duplicates elsewhere in the
 * scale list, so a mode's neighbours are its own family.
 */

/** Plain triads on the given scale degrees. */
function triads(...degrees: number[]): LoopChord[] {
  return degrees.map(degree => ({ degree, alter: 0, quality: null, extent: 3 }));
}

export const MODE_WORKOUTS: readonly ModeWorkoutData[] = [
  // Diatonic
  { modeId: 'ionian', compareWith: 'lydian', loop: triads(0, 3, 0, 1) }, //                   I - IV - I - ii
  { modeId: 'dorian', compareWith: 'aeolian', loop: triads(0, 3, 0, 1) }, //                  i - IV - i - ii
  { modeId: 'phrygian', compareWith: 'aeolian', loop: triads(0, 1, 0, 6) }, //                i - ♭II - i - ♭vii
  { modeId: 'lydian', compareWith: 'ionian', loop: triads(0, 1, 0, 6) }, //                   I - II - I - vii
  { modeId: 'mixolydian', compareWith: 'ionian', loop: triads(0, 6, 0, 4) }, //               I - ♭VII - I - v
  { modeId: 'aeolian', compareWith: 'dorian', loop: triads(0, 3, 0, 5) }, //                  i - iv - i - ♭VI
  { modeId: 'locrian', compareWith: 'phrygian', loop: triads(0, 1, 0, 6) }, //                i° - ♭II - i° - ♭vii
  // Melodic minor
  { modeId: 'melodicMinorMode1', compareWith: 'dorian', loop: triads(0, 4, 0, 2) },
  { modeId: 'dorianB2', compareWith: 'dorian', loop: triads(0, 6, 0, 4) },
  { modeId: 'lydianAugmented', compareWith: 'lydian', loop: triads(0, 5, 0, 2) },
  { modeId: 'lydianDominant', compareWith: 'mixolydian', loop: triads(0, 1, 0, 6) },
  { modeId: 'mixolydianB6', compareWith: 'mixolydian', loop: triads(0, 3, 0, 1) },
  { modeId: 'locrianNat2', compareWith: 'locrian', loop: triads(0, 6, 0, 4) },
  { modeId: 'superLocrian', compareWith: 'locrian', loop: triads(0, 1, 0, 6) },
  // Harmonic minor
  { modeId: 'harmonicMinorMode1', compareWith: 'aeolian', loop: triads(0, 4, 0, 2) },
  { modeId: 'locrianNat6', compareWith: 'locrian', loop: triads(0, 3, 0, 1) },
  { modeId: 'ionianAugmented', compareWith: 'ionian', loop: triads(0, 5, 0, 2) },
  { modeId: 'dorianSharp4', compareWith: 'dorian', loop: triads(0, 1, 0, 6) },
  { modeId: 'phrygianDominantMode', compareWith: 'phrygian', loop: triads(0, 3, 0, 5) },
  { modeId: 'lydianSharp2', compareWith: 'lydian', loop: triads(0, 6, 0, 4) },
  { modeId: 'ultraLocrian', compareWith: 'superLocrian', loop: triads(0, 4, 0, 2) }
];

/** The shipped entry for a mode, or null when the workout has none. */
export function modeWorkoutDataOf(modeId: string): ModeWorkoutData | null {
  return MODE_WORKOUTS.find(entry => entry.modeId === modeId) ?? null;
}
