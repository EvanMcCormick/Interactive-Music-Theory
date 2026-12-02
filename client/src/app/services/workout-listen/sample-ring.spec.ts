import { SampleRing } from './sample-ring';

describe('SampleRing', () => {
  const ramp = (from: number, length: number): Float32Array => Float32Array.from({ length }, (_, index) => from + index);

  it('slices what it holds by sample number', () => {
    const ring = new SampleRing(10);
    ring.write(ramp(0, 6));
    expect(Array.from(ring.slice(2, 5))).toEqual([2, 3, 4]);
    expect(ring.length).toBe(6);
  });

  it('keeps only the newest, and gives silence for what is gone or not yet recorded', () => {
    const ring = new SampleRing(10);
    ring.write(ramp(0, 8));
    ring.write(ramp(8, 8));
    // Samples 6-15 are held.
    expect(Array.from(ring.slice(4, 9))).toEqual([0, 0, 6, 7, 8]);
    expect(Array.from(ring.slice(14, 18))).toEqual([14, 15, 0, 0]);
  });

  it('takes a write longer than itself', () => {
    const ring = new SampleRing(4);
    ring.write(ramp(0, 10));
    expect(Array.from(ring.slice(6, 10))).toEqual([6, 7, 8, 9]);
  });
});
