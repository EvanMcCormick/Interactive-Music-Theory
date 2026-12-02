import { DetectedNote } from '../../models/transcription.model';
import { DETECTION_SAMPLE_RATE } from '../note-detector';
import { correctedRunOf } from './workout-run';
import { HeardRun } from './workout-runs.service';
import { exerciseBarsAt, scoredRunOf } from './workout-runs.spec-helper';
import {
  TAKE_FORMAT,
  audioOfPcm16Base64,
  pcm16Base64Of,
  takeFileNameOf,
  workoutTakeOf,
  workoutTakeRecordOf
} from './workout-take';

describe('workoutTakeOf (W6)', () => {
  const note = (pitch: number, onsetSec: number): DetectedNote => ({
    id: `n${onsetSec}`,
    pitch,
    onsetSec,
    offsetSec: onsetSec + 0.31234,
    confidence: 0.81234,
    bendCents: []
  });
  // Heard: the first two responses of the exercise at 100 BPM, bars 2 and 3.
  const heard = (): HeardRun => ({
    bars: exerciseBarsAt(100),
    heard: {
      2: { audio: new Float32Array([0, 0.5, -0.5]), detected: [note(64, 0.6)], leadSec: 0.6, latencySec: 0.1, backend: 'webgl' },
      3: { audio: new Float32Array([0.25]), detected: [], leadSec: 0.6, latencySec: 0.1, backend: 'webgl' }
    }
  });

  it('keeps each response heard: its bar as listened to, what Basic Pitch reported, the marks heard and the truth', () => {
    const run = correctedRunOf(scoredRunOf(4, { id: 'run-a', startedAt: 1_000 }), 2, 3, 'late');
    const take = workoutTakeOf(run, heard(), 'Interface (USB)', new Date(Date.UTC(2026, 11, 2, 9, 14)));

    expect(take.format).toBe(TAKE_FORMAT);
    expect(take.savedAt).toBe('2026-12-02T09:14:00.000Z');
    expect(take.run).toEqual({ id: 'run-a', startedAt: 1_000, exercise: 1, inputs: run.inputs });
    expect(take.device).toBe('Interface (USB)');
    expect(take.sampleRate).toBe(DETECTION_SAMPLE_RATE);
    // Only the bars still heard: the run's other ten responses have no audio held.
    expect(take.bars.map(bar => bar.bar)).toEqual([2, 3]);

    const [first] = take.bars;
    const listened = exerciseBarsAt(100)[0];
    expect(first).toEqual(
      jasmine.objectContaining({
        chordIndex: 0,
        attempt: 1,
        barSec: listened.barSec,
        fromSec: listened.fromSec,
        toSec: listened.toSec,
        expected: listened.expected,
        detected: [[0.6, 64, 0.3123, 0.812]],
        leadSec: 0.6,
        latencySec: 0.1,
        backend: 'webgl',
        heard: ['right', 'right', 'right', 'right'],
        truth: ['right', 'right', 'right', 'late']
      })
    );
    expect(take.bars[1].heard).toEqual(take.bars[1].truth);
    expect(audioOfPcm16Base64(first.audio ?? '')[1]).toBeCloseTo(0.5, 4);
  });

  it('leaves out a response with no verdict', () => {
    const run = scoredRunOf(4);
    run.attempts[0] = { ...run.attempts[0], verdict: null, reason: 'Stopped before the bar ended.' };
    expect(workoutTakeOf(run, heard(), null, new Date()).bars.map(bar => bar.bar)).toEqual([3]);
  });

  it('names its file for the mode, exercise, tempo and when it was played', () => {
    const startedAt = new Date(2026, 11, 2, 9, 4).getTime();
    const take = workoutTakeOf(scoredRunOf(4, { startedAt }), heard(), null, new Date());
    expect(takeFileNameOf(take)).toBe('take-lydian-ex1-100bpm-2026-12-02-0904.json');
  });

  it('writes audio as 16-bit PCM and reads it back, clamped to full scale', () => {
    const audio = Float32Array.from({ length: 70_000 }, (_, index) => Math.sin(index / 7) * 1.2);
    const back = audioOfPcm16Base64(pcm16Base64Of(audio));
    expect(back.length).toBe(audio.length);
    expect(back[1]).toBeCloseTo(Math.sin(1 / 7) * 1.2, 4);
    expect(Math.max(...back.subarray(0, 100))).toBe(1);
  });

  it('reads back a take it wrote, through JSON, and refuses what is not one', () => {
    const take = workoutTakeOf(scoredRunOf(4), heard(), null, new Date());
    expect(workoutTakeRecordOf(JSON.parse(JSON.stringify(take)))).toEqual(take);
    expect(workoutTakeRecordOf({ ...take, version: 2 })).toBeNull();
    expect(workoutTakeRecordOf({ ...take, bars: [{ ...take.bars[0], truth: ['right'] }] })).toBeNull();
    expect(workoutTakeRecordOf({ ...take, bars: [{ ...take.bars[0], detected: [[0.6, 64]] }] })).toBeNull();
    expect(workoutTakeRecordOf('a take')).toBeNull();
  });
});
