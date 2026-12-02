import { LoopChord, ModeWorkoutData, WorkoutFinale } from '../models/mode-workout.model';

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
 * ## The finales
 *
 * Exercise 10 is written by hand, one bar per loop chord, in `WorkoutFinale`'s notation (design, Part 1; W3). Each bar
 * mixes sextuplet runs with a landing - a quarter or a half note - so the phrase breathes, and draws on the workout's
 * own ideas: bar 1 runs over the tonic and lands on the characteristic note or beside it, bar 2 is a triad-pair run
 * over the second chord, bar 3 comes down through the note, and bar 4 arpeggiates the last chord with the note at or
 * near its top. A spec holds every bar to 4/4, to the characteristic note, to a landing on a chord tone or the note itself, and
 * to a span a bass hand can reach; whether each one sounds right is checked by ear, mode by mode.
 *
 * Ids are the mode families' own (`melodicMinorMode1`, `phrygianDominantMode`), not the near-duplicates elsewhere in the
 * scale list, so a mode's neighbours are its own family.
 */

/** Plain triads on the given scale degrees. */
function triads(...degrees: number[]): LoopChord[] {
  return degrees.map(degree => ({ degree, alter: 0, quality: null, extent: 3 }));
}

function finale(title: string, bars: string[]): WorkoutFinale {
  return { title, bars };
}

