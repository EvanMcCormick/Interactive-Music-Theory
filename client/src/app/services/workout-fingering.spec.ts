import { STANDARD_GUITAR_TUNING } from '../models/composer.model';
import { WINDOW_SPAN, exerciseFingeringOf } from './workout-fingering';

describe('workout-fingering', () => {
  const guitar = STANDARD_GUITAR_TUNING;

  it('plays open-position notes in the open position', () => {
    // E4 F4 G4: the top string, frets 0, 1, 3.
    expect(exerciseFingeringOf(guitar, [[64, 65, 67]], false)).toEqual([
      {
        window: 0,
        positions: [
          { string: 1, fret: 0 },
          { string: 1, fret: 1 },
          { string: 1, fret: 3 }
        ]
      }
    ]);
  });

  it('answers null for a note no window reaches', () => {
    expect(exerciseFingeringOf(guitar, [[64 + 25]], false)).toBeNull();
  });

  it('keeps every note of a bar inside one five-fret window', () => {
    const bars = exerciseFingeringOf(guitar, [[57, 60, 62, 64, 67, 69, 72]], false);
    expect(bars).not.toBeNull();
    for (const bar of bars ?? []) {
      for (const position of bar.positions) {
        expect(position.fret).toBeGreaterThanOrEqual(bar.window);
        expect(position.fret).toBeLessThanOrEqual(bar.window + WINDOW_SPAN);
      }
    }
  });

  it('sweeps one note per string: up a string as the pitch climbs, down as it falls', () => {
    // A3 C4 E4 G4 E4 C4: an Am7 shape.
    const midis = [57, 60, 64, 67, 64, 60];
    const bars = exerciseFingeringOf(guitar, [midis], true);
    expect(bars).not.toBeNull();
    const strings = (bars ?? [])[0].positions.map(position => position.string);
    for (let index = 1; index < midis.length; index++) {
      expect(strings[index]).toBe(strings[index - 1] - Math.sign(midis[index] - midis[index - 1]));
    }
  });

  it('stays in one position across bars that fit it', () => {
    const bar = [62, 64, 66, 67];
    const bars = exerciseFingeringOf(guitar, [bar, bar, bar, bar], false) ?? [];
    expect(new Set(bars.map(fingered => fingered.window)).size).toBe(1);
  });

  it('fingers the same notes the same way every time', () => {
    const bars = [[57, 60, 64, 67], [59, 62, 65, 69]];
    expect(exerciseFingeringOf(guitar, bars, false)).toEqual(exerciseFingeringOf(guitar, bars, false));
  });
});
