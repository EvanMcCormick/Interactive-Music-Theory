/**
 * Real takes of the Mode Workout, frozen (W6): what Basic Pitch reported for each response, the marks listening gave,
 * and the marks as the player says they played - the truth. Written by `tools/workout-takes-fixture.cjs` from a folder
 * of saved takes; the audio is the player's and is not in the repository. Do not edit: write it again from the folder.
 *
 * A stand-in, not a real take: W4's synthesized mic in the browser pane, exercise 1 played with three planted mistakes
 * (a wrong note, a skipped one, one 300 ms late), saved while proving W6. Real takes replace it (W6 plan, the takes
 * task).
 *
 * - take-lydian-ex1-100bpm-2026-12-02-1521.json: lydian on guitar, exercise 1 at 100 BPM, 12 responses, 48 notes, 0
 *    corrected; an unnamed mic.
 */
import { WorkoutTake } from '../workout-runs/workout-take';

/** A take, and the file it was saved as. */
export interface RealTake {
  file: string;
  take: WorkoutTake;
}

export const REAL_TAKES: RealTake[] = [
  {
    file: "take-lydian-ex1-100bpm-2026-12-02-1521.json",
    take: {
      format: "mode-workout-take",
      version: 1,
      savedAt: "2026-12-02T20:22:45.469Z",
      run: {
        id: "ba76c2ac-bbf1-4ada-8909-2e50db520d89",
        startedAt: 1796242892279,
        exercise: 1,
        inputs: {
          modeId: "lydian",
          tonic: 9,
          instrument: "guitar",
          tuningId: "standardGuitar-6",
          tuningLabel: "Standard, 6 strings",
          tempo: 100,
          loop: [
            {
              degree: 0,
              alter: 0,
              quality: null,
              extent: 3
            },
            {
              degree: 1,
              alter: 0,
              quality: null,
              extent: 3
            },
            {
              degree: 0,
              alter: 0,
              quality: null,
              extent: 3
            },
            {
              degree: 6,
              alter: 0,
              quality: null,
              extent: 3
            }
          ],
          loopEdited: false,
          generatorVersion: 2
        }
      },
      device: null,
      sampleRate: 22050,
      bars: [
        {
          bar: 2,
          chordIndex: 0,
          attempt: 1,
          barSec: 2.4,
          fromSec: -0.3,
          toSec: 2.0999999999999996,
          expected: [
            {
              midi: 63,
              onsetSec: 0,
              windowSec: 0.21
            },
            {
              midi: 61,
              onsetSec: 0.6,
              windowSec: 0.21
            },
            {
              midi: 63,
              onsetSec: 1.2,
              windowSec: 0.20999999999999994
            },
            {
              midi: 64,
              onsetSec: 1.7999999999999998,
              windowSec: 0.21000000000000002
            }
          ],
          detected: [
            [0.6153, 63, 0.3135, 0.723],
            [1.2074, 62, 0.3251, 0.72],
            [1.8228, 63, 0.3031, 0.726],
            [2.4045, 64, 0.3251, 0.717],
            [3.0083, 63, 0.3483, 0.711]
          ],
          leadSec: 0.6,
          latencySec: 0.08671904761904514,
          backend: "webgl",
          heard: ["right", "wrong", "right", "right"],
          truth: ["right", "wrong", "right", "right"]
        },
        {
          bar: 3,
          chordIndex: 0,
          attempt: 2,
          barSec: 2.4,
          fromSec: -0.30000000000000004,
          toSec: 2.0999999999999996,
          expected: [
            {
              midi: 63,
              onsetSec: 0,
              windowSec: 0.21
            },
            {
              midi: 61,
              onsetSec: 0.6,
              windowSec: 0.21
            },
            {
              midi: 63,
              onsetSec: 1.2,
              windowSec: 0.20999999999999994
            },
            {
              midi: 64,
              onsetSec: 1.7999999999999998,
              windowSec: 0.21000000000000002
            }
          ],
          detected: [
            [0.0116, 64, 0.3251, 0.711],
            [0.6153, 63, 0.3135, 0.722],
            [1.2074, 61, 0.3251, 0.712],
            [2.4045, 64, 0.3251, 0.717],
            [3.0083, 63, 0.3483, 0.711]
          ],
          leadSec: 0.6,
          latencySec: 0.08671904761904514,
          backend: "webgl",
          heard: ["right", "right", "missed", "right"],
          truth: ["right", "right", "missed", "right"]
        },
        {
          bar: 4,
          chordIndex: 0,
          attempt: 3,
          barSec: 2.4,
          fromSec: -0.30000000000000004,
          toSec: 2.6999999999999997,
          expected: [
            {
              midi: 63,
              onsetSec: 0,
              windowSec: 0.21
            },
            {
              midi: 61,
              onsetSec: 0.6,
              windowSec: 0.21
            },
            {
              midi: 63,
              onsetSec: 1.2,
              windowSec: 0.20999999999999994
            },
            {
              midi: 64,
              onsetSec: 1.7999999999999998,
              windowSec: 0.21000000000000002
            }
          ],
          detected: [
            [0.0116, 64, 0.3251, 0.711],
            [0.6153, 63, 0.3135, 0.722],
            [1.2074, 61, 0.3251, 0.712],
            [2.1027, 63, 0.3019, 0.729],
            [2.4045, 64, 0.3135, 0.734]
          ],
          leadSec: 0.6,
          latencySec: 0.08671904761904514,
          backend: "webgl",
          heard: ["right", "right", "late", "right"],
          truth: ["right", "right", "late", "right"]
        },
        {
          bar: 6,
          chordIndex: 1,
          attempt: 1,
          barSec: 2.4,
          fromSec: -0.3,
          toSec: 2.0999999999999996,
          expected: [
            {
              midi: 63,
              onsetSec: 0,
              windowSec: 0.21
            },
            {
              midi: 61,
              onsetSec: 0.6,
              windowSec: 0.21
            },
            {
              midi: 63,
              onsetSec: 1.2,
              windowSec: 0.20999999999999994
            },
            {
              midi: 66,
              onsetSec: 1.7999999999999998,
              windowSec: 0.21000000000000002
            }
          ],
          detected: [
            [0.6153, 63, 0.3135, 0.723],
            [1.2074, 61, 0.3251, 0.713],
            [1.8228, 63, 0.3031, 0.725],
            [2.3813, 66, 0.3367, 0.712],
            [3.0083, 63, 0.3483, 0.71]
          ],
          leadSec: 0.6,
          latencySec: 0.08671904761904514,
          backend: "webgl",
          heard: ["right", "right", "right", "right"],
          truth: ["right", "right", "right", "right"]
        },
        {
          bar: 7,
          chordIndex: 1,
          attempt: 2,
          barSec: 2.4,
          fromSec: -0.30000000000000004,
          toSec: 2.0999999999999996,
          expected: [
            {
              midi: 63,
              onsetSec: 0,
              windowSec: 0.21
            },
            {
              midi: 61,
              onsetSec: 0.6,
              windowSec: 0.21
            },
            {
              midi: 63,
              onsetSec: 1.2,
              windowSec: 0.20999999999999994
            },
            {
              midi: 66,
              onsetSec: 1.7999999999999998,
              windowSec: 0.21000000000000002
            }
          ],
          detected: [
            [0.0116, 66, 0.3135, 0.726],
            [0.6153, 63, 0.3135, 0.721],
            [1.2074, 61, 0.3251, 0.712],
            [1.8228, 63, 0.3031, 0.725],
            [2.3813, 66, 0.3367, 0.712],
            [3.0083, 63, 0.3483, 0.71]
          ],
          leadSec: 0.6,
          latencySec: 0.08671904761904514,
          backend: "webgl",
          heard: ["right", "right", "right", "right"],
          truth: ["right", "right", "right", "right"]
        },
        {
          bar: 8,
          chordIndex: 1,
          attempt: 3,
          barSec: 2.4,
          fromSec: -0.30000000000000004,
          toSec: 2.6999999999999997,
          expected: [
            {
              midi: 63,
              onsetSec: 0,
              windowSec: 0.21
            },
            {
              midi: 61,
              onsetSec: 0.6,
              windowSec: 0.21
            },
            {
              midi: 63,
              onsetSec: 1.2,
              windowSec: 0.20999999999999994
            },
            {
              midi: 66,
              onsetSec: 1.7999999999999998,
              windowSec: 0.21000000000000002
            }
          ],
          detected: [
            [0.0116, 66, 0.3135, 0.726],
            [0.6153, 63, 0.3135, 0.721],
            [1.2074, 61, 0.3251, 0.712],
            [1.8228, 63, 0.3031, 0.725],
            [2.3813, 66, 0.3367, 0.712]
          ],
          leadSec: 0.6,
          latencySec: 0.08671904761904514,
          backend: "webgl",
          heard: ["right", "right", "right", "right"],
          truth: ["right", "right", "right", "right"]
        },
        {
          bar: 10,
          chordIndex: 2,
          attempt: 1,
          barSec: 2.4,
          fromSec: -0.3,
          toSec: 2.0999999999999996,
          expected: [
            {
              midi: 63,
              onsetSec: 0,
              windowSec: 0.21
            },
            {
              midi: 61,
              onsetSec: 0.6,
              windowSec: 0.21
            },
            {
              midi: 63,
              onsetSec: 1.2,
              windowSec: 0.20999999999999994
            },
            {
              midi: 64,
              onsetSec: 1.7999999999999998,
              windowSec: 0.21000000000000002
            }
          ],
          detected: [
            [0.6153, 63, 0.3135, 0.723],
            [1.2074, 61, 0.3251, 0.713],
            [1.8228, 63, 0.3031, 0.726],
            [2.4045, 64, 0.3251, 0.717],
            [3.0083, 63, 0.3483, 0.711]
          ],
          leadSec: 0.6,
          latencySec: 0.08671904761904514,
          backend: "webgl",
          heard: ["right", "right", "right", "right"],
          truth: ["right", "right", "right", "right"]
        },
        {
          bar: 11,
          chordIndex: 2,
          attempt: 2,
          barSec: 2.4,
          fromSec: -0.30000000000000004,
          toSec: 2.0999999999999996,
          expected: [
            {
              midi: 63,
              onsetSec: 0,
              windowSec: 0.21
            },
            {
              midi: 61,
              onsetSec: 0.6,
              windowSec: 0.21
            },
            {
              midi: 63,
              onsetSec: 1.2,
              windowSec: 0.20999999999999994
            },
            {
              midi: 64,
              onsetSec: 1.7999999999999998,
              windowSec: 0.21000000000000002
            }
          ],
          detected: [
            [0.0116, 64, 0.3251, 0.711],
            [0.6153, 63, 0.3135, 0.722],
            [1.2074, 61, 0.3251, 0.713],
            [1.8228, 63, 0.3031, 0.726],
            [2.4045, 64, 0.3251, 0.717],
            [3.0083, 63, 0.3483, 0.711]
          ],
          leadSec: 0.6,
          latencySec: 0.08671904761904514,
          backend: "webgl",
          heard: ["right", "right", "right", "right"],
          truth: ["right", "right", "right", "right"]
        },
        {
          bar: 12,
          chordIndex: 2,
          attempt: 3,
          barSec: 2.4,
          fromSec: -0.30000000000000004,
          toSec: 2.6999999999999997,
          expected: [
            {
              midi: 63,
              onsetSec: 0,
              windowSec: 0.21
            },
            {
              midi: 61,
              onsetSec: 0.6,
              windowSec: 0.21
            },
            {
              midi: 63,
              onsetSec: 1.2,
              windowSec: 0.20999999999999994
            },
            {
              midi: 64,
              onsetSec: 1.7999999999999998,
              windowSec: 0.21000000000000002
            }
          ],
          detected: [
            [0.0116, 64, 0.3251, 0.711],
            [0.6153, 63, 0.3135, 0.722],
            [1.2074, 61, 0.3251, 0.713],
            [1.8228, 63, 0.3031, 0.726],
            [2.4045, 64, 0.3251, 0.717]
          ],
          leadSec: 0.6,
          latencySec: 0.08671904761904514,
          backend: "webgl",
          heard: ["right", "right", "right", "right"],
          truth: ["right", "right", "right", "right"]
        },
        {
          bar: 14,
          chordIndex: 3,
          attempt: 1,
          barSec: 2.4,
          fromSec: -0.3,
          toSec: 2.0999999999999996,
          expected: [
            {
              midi: 63,
              onsetSec: 0,
              windowSec: 0.21
            },
            {
              midi: 61,
              onsetSec: 0.6,
              windowSec: 0.21
            },
            {
              midi: 63,
              onsetSec: 1.2,
              windowSec: 0.20999999999999994
            },
            {
              midi: 59,
              onsetSec: 1.7999999999999998,
              windowSec: 0.21000000000000002
            }
          ],
          detected: [
            [0.6153, 63, 0.3135, 0.723],
            [1.2074, 61, 0.3251, 0.713],
            [1.8112, 63, 0.3148, 0.722],
            [2.4045, 59, 0.3251, 0.714],
            [3.0083, 63, 0.3483, 0.711]
          ],
          leadSec: 0.6,
          latencySec: 0.08671904761904514,
          backend: "webgl",
          heard: ["right", "right", "right", "right"],
          truth: ["right", "right", "right", "right"]
        },
        {
          bar: 15,
          chordIndex: 3,
          attempt: 2,
          barSec: 2.4,
          fromSec: -0.30000000000000004,
          toSec: 2.0999999999999996,
          expected: [
            {
              midi: 63,
              onsetSec: 0,
              windowSec: 0.21
            },
            {
              midi: 61,
              onsetSec: 0.6,
              windowSec: 0.21
            },
            {
              midi: 63,
              onsetSec: 1.2,
              windowSec: 0.20999999999999994
            },
            {
              midi: 59,
              onsetSec: 1.7999999999999998,
              windowSec: 0.21000000000000002
            }
          ],
          detected: [
            [0.0116, 59, 0.3251, 0.709],
            [0.6153, 63, 0.3135, 0.723],
            [1.2074, 61, 0.3251, 0.713],
            [1.8112, 63, 0.3148, 0.722],
            [2.4045, 59, 0.3251, 0.714],
            [3.0083, 63, 0.3483, 0.711]
          ],
          leadSec: 0.6,
          latencySec: 0.08671904761904514,
          backend: "webgl",
          heard: ["right", "right", "right", "right"],
          truth: ["right", "right", "right", "right"]
        },
        {
          bar: 16,
          chordIndex: 3,
          attempt: 3,
          barSec: 2.4,
          fromSec: -0.30000000000000004,
          toSec: 2.6999999999999997,
          expected: [
            {
              midi: 63,
              onsetSec: 0,
              windowSec: 0.21
            },
            {
              midi: 61,
              onsetSec: 0.6,
              windowSec: 0.21
            },
            {
              midi: 63,
              onsetSec: 1.2,
              windowSec: 0.20999999999999994
            },
            {
              midi: 59,
              onsetSec: 1.7999999999999998,
              windowSec: 0.21000000000000002
            }
          ],
          detected: [
            [0.0116, 59, 0.3135, 0.722],
            [0.6037, 63, 0.3251, 0.72],
            [1.2074, 61, 0.3251, 0.715],
            [1.8112, 63, 0.3148, 0.719],
            [2.4045, 59, 0.3251, 0.718]
          ],
          leadSec: 0.6,
          latencySec: 0.08671904761904514,
          backend: "webgl",
          heard: ["right", "right", "right", "right"],
          truth: ["right", "right", "right", "right"]
        }
      ]
    }
  }
];
