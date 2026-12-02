import { TakeBar, WorkoutTake, workoutTakeRecordOf } from '../workout-runs/workout-take';
import { onTimeWindowSecOf } from './listen-bars';
import { RealTake, REAL_TAKES } from './real-takes.fixture';
import { NoteMark, barVerdictOf, playedNotesOf } from './verdict';

/**
 * Listening against real takes (W6): every note of every take, judged again by today's verdict from what Basic Pitch
 * reported then, against the marks the player says they played. This is what tuning `verdict.ts` and `ON_TIME_SHARE`
 * is held to.
 *
 * A note the verdict cannot get right without getting another wrong goes in `KNOWN_LIMITS`, with why, rather than being
 * over-fitted: the design records it as a limit of listening.
 */

/** A note listening is known to mark otherwise than it was played: its take's file, view bar and index, and why. */
interface KnownLimit {
  file: string;
  bar: number;
  note: number;
  reason: string;
}

const KNOWN_LIMITS: readonly KnownLimit[] = [];

/** A note marked otherwise than the player says they played it. */
interface Disagreement {
  bar: number;
  note: number;
  truth: NoteMark;
  marked: NoteMark;
}

/** The marks today's verdict gives a response of a take: from what Basic Pitch reported, with today's windows. */
function marksToday(bar: TakeBar): NoteMark[] {
  const expected = bar.expected.map((note, index) => ({
    ...note,
    windowSec: onTimeWindowSecOf(note.onsetSec, bar.expected[index + 1]?.onsetSec ?? bar.barSec)
  }));
  const played = playedNotesOf(
    bar.detected.map(([onsetSec, pitch]) => ({ pitch, onsetSec })),
    bar.leadSec
  );
  return barVerdictOf({ ...bar, expected }, played).notes.map(note => note.mark);
}

/** Every note of `take` marked otherwise than its truth, but for the known limits of `file`. */
function disagreementsOf(file: string, take: WorkoutTake, limits: readonly KnownLimit[]): Disagreement[] {
  return take.bars.flatMap(bar => {
    const marked = marksToday(bar);
    return bar.truth.flatMap((truth, note) => {
      const known = limits.some(limit => limit.file === file && limit.bar === bar.bar && limit.note === note);
      return truth === marked[note] || known ? [] : [{ bar: bar.bar, note, truth, marked: marked[note] }];
    });
  });
}

describe('listening on real takes (W6)', () => {
  it('has takes, each read whole', () => {
    expect(REAL_TAKES.length).toBeGreaterThan(0);
    for (const { file, take } of REAL_TAKES) {
      expect(workoutTakeRecordOf(take)).withContext(file).not.toBeNull();
      expect(take.bars.every(bar => bar.audio === undefined)).withContext(`${file} keeps no audio`).toBeTrue();
    }
  });

  it('names only known limits that are still notes of a take', () => {
    for (const limit of KNOWN_LIMITS) {
      const take = REAL_TAKES.find(each => each.file === limit.file)?.take;
      const bar = take?.bars.find(each => each.bar === limit.bar);
      expect(bar && limit.note < bar.truth.length).withContext(`${limit.file} bar ${limit.bar} note ${limit.note}`).toBeTrue();
    }
  });

  it('catches a note marked otherwise than it was played', () => {
    const { file, take } = REAL_TAKES[0];
    const [first, ...rest] = take.bars;
    const flipped: NoteMark = first.truth[0] === 'wrong' ? 'right' : 'wrong';
    const altered: WorkoutTake = { ...take, bars: [{ ...first, truth: [flipped, ...first.truth.slice(1)] }, ...rest] };
    expect(disagreementsOf(file, altered, KNOWN_LIMITS)).toContain({ bar: first.bar, note: 0, truth: flipped, marked: jasmine.any(String) } as never);
    const limit: KnownLimit = { file, bar: first.bar, note: 0, reason: 'this spec' };
    expect(disagreementsOf(file, altered, [limit]).some(each => each.bar === first.bar && each.note === 0)).toBeFalse();
  });

  for (const { file, take } of REAL_TAKES as readonly RealTake[]) {
    it(`${file}: marks every note as it was played`, () => {
      expect(disagreementsOf(file, take, KNOWN_LIMITS)).toEqual([]);
    });
  }
});
