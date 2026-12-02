import { ExpectedNote } from './listen-bars';
import { PlayedNote, barVerdictOf, playedNotesOf } from './verdict';

describe('playedNotesOf', () => {
  it("turns Basic Pitch's notes into the notes a verdict lines up: onsets from the bar, the slice's lead taken off", () => {
    const detected = [
      { pitch: 64, onsetSec: 0.6 },
      { pitch: 66, onsetSec: 1.25 }
    ];
    expect(playedNotesOf(detected, 0.6)).toEqual([
      { midi: 64, onsetSec: 0 },
      { midi: 66, onsetSec: jasmine.any(Number) as unknown as number }
    ]);
    expect(playedNotesOf(detected, 0.6)[1].onsetSec).toBeCloseTo(0.65, 9);
  });
});

describe('barVerdictOf', () => {
  // 60 BPM: a four-second bar of quarter notes, each right within 0.35 s.
  const BAR = 4;
  const quarters: ExpectedNote[] = [63, 64, 66, 68].map((midi, index) => ({ midi, onsetSec: index, windowSec: 0.35 }));
  const playedAsWritten = (): PlayedNote[] => quarters.map(note => ({ midi: note.midi, onsetSec: note.onsetSec }));
  // A response between two calls: heard from half a beat before it to half a beat after.
  const bar = { expected: quarters, barSec: BAR, fromSec: -0.5, toSec: 4.5 };

  it('calls a bar played as written all right', () => {
    const verdict = barVerdictOf(bar, playedAsWritten());
    expect(verdict.notes.map(note => note.mark)).toEqual(['right', 'right', 'right', 'right']);
    expect(verdict.accuracy).toBe(1);
    expect(verdict.extras).toBe(0);
    expect(verdict.meanOffsetMs).toBe(0);
  });

  it('calls a right pitch outside its window early or late, and reports by how much', () => {
    const played = playedAsWritten();
    played[1].onsetSec = 1.5;
    played[2].onsetSec = 1.55 + 0.05;
    played[3].onsetSec = 2.8;
    const verdict = barVerdictOf(bar, played);
    expect(verdict.notes.map(note => note.mark)).toEqual(['right', 'late', 'early', 'right']);
    expect(verdict.notes[1].offsetMs).toBe(500);
    expect(verdict.notes[2].offsetMs).toBe(-400);
    expect(verdict.accuracy).toBe(0.5);
    expect(verdict.meanOffsetMs).toBeCloseTo((0 + 500 - 400 - 200) / 4, 6);
  });

  it('calls the wrong note in the right place a wrong pitch', () => {
    const played = playedAsWritten();
    played[2].midi = 65;
    const verdict = barVerdictOf(bar, played);
    expect(verdict.notes[2]).toEqual({ mark: 'wrong', offsetMs: 0, playedMidi: 65 });
    expect(verdict.accuracy).toBe(0.75);
  });

  it('calls a note not played missed, and keeps the rest in step', () => {
    const played = playedAsWritten().filter((_, index) => index !== 1);
    const verdict = barVerdictOf(bar, played);
    expect(verdict.notes.map(note => note.mark)).toEqual(['right', 'missed', 'right', 'right']);
    expect(verdict.extras).toBe(0);
  });

  it('counts a note too many as an extra, apart from the accuracy', () => {
    const played = [...playedAsWritten(), { midi: 61, onsetSec: 1.5 }];
    const verdict = barVerdictOf(bar, played);
    expect(verdict.notes.every(note => note.mark === 'right')).toBeTrue();
    expect(verdict.extras).toBe(1);
    expect(verdict.accuracy).toBe(1);
  });

  it('takes a note an octave out as the right pitch: the detector\'s octave errors are not the player\'s', () => {
    const played = playedAsWritten();
    played[0].midi = 51;
    expect(barVerdictOf(bar, played).notes[0].mark).toBe('right');
  });

  it('calls a wrong note far from where it belonged a miss and an extra, not a wrong pitch', () => {
    const played = playedAsWritten();
    played[3] = { midi: 70, onsetSec: 3.9 };
    const verdict = barVerdictOf(bar, played);
    expect(verdict.notes[3].mark).toBe('missed');
    expect(verdict.extras).toBe(1);
  });

  it("ignores what was played outside the bar's own stretch of time - the next response's first note, say", () => {
    const played = [{ midi: 63, onsetSec: -0.6 }, ...playedAsWritten(), { midi: 63, onsetSec: 3.6 }];
    const verdict = barVerdictOf({ ...bar, toSec: 3.5 }, played);
    expect(verdict.extras).toBe(0);
    expect(verdict.accuracy).toBe(1);
  });

  it('keeps a fast run in order', () => {
    // 100 BPM, twelve sextuplets: 100 ms apart, right within 35 ms.
    const barSec = 2.4;
    const run: ExpectedNote[] = Array.from({ length: 12 }, (_, index) => ({ midi: 60 + (index % 5), onsetSec: index * 0.1, windowSec: 0.035 }));
    const jitter = [0.01, -0.02, 0.015, 0.0, -0.01, 0.02, 0.025, -0.015, 0.0, 0.01, -0.03, 0.02];
    const played = run.map((note, index) => ({ midi: note.midi, onsetSec: note.onsetSec + jitter[index] }));
    const verdict = barVerdictOf({ expected: run, barSec, fromSec: -0.05, toSec: 2.4 }, played);
    expect(verdict.accuracy).toBe(1);
  });

  it('calls a bar with nothing played all missed', () => {
    const verdict = barVerdictOf(bar, []);
    expect(verdict.notes.every(note => note.mark === 'missed')).toBeTrue();
    expect(verdict.accuracy).toBe(0);
    expect(verdict.meanOffsetMs).toBeNull();
  });
});
