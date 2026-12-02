import { MAX_FRET } from './pitch-on-strings';

/**
 * Where an exercise's notes go on the neck (design, Part 1, "Fingering"): the generator picks a position, the user
 * does not (decision 6).
 *
 * ## Windows
 *
 * Each call bar is played inside one **position window**: five frets, `window` to `window + 4`, a span of four - what
 * a hand covers without stretching. Window 0 takes the open strings. Within a bar, a dynamic-programming pass picks a
 * string and fret for every note so the hand moves as little as it can: each string crossed costs 1 and each fret
 * moved 0.5. Across the exercise's four call bars a second pass picks the windows, charging 3 per fret the hand shifts
 * between bars and 0.25 per fret up the neck, so an exercise stays in one position when it can and sits low when
 * several positions would do.
 *
 * ## Sweeps
 *
 * When `sweep` is set (the `arpeggioOnTop` family on guitar), every note within a bar must be on the string next to
 * the one before: a rising note on the next higher string, a falling one on the next lower, a repeated pitch on the
 * same string. That is what one note per string means, and what lets a sweep be picked in one motion.
 *
 * Ties go to the first candidate considered - lower windows, then lower-numbered strings - so the same notes always
 * finger the same way.
 */

/** The frets a window spans above its lowest: five frets in all. */
export const WINDOW_SPAN = 4;

const STRING_COST = 1;
const FRET_COST = 0.5;
const SHIFT_COST = 3;
const HEIGHT_COST = 0.25;

/** A string (1 is the highest) and a fret. */
export interface FretPosition {
  string: number;
  fret: number;
}

/** One call bar, fingered. */
export interface FingeredBar {
  /** The window's lowest fret. */
  window: number;
  /** One position per note, in order. */
  positions: FretPosition[];
}

/**
 * The fingering of an exercise's call bars (MIDI notes, one list per bar), or null when some bar fits no window on
 * this tuning. `tuning` is open-string MIDI, string 1 first.
 */
export function exerciseFingeringOf(
  tuning: readonly number[],
  bars: readonly (readonly number[])[],
  sweep: boolean
): FingeredBar[] | null {
  const options = bars.map(midis => windowOptionsOf(tuning, midis, sweep));
  if (options.some(barOptions => barOptions.length === 0)) return null;

  interface Route {
    total: number;
    bars: FingeredBar[];
  }
  let routes: Route[] = options[0].map(option => ({
    total: option.cost + HEIGHT_COST * option.bar.window,
    bars: [option.bar]
  }));
  for (const barOptions of options.slice(1)) {
    routes = barOptions.map(option => {
      let best: Route | null = null;
      for (const route of routes) {
        const previous = route.bars[route.bars.length - 1].window;
        const total =
          route.total + option.cost + HEIGHT_COST * option.bar.window + SHIFT_COST * Math.abs(option.bar.window - previous);
        if (best === null || total < best.total) best = { total, bars: [...route.bars, option.bar] };
      }
      // `routes` is never empty here: the first bar's options were checked above.
      return best as Route;
    });
  }
  return routes.reduce((best, route) => (route.total < best.total ? route : best)).bars;
}

interface WindowOption {
  cost: number;
  bar: FingeredBar;
}

/** Every window a bar can be played in, each with its cheapest fingering. */
function windowOptionsOf(tuning: readonly number[], midis: readonly number[], sweep: boolean): WindowOption[] {
  const options: WindowOption[] = [];
  for (let window = 0; window <= MAX_FRET - WINDOW_SPAN; window++) {
    const fingered = barFingeringOf(tuning, midis, sweep, window);
    if (fingered) options.push({ cost: fingered.cost, bar: { window, positions: fingered.positions } });
  }
  return options;
}

interface Path {
  cost: number;
  positions: FretPosition[];
}

/** The cheapest fingering of a bar inside one window, or null when a note has no place there. */
function barFingeringOf(
  tuning: readonly number[],
  midis: readonly number[],
  sweep: boolean,
  window: number
): Path | null {
  const candidates = midis.map(midi =>
    tuning
      .map((open, index) => ({ string: index + 1, fret: midi - open }))
      .filter(position => position.fret >= window && position.fret <= window + WINDOW_SPAN)
  );
  if (candidates.some(list => list.length === 0)) return null;

  let paths: Path[] = candidates[0].map(position => ({ cost: 0, positions: [position] }));
  for (let index = 1; index < midis.length; index++) {
    const direction = Math.sign(midis[index] - midis[index - 1]);
    paths = candidates[index]
      .map(position => {
        let best: Path | null = null;
        for (const path of paths) {
          const last = path.positions[path.positions.length - 1];
          if (sweep && position.string !== last.string - direction) continue;
          const cost = path.cost + STRING_COST * Math.abs(position.string - last.string) + FRET_COST * Math.abs(position.fret - last.fret);
          if (best === null || cost < best.cost) best = { cost, positions: [...path.positions, position] };
        }
        return best;
      })
      .filter((path): path is Path => path !== null);
    if (paths.length === 0) return null;
  }
  return paths.reduce((best, path) => (path.cost < best.cost ? path : best));
}
