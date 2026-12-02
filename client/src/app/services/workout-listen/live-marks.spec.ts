import { liveMarksAfter, liveMarksOf } from './live-marks';

describe('liveMarksAfter', () => {
  const expected = [63, 64, 66, 68].map((midi, index) => ({ midi, onsetSec: index, windowSec: 0.35 }));

  it('lights the expected next note green for a hit and red for a wrong pitch, in order', () => {
    let marks = liveMarksOf(4);
    marks = liveMarksAfter(marks, expected, { midi: 63 });
    marks = liveMarksAfter(marks, expected, { midi: 65 });
    marks = liveMarksAfter(marks, expected, { midi: 78 });
    expect(marks.marks).toEqual(['hit', 'wrong', 'hit', null]);
    expect(marks.next).toBe(3);
  });

  it('takes a note from elsewhere in the call as the tracker catching a neighbour, not a wrong note', () => {
    // 68 is the call's fourth note: three ahead of the first, out of reach.
    const marks = liveMarksOf(4);
    expect(liveMarksAfter(marks, expected, { midi: 68 })).toBe(marks);
  });

  it('takes the note just lit, heard again, as it ringing on', () => {
    let marks = liveMarksAfter(liveMarksOf(4), expected, { midi: 63 });
    marks = liveMarksAfter(marks, expected, { midi: 63 });
    expect(marks.marks).toEqual(['hit', null, null, null]);
    expect(marks.next).toBe(1);
  });

  it('catches up when the tracker missed a note in a fast run, leaving the missed one unlit', () => {
    let marks = liveMarksAfter(liveMarksOf(4), expected, { midi: 63 });
    marks = liveMarksAfter(marks, expected, { midi: 66 });
    expect(marks.marks).toEqual(['hit', null, 'hit', null]);
    expect(marks.next).toBe(3);
  });

  it('takes no notice of notes after the last', () => {
    const marks = liveMarksAfter(liveMarksOf(1), expected.slice(0, 1), { midi: 63 });
    expect(liveMarksAfter(marks, expected.slice(0, 1), { midi: 70 })).toBe(marks);
  });
});
