import { BarDoc } from '../../models/composer.model';
import { WorkoutView } from '../workout-views';

/**
 * What calibration plays (W4): five bars cut from an exercise's own view, so they come through the workout's own
 * player, buffering and all. Pure.
 *
 * | bar | exercise track | chords track | you |
 * |---|---|---|---|
 * | 0 | rest | rest | stay quiet: the room's level |
 * | 1 | rest | the loop's first chord | stay quiet: does the mic hear it? |
 * | 2-3 | eight quarter-note clicks | rest | one note on each click |
 * | 4 | rest | rest | - room for the last answer |
 */

export interface CalibrationPlan {
  view: WorkoutView;
  tempo: number;
  /** The quiet take, in song seconds: the first bar, less a moment to settle. */
  quiet: { fromSec: number; toSec: number };
  chord: { fromSec: number; toSec: number };
  /** When each click sounds, in song seconds. */
  clickSec: number[];
  /** When the plan has played out. */
  endSec: number;
}

/** Brisk enough to keep it short, slow enough to answer each click with a pick. */
export const CALIBRATION_TEMPO = 90;

const BEATS_PER_BAR = 4;
const SETTLE_SEC = 0.3;
const QUIET_BAR = 0;
const CHORD_BAR = 1;
const CLICK_BARS = [2, 3];
const BAR_COUNT = 5;

/** The calibration plan from `view` - any exercise's: its lead-in rests, its first call, and the chord under it. */
export function calibrationPlanOf(view: WorkoutView): CalibrationPlan {
  const [exercise, chords] = view.score.tracks;
  const exerciseBars = exercise.staves[0].bars;
  const chordBars = chords.staves[0].bars;
  const rest = exerciseBars[0];
  const chordRest = chordBars[0];
  const callBar = view.notes.findIndex(notes => notes !== null);
  const clicks = clickBarOf(exerciseBars[callBar]);

  const exerciseOut: BarDoc[] = [rest, rest, clicks, clicks, rest].map(bar => structuredClone(bar));
  const chordsOut: BarDoc[] = [chordRest, chordBars[callBar], chordRest, chordRest, chordRest].map(bar => structuredClone(bar));
  const score = view.score;
  const beatSec = 60 / CALIBRATION_TEMPO;
  const barSec = BEATS_PER_BAR * beatSec;

  return {
    view: {
      score: {
        ...score,
        title: 'Calibration',
        tempo: CALIBRATION_TEMPO,
        masterBars: score.masterBars.slice(0, BAR_COUNT).map(bar => ({ ...bar, section: null })),
        tracks: [
          { ...exercise, staves: [{ ...exercise.staves[0], bars: exerciseOut }] },
          { ...chords, staves: [{ ...chords.staves[0], bars: chordsOut }] }
        ]
      },
      frames: new Array(BAR_COUNT).fill(null),
      notes: new Array(BAR_COUNT).fill(null),
      windows: new Array(BAR_COUNT).fill(null),
      chordIndices: new Array(BAR_COUNT).fill(null)
    },
    tempo: CALIBRATION_TEMPO,
    quiet: { fromSec: QUIET_BAR * barSec + SETTLE_SEC, toSec: (QUIET_BAR + 1) * barSec },
    chord: { fromSec: CHORD_BAR * barSec + SETTLE_SEC, toSec: (CHORD_BAR + 1) * barSec },
    clickSec: CLICK_BARS.flatMap(bar => Array.from({ length: BEATS_PER_BAR }, (_, beat) => bar * barSec + beat * beatSec)),
    endSec: BAR_COUNT * barSec
  };
}

/** Four quarter notes of one pitch - the call's first - with nothing written on them: a click track. */
function clickBarOf(call: BarDoc): BarDoc {
  const voice = call.voices[0];
  const first = voice.beats[0];
  const click = { ...structuredClone(first), duration: 4 as const, dots: 0, tuplet: null, lyrics: null, text: null, effects: { ...first.effects, pickStroke: 'none' as const } };
  return { ...call, voices: [{ ...voice, beats: Array.from({ length: BEATS_PER_BAR }, () => structuredClone(click)) }, ...call.voices.slice(1)] };
}
