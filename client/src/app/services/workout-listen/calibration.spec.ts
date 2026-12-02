import { calibrationOf } from './calibration';
import { TrackedHop } from './pitch-tracker';

describe('calibrationOf', () => {
  const quiet: TrackedHop[] = Array.from({ length: 100 }, (_, index) => ({ timeSec: index / 86, levelDb: -62 + (index % 5), midi: null }));
  const silentChord: TrackedHop[] = quiet.map(hop => ({ ...hop }));
  const clickTimes = Array.from({ length: 8 }, (_, index) => 10 + index * 0.6);
  const answered = (delays: readonly number[]) => delays.map((delay, index) => ({ midi: 64, timeSec: clickTimes[index] + delay }));

  it('measures the round trip as the median of the answers, and the floor over the quiet room', () => {
    const result = calibrationOf({ quiet, chord: silentChord, clickTimes, played: answered([0.12, 0.13, 0.11, 0.12, 0.14, 0.12, 0.1, 0.13]) });
    expect('calibration' in result).toBeTrue();
    if (!('calibration' in result)) return;
    expect(result.calibration.latencySec).toBeCloseTo(0.12, 6);
    expect(result.calibration.floorDb).toBe(-58 + 6);
    expect(result.calibration.bleed).toBeFalse();
  });

  it('hears the chord through the mic as bleed', () => {
    const chord = quiet.map(hop => ({ ...hop, levelDb: -30, midi: 57 }));
    const result = calibrationOf({ quiet, chord, clickTimes, played: answered([0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1]) });
    expect('calibration' in result && result.calibration.bleed).toBeTrue();
  });

  it('asks again when too few clicks are answered, or the answers are all over the place', () => {
    const few = calibrationOf({ quiet, chord: silentChord, clickTimes, played: answered([0.1, 0.1, 0.1]) });
    expect('problem' in few).toBeTrue();
    const scattered = calibrationOf({ quiet, chord: silentChord, clickTimes, played: answered([0.0, 0.3, -0.1, 0.4, 0.05, 0.35, -0.12, 0.2]) });
    expect('problem' in scattered).toBeTrue();
  });
});
