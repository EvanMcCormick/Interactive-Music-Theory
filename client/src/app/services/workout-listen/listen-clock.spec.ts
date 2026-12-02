import { SongClock, contextTimeAt, medianOf } from './listen-clock';

describe('SongClock', () => {
  it('maps song time into the mic\'s time by the median offset, so a late report does not move it', () => {
    const clock = new SongClock();
    expect(clock.contextTimeOf(1)).toBeNull();
    // The mic context reads 100.0 s when performance.now() reads 50 000 ms.
    const pair = { contextTime: 100, performanceTime: 50_000 };
    clock.note({ timeMs: 0, playing: true, stampMs: 50_000 }, pair);
    clock.note({ timeMs: 500, playing: true, stampMs: 50_500 }, pair);
    clock.note({ timeMs: 1000, playing: true, stampMs: 51_080 }, pair); // 80 ms late
    expect(clock.contextTimeOf(2)).toBeCloseTo(102, 6);
  });

  it('skips reports while stopped, and forgets on reset', () => {
    const clock = new SongClock();
    const pair = { contextTime: 0, performanceTime: 0 };
    clock.note({ timeMs: 0, playing: false, stampMs: 1000 }, pair);
    expect(clock.offsetSec).toBeNull();
    clock.note({ timeMs: 0, playing: true, stampMs: 1000 }, pair);
    expect(clock.offsetSec).toBe(1);
    clock.reset();
    expect(clock.offsetSec).toBeNull();
  });

  it('reads a context\'s time off a paired timestamp', () => {
    expect(contextTimeAt(1500, { contextTime: 3, performanceTime: 1000 })).toBe(3.5);
    expect(medianOf([3, 1, 2, 10])).toBe(2.5);
  });
});
