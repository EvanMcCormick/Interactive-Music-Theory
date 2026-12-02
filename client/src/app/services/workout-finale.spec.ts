import { NoteValue } from '../models/mode-workout.model';
import { finaleBarOf } from './workout-finale';

describe('finaleBarOf', () => {
  const sextuplet: NoteValue = { duration: 16, tuplet: { numerator: 6, denominator: 4 } };

  it('reads each group into a step per degree, at its value', () => {
    const bar = finaleBarOf('6: 1 2 3 5 4 3 | 6: 5 6 7 8 7 6 | 2: 5 3 | 1: 4');
    expect(bar.steps).toEqual([0, 1, 2, 4, 3, 2, 4, 5, 6, 7, 6, 5, 4, 2, 3]);
    expect(bar.values.slice(0, 12)).toEqual(Array.from({ length: 12 }, () => sextuplet));
    expect(bar.values.slice(12, 14)).toEqual([
      { duration: 8, tuplet: null },
      { duration: 8, tuplet: null }
    ]);
    expect(bar.values[14]).toEqual({ duration: 4, tuplet: null });
  });

  it('runs degrees on through the octaves: 8 is the tonic up, 0 the seventh below, -1 the sixth', () => {
    expect(finaleBarOf('4: 8 9 0 -1 | h: 1 | 1: 15').steps).toEqual([7, 8, -1, -2, 0, 14]);
  });

  it('writes triplets and sixteenths, and holds a half note for two beats', () => {
    const bar = finaleBarOf('3: 1 2 3 | 4: 4 5 6 7 | h: 8');
    expect(bar.values[0]).toEqual({ duration: 8, tuplet: { numerator: 3, denominator: 2 } });
    expect(bar.values[3]).toEqual({ duration: 16, tuplet: null });
    expect(bar.values[7]).toEqual({ duration: 2, tuplet: null });
  });

  it('takes two beats of a value in one group', () => {
    expect(finaleBarOf('6: 1 2 3 4 5 6 7 8 9 8 7 6 | h: 5').steps.length).toBe(13);
  });

  it('gives each note its own tuplet, so writing one cannot move another', () => {
    const bar = finaleBarOf('6: 1 2 3 4 5 6 | 6: 7 8 7 6 5 4 | h: 3');
    expect(bar.values[0].tuplet).not.toBe(bar.values[1].tuplet);
  });

  it('refuses a bar that does not fill 4/4', () => {
    expect(() => finaleBarOf('6: 1 2 3 4 5 6 | h: 1')).toThrowError(/fills 3 beats, not 4/);
    expect(() => finaleBarOf('h: 1 | h: 3 | 1: 5')).toThrowError(/fills 5 beats, not 4/);
  });

  it('refuses a group that does not fill whole beats', () => {
    expect(() => finaleBarOf('6: 1 2 3 4 5 | 1: 1 | h: 3')).toThrowError(/does not fill whole beats/);
    expect(() => finaleBarOf('2: | h: 1 | 1: 3 5')).toThrowError(/does not fill whole beats/);
  });

  it('refuses an unknown value, a missing colon and a degree that is not a number', () => {
    expect(() => finaleBarOf('8: 1 2 | h: 1 | h: 3')).toThrowError(/'8' is not a note value/);
    expect(() => finaleBarOf('h 1 | h: 3')).toThrowError(/is not '<value>: <degrees>'/);
    expect(() => finaleBarOf('1: 1 2 ♯4 5')).toThrowError(/'♯4' is not a degree/);
  });
});
