import { hearIt, modeWorkout } from './mode-workout';
import { workoutInputsOf, workoutScalesOf } from './mode-workout.spec-helper';
import { beatLengthOf, beatStartsOf, clockTimeOf, stageOf, stagePositionOf, stageProgressOf } from './workout-stage';
import { NOTE_COLOURS, exerciseViewOf, hearItViewOf } from './workout-views';

describe('workout-stage', () => {
  const A = 9;
  const workout = modeWorkout(workoutInputsOf('lydian', A, 'guitar'), workoutScalesOf('lydian', A));
  const chordNames = ['A Maj', 'B Maj', 'A Maj', 'G# min'];

  describe('exercise 1 of A Lydian', () => {
    const stage = stageOf(exerciseViewOf(workout, 1), chordNames);

    it('has a bar for every bar of the view, the lead-in showing the first call', () => {
      expect(stage.bars.length).toBe(17);
      expect(stage.bars[0]).toBe(stage.bars[1]);
      expect(stage.turns[0]).toBeNull();
    });

    it('shows each call during its three responses, numbered 1 to 3', () => {
      expect(stage.turns[1]).toEqual({ label: 'MY TURN', prompt: 'Listen', tone: 'call', attempt: null });
      for (const [bar, attempt] of [[2, 1], [3, 2], [4, 3]]) {
        expect(stage.bars[bar]).toBe(stage.bars[1]);
        expect(stage.turns[bar]).toEqual({ label: 'YOUR TURN', prompt: 'Play it back', tone: 'response', attempt });
      }
      expect(stage.bars[5]).not.toBe(stage.bars[1]);
      expect(stage.turns[6]?.attempt).toBe(1);
    });

    it('names each bar\'s chord from the loop', () => {
      expect(stage.bars[1]?.chord).toBe('A Maj');
      expect(stage.bars[5]?.chord).toBe('B Maj');
      expect(stage.bars[16]?.chord).toBe('G# min');
    });

    it('draws the call\'s notes where they fall in the bar, coloured and labelled', () => {
      const bar = stage.bars[1];
      expect(bar?.notes.map(note => note.at)).toEqual([0, 0.25, 0.5, 0.75]);
      expect(bar?.notes[0]).toEqual({
        at: 0,
        midi: 63,
        string: jasmine.any(Number) as unknown as number,
        fret: jasmine.any(Number) as unknown as number,
        colour: NOTE_COLOURS.characteristic,
        name: 'D♯',
        interval: '♯4',
        mark: '◆',
        pick: 'down'
      });
      expect(bar?.notes[1].mark).toBe('');
      expect(bar?.tuplets).toEqual([]);
    });

    it('shows the next chord\'s call alongside, and nothing after the last', () => {
      expect(stage.next[0]).toBe(stage.bars[5]);
      expect(stage.next[1]).toBe(stage.bars[5]);
      expect(stage.next[4]).toBe(stage.bars[5]);
      expect(stage.next[5]).toBe(stage.bars[9]);
      expect(stage.next[16]).toBeNull();
    });
  });

  describe('the finale', () => {
    const stage = stageOf(exerciseViewOf(workout, 10), chordNames);
    const bar = stage.bars[1];

    it('places sextuplets, eighths and the held quarter at their own values', () => {
      const at = bar?.notes.map(note => note.at) ?? [];
      expect(at.length).toBe(15);
      at.slice(0, 12).forEach((value, index) => expect(value).toBeCloseTo(index / 24, 10));
      expect(at[12]).toBeCloseTo(0.5, 10);
      expect(at[13]).toBeCloseTo(0.625, 10);
      expect(at[14]).toBeCloseTo(0.75, 10);
    });

    it('brackets each beat of sextuplets, and nothing else', () => {
      expect(bar?.tuplets).toEqual([
        { first: 0, last: 5, label: '6' },
        { first: 6, last: 11, label: '6' }
      ]);
    });
  });

  it('brackets triplets in threes', () => {
    const stage = stageOf(exerciseViewOf(workout, 5), chordNames);
    expect(stage.bars[1]?.tuplets.length).toBe(4);
    expect(stage.bars[1]?.tuplets[0]).toEqual({ first: 0, last: 2, label: '3' });
  });

  it('names Hear it\'s bars by what they play, with no attempts', () => {
    const heard = hearIt(workoutInputsOf('lydian', A, 'guitar'), workoutScalesOf('lydian', A));
    const stage = stageOf(hearItViewOf(heard), []);
    expect(stage.bars[1]?.chord).toBe('Ionian (Major), up');
    expect(stage.turns[3]).toEqual({ label: 'Lydian, up', prompt: 'Listen', tone: 'call', attempt: null });
    expect(stage.bars[4]?.notes.length).toBe(8);
  });

  describe('following playback', () => {
    it('finds the bar and how far through it, at the tempo', () => {
      // At 60 BPM a bar of 4/4 is four seconds.
      expect(stagePositionOf(6000, 60, 17)).toEqual({ bar: 1, fraction: 0.5 });
      expect(stagePositionOf(0, 120, 17)).toEqual({ bar: 0, fraction: 0 });
      expect(stagePositionOf(68_000, 60, 17)).toBeNull();
    });

    it('carries the reported time on while playing, and holds it while paused', () => {
      expect(clockTimeOf({ timeMs: 1000, playing: true, stampMs: 5000 }, 5040)).toBe(1040);
      expect(clockTimeOf({ timeMs: 1000, playing: false, stampMs: 5000 }, 5040)).toBe(1000);
      expect(clockTimeOf({ timeMs: 1000, playing: true, stampMs: 5000 }, 4990)).toBe(1000);
    });

    it('measures progress through the whole view', () => {
      expect(stageProgressOf({ bar: 8, fraction: 0.5 }, 17)).toBeCloseTo(0.5, 10);
      expect(stageProgressOf(null, 17)).toBe(0);
    });
  });

  describe('beat lengths', () => {
    it('counts dots and tuplets', () => {
      expect(beatLengthOf({ duration: 4, dots: 0, tuplet: null })).toBe(0.25);
      expect(beatLengthOf({ duration: 4, dots: 1, tuplet: null })).toBe(0.375);
      expect(beatLengthOf({ duration: 8, dots: 0, tuplet: { numerator: 3, denominator: 2 } })).toBeCloseTo(1 / 12, 10);
      expect(beatLengthOf({ duration: 16, dots: 0, tuplet: { numerator: 6, denominator: 4 } })).toBeCloseTo(1 / 24, 10);
    });

    it('starts each beat where the one before ends', () => {
      const quarter = { duration: 4 as const, dots: 0, tuplet: null };
      expect(beatStartsOf([quarter, quarter, quarter])).toEqual([0, 0.25, 0.5]);
    });
  });
});