export const MODE_WORKOUTS: readonly ModeWorkoutData[] = [
  // Diatonic
  {
    modeId: 'ionian',
    compareWith: 'lydian',
    loop: triads(0, 3, 0, 1), // I - IV - I - ii
    finale: finale('the 4, leaning on the 3', [
      '6: 1 2 3 5 4 3 | 6: 2 3 4 5 6 7 | 3: 8 6 4 | 1: 3',
      '6: 4 6 8 5 7 9 | 6: 8 6 4 7 5 2 | 2: 3 5 | 1: 4',
      '6: 8 7 6 5 4 3 | 6: 4 5 4 3 2 1 | 2: 2 4 | 1: 3',
      '6: 2 4 6 9 11 9 | 6: 6 4 2 4 6 8 | h: 6'
    ])
  },
  {
    modeId: 'dorian',
    compareWith: 'aeolian',
    loop: triads(0, 3, 0, 1), // i - IV - i - ii
    finale: finale('the bright 6', [
      '6: 1 2 3 4 5 6 | 6: 5 3 4 5 7 8 | 3: 7 5 7 | 1: 6',
      '6: 4 6 8 5 7 9 | 6: 10 9 7 8 6 4 | h: 6',
      '6: 8 7 6 5 4 3 | 6: 2 1 2 3 4 5 | 4: 6 5 4 3 | 1: 1',
      '6: 2 4 6 9 6 4 | 6: 2 4 6 9 8 7 | 2: 8 7 | 1: 6'
    ])
  },
  {
    modeId: 'phrygian',
    compareWith: 'aeolian',
    loop: triads(0, 1, 0, 6), // i - ♭II - i - ♭vii
    finale: finale('the ♭2 over the tonic', [
      '6: 5 4 3 2 1 2 | 6: 3 4 5 3 1 0 | 2: 1 3 | 1: 2',
      '6: 2 4 6 1 3 5 | 6: 6 4 2 5 3 1 | 4: 2 4 6 8 | 1: 6',
      '6: 8 7 6 5 4 3 | 6: 4 3 2 1 0 1 | h: 1',
      '6: 0 2 4 7 9 7 | 6: 4 2 0 2 4 7 | h: 9'
    ])
  },
  {
    modeId: 'lydian',
    compareWith: 'ionian',
    loop: triads(0, 1, 0, 6), // I - II - I - vii
    finale: finale('the floating ♯4', [
      '6: 1 2 3 5 4 3 | 6: 5 6 7 8 7 6 | 2: 5 3 | 1: 4',
      '6: 2 4 6 3 5 7 | 6: 9 7 5 6 4 2 | 2: 3 5 | 1: 4',
      '6: 8 7 6 5 4 3 | 6: 5 4 3 2 1 2 | h: 3',
      '6: 0 2 4 7 9 7 | 6: 4 2 0 2 4 5 | h: 4'
    ])
  },
  {
    modeId: 'mixolydian',
    compareWith: 'ionian',
    loop: triads(0, 6, 0, 4), // I - ♭VII - I - v
    finale: finale('the ♭7 against the tonic', [
      '6: 1 2 3 4 5 6 | 6: 5 6 7 8 9 10 | 2: 8 6 | 1: 7',
      '6: 7 9 11 8 10 12 | 6: 11 9 7 10 8 5 | 2: 7 9 | 1: 7',
      '6: 10 9 8 7 6 5 | 6: 4 3 2 1 2 3 | h: 5',
      '6: 5 7 9 12 14 12 | 6: 9 7 5 7 9 12 | h: 14'
    ])
  },
  {
    modeId: 'aeolian',
    compareWith: 'dorian',
    loop: triads(0, 3, 0, 5), // i - iv - i - ♭VI
    finale: finale('the ♭6, falling to 5', [
      '6: 1 2 3 1 3 5 | 6: 6 5 4 5 6 7 | 2: 8 5 | 1: 6',
      '6: 4 6 8 5 7 9 | 6: 8 6 4 7 5 3 | 4: 4 6 8 6 | 1: 8',
      '6: 8 7 6 5 4 3 | 6: 2 3 4 5 6 5 | h: 5',
      '6: 6 8 10 13 10 8 | 6: 6 8 10 8 6 5 | h: 6'
    ])
  },
  {
    modeId: 'locrian',
    compareWith: 'phrygian',
    loop: triads(0, 1, 0, 6), // i° - ♭II - i° - ♭vii
    finale: finale('the ♭5 at home', [
      '6: 1 2 3 4 5 6 | 6: 7 8 7 6 4 3 | 2: 4 6 | 1: 5',
      '6: 3 5 7 4 6 8 | 6: 7 5 3 6 4 2 | 2: 4 6 | 1: 4',
      '6: 8 7 6 5 4 3 | 6: 2 1 2 3 4 5 | 2: 4 2 | 1: 1',
      '6: 4 7 9 11 12 11 | 6: 9 7 4 7 9 11 | h: 9'
    ])
  },
  // Melodic minor
  {
    modeId: 'melodicMinorMode1',
    compareWith: 'dorian',
    loop: triads(0, 4, 0, 2),
    finale: finale('the ♮7 over minor', [
      '6: 1 2 3 4 5 6 | 6: 5 3 5 6 8 9 | 2: 8 6 | 1: 7',
      '6: 5 7 9 6 8 10 | 6: 9 7 5 8 6 4 | 4: 5 7 9 7 | 1: 5',
      '6: 9 8 7 6 5 4 | 6: 3 4 5 6 7 8 | h: 8',
      '6: 5 7 10 12 14 12 | 6: 10 7 5 7 10 12 | h: 14'
    ])
  },
  {
    modeId: 'dorianB2',
    compareWith: 'dorian',
    loop: triads(0, 6, 0, 4),
    finale: finale('the ♭2 under Dorian', [
      '6: 5 4 3 2 1 0 | 6: -1 0 1 3 5 3 | 2: 1 3 | 1: 2',
      '6: 7 9 11 8 10 12 | 6: 11 9 7 10 8 6 | 4: 7 9 11 9 | 1: 9',
      '6: 8 7 6 5 4 3 | 6: 2 3 2 1 0 -1 | h: 1',
      '6: 0 2 5 7 9 7 | 6: 5 2 0 2 5 7 | h: 9'
    ])
  },
  {
    modeId: 'lydianAugmented',
    compareWith: 'lydian',
    loop: triads(0, 5, 0, 2),
    finale: finale('the ♯5, augmented', [
      '6: 1 2 3 4 5 6 | 6: 7 8 7 6 4 6 | h: 5',
      '6: 3 5 7 6 8 10 | 6: 8 6 3 7 5 3 | 2: 5 6 | 1: 8',
      '6: 8 7 6 5 4 3 | 6: 2 1 2 3 4 5 | h: 3',
      '6: 3 5 7 10 12 10 | 6: 7 5 3 5 7 10 | h: 12'
    ])
  },
  {
    modeId: 'lydianDominant',
    compareWith: 'mixolydian',
    loop: triads(0, 1, 0, 6),
    finale: finale('the ♯4 on a dominant', [
      '6: 1 3 5 7 8 7 | 6: 6 5 4 3 2 3 | 2: 5 3 | 1: 4',
      '6: 2 4 6 3 5 7 | 6: 9 6 4 7 5 3 | 2: 2 4 | 1: 6',
      '6: 8 7 6 5 4 3 | 6: 2 3 4 3 2 1 | h: 3',
      '6: 2 4 7 9 11 9 | 6: 7 4 2 4 7 9 | h: 11'
    ])
  },
  {
    modeId: 'mixolydianB6',
    compareWith: 'mixolydian',
    loop: triads(0, 3, 0, 1),
    finale: finale('the ♭6 in a major key', [
      '6: 1 2 3 4 5 4 | 6: 3 5 7 8 7 5 | 2: 7 5 | 1: 6',
      '6: 8 6 4 9 7 5 | 6: 4 6 8 5 7 9 | 4: 8 7 6 5 | 1: 4',
      '6: 8 7 6 5 4 3 | 6: 5 6 5 4 3 2 | h: 1',
      '6: -1 2 4 6 4 2 | 6: -1 2 4 6 8 7 | h: 6'
    ])
  },
  {
    modeId: 'locrianNat2',
    compareWith: 'locrian',
    loop: triads(0, 6, 0, 4),
    finale: finale('the ♮2 that lifts Locrian', [
      '6: 5 4 3 2 1 0 | 6: 1 3 5 8 5 3 | 2: 3 1 | 1: 2',
      '6: 6 8 10 7 9 11 | 6: 10 8 6 9 7 4 | 4: 7 9 11 9 | 1: 9',
      '6: 6 5 4 3 2 1 | 6: 0 1 2 3 4 5 | h: 3',
      '6: 5 7 9 5 7 9 | 6: 12 9 7 5 7 9 | 2: 8 10 | 1: 9'
    ])
  },
  {
    modeId: 'superLocrian',
    compareWith: 'locrian',
    loop: triads(0, 1, 0, 6),
    finale: finale('the ♭4, heard as a third', [
      '6: 1 2 3 4 5 6 | 6: 7 8 7 6 5 3 | 2: 5 3 | 1: 4',
      '6: 2 4 6 3 5 7 | 6: 6 4 2 7 5 3 | 4: 4 6 9 6 | 1: 4',
      '6: 8 7 6 5 4 3 | 6: 2 1 0 1 3 5 | h: 3',
      '6: 0 2 4 7 4 2 | 6: 0 2 4 7 9 7 | h: 4'
    ])
  },
  // Harmonic minor
  {
    modeId: 'harmonicMinorMode1',
    compareWith: 'aeolian',
    loop: triads(0, 4, 0, 2),
    finale: finale('the leading tone over minor', [
      '6: 1 3 5 6 7 8 | 6: 7 6 5 3 4 5 | 2: 6 8 | 1: 7',
      '6: 5 7 9 6 8 10 | 6: 9 7 5 8 6 3 | 2: 5 7 | 1: 7',
      '6: 10 9 8 7 6 5 | 6: 4 3 2 1 2 3 | h: 1',
      '6: 3 5 7 10 7 5 | 6: 3 5 7 10 12 10 | h: 7'
    ])
  },
  {
    modeId: 'locrianNat6',
    compareWith: 'locrian',
    loop: triads(0, 3, 0, 1),
    finale: finale('the ♮6 in the dark', [
      '6: 1 3 5 3 4 5 | 6: 7 8 9 8 7 5 | 3: 4 5 7 | 1: 6',
      '6: 4 6 8 5 7 9 | 6: 8 6 4 7 5 2 | 4: 4 6 8 6 | 1: 6',
      '6: 9 8 7 6 5 4 | 6: 3 2 1 2 3 4 | 2: 5 3 | 1: 1',
      '6: 4 6 9 11 13 11 | 6: 9 6 4 6 9 11 | h: 13'
    ])
  },
  {
    modeId: 'ionianAugmented',
    compareWith: 'ionian',
    loop: triads(0, 5, 0, 2),
    finale: finale('the ♯5 in major', [
      '6: 1 2 3 4 5 6 | 6: 7 8 7 6 5 4 | 2: 3 4 | 1: 5',
      '6: 4 6 8 3 5 7 | 6: 8 6 4 7 5 3 | 4: 6 8 10 8 | 1: 6',
      '6: 8 7 6 5 4 3 | 6: 4 5 6 5 4 3 | h: 1',
      '6: 7 5 3 5 7 10 | 6: 12 10 7 5 7 10 | 2: 11 10 | 1: 12'
    ])
  },
  {
    modeId: 'dorianSharp4',
    compareWith: 'dorian',
    loop: triads(0, 1, 0, 6),
    finale: finale('the ♯4 in minor', [
      '6: 1 2 3 4 5 6 | 6: 5 4 3 2 1 2 | 2: 3 5 | 1: 4',
      '6: 3 5 7 2 4 6 | 6: 9 7 5 6 4 2 | 4: 3 5 7 5 | 1: 4',
      '6: 8 7 6 5 4 3 | 6: 2 1 0 1 2 3 | 2: 4 3 | 1: 1',
      '6: 7 9 11 9 7 4 | 6: 2 4 7 9 11 9 | 2: 8 9 | 1: 11'
    ])
  },
  {
    modeId: 'phrygianDominantMode',
    compareWith: 'phrygian',
    loop: triads(0, 3, 0, 5),
    finale: finale('the major third over ♭2', [
      '6: 8 7 6 5 4 3 | 6: 2 1 2 3 4 5 | 2: 4 2 | 1: 3',
      '6: 1 3 5 2 4 6 | 6: 8 6 4 5 3 1 | 4: 2 4 6 4 | 1: 4',
      '6: 6 5 4 3 4 5 | 6: 6 5 4 3 2 1 | h: 1',
      '6: 1 3 6 8 10 8 | 6: 6 3 1 3 6 8 | h: 10'
    ])
  },
  {
    modeId: 'lydianSharp2',
    compareWith: 'lydian',
    loop: triads(0, 6, 0, 4),
    finale: finale('the ♯2 beside the ♯4', [
      '6: 5 4 3 2 3 4 | 6: 5 6 7 8 7 5 | 2: 3 1 | 1: 2',
      '6: 7 9 11 8 10 12 | 6: 11 9 7 10 8 5 | 2: 7 11 | 1: 9',
      '6: 8 7 6 5 4 3 | 6: 2 3 2 1 0 1 | h: 1',
      '6: 5 7 9 12 9 7 | 6: 5 7 9 12 14 12 | h: 9'
    ])
  },
  {
    modeId: 'ultraLocrian',
    compareWith: 'superLocrian',
    loop: triads(0, 4, 0, 2),
    finale: finale('the 𝄫7, a diminished seventh', [
      '6: 1 2 3 4 5 6 | 6: 7 8 7 5 3 5 | 2: 8 6 | 1: 7',
      '6: 9 7 5 10 8 6 | 6: 5 7 9 7 5 4 | 2: 3 5 | 1: 7',
      '6: 7 6 5 4 3 2 | 6: 1 0 1 3 5 7 | h: 5',
      '6: 3 5 7 5 3 5 | 6: 7 10 12 10 7 5 | h: 7'
    ])
  }
];

/** The shipped entry for a mode, or null when the workout has none. */
export function modeWorkoutDataOf(modeId: string): ModeWorkoutData | null {
  return MODE_WORKOUTS.find(entry => entry.modeId === modeId) ?? null;
}

/** Whether two loop chords are the same chord. */
export function sameLoopChord(a: LoopChord, b: LoopChord): boolean {
  return a.degree === b.degree && a.alter === b.alter && a.quality === b.quality && a.extent === b.extent;
}
