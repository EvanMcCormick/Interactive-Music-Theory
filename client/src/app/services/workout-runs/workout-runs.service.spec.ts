import { TestBed } from '@angular/core/testing';
import { firstValueFrom, filter } from 'rxjs';
import { HEARD_RUNS, HeardRun, WORKOUT_RUNS_DB, WorkoutRunsService } from './workout-runs.service';
import { exerciseBarsAt, runInputsOf, scoredRunOf } from './workout-runs.spec-helper';

/**
 * Against a real IndexedDB, under a database name of the spec's own (`WORKOUT_RUNS_DB`), deleted after it, so nothing
 * here touches the history a browser already holds.
 */
describe('WorkoutRunsService', () => {
  let service: WorkoutRunsService;
  let dbName: string;

  beforeEach(() => {
    dbName = `workout-runs-spec-${Math.random().toString(36).slice(2)}`;
    TestBed.configureTestingModule({ providers: [{ provide: WORKOUT_RUNS_DB, useValue: dbName }] });
    service = TestBed.inject(WorkoutRunsService);
  });

  afterEach(async () => {
    TestBed.resetTestingModule();
    await new Promise<void>(resolve => {
      const request = indexedDB.deleteDatabase(dbName);
      request.onsuccess = request.onerror = request.onblocked = () => resolve();
    });
  });

  const bass = runInputsOf({ instrument: 'bass', tuningId: 'standard-4' });

  it('keeps runs, and shows those of one mode on one instrument, oldest first, with their ladders', async () => {
    await service.show('lydian', 'guitar');
    await service.record(scoredRunOf(4, { startedAt: 2, inputs: runInputsOf({ tempo: 90 }) }));
    await service.record(scoredRunOf(4, { startedAt: 1, exercise: 2, inputs: runInputsOf({ tonic: 2 }) }));
    await service.record(scoredRunOf(4, { startedAt: 3, inputs: bass }));
    await service.record(scoredRunOf(4, { startedAt: 4, inputs: runInputsOf({ modeId: 'dorian' }) }));

    expect(service.snapshot.runs.map(run => run.startedAt)).toEqual([1, 2]);
    expect(service.snapshot.ladders[1]).toEqual({ passed: 90, next: 100 });
    expect(service.snapshot.ladders[2]).toEqual({ passed: 100, next: 110 });

    // Read afresh, from the database: keys count together, instruments and modes apart.
    await service.show('lydian', 'bass');
    expect(service.snapshot.runs.map(run => run.startedAt)).toEqual([3]);
    await service.show('lydian', 'guitar');
    expect(service.snapshot.runs.map(run => run.startedAt)).toEqual([1, 2]);
    expect(service.snapshot.loading).toBeFalse();
    expect(service.snapshot.error).toBeNull();
  });

  it('clears one exercise, or all ten, of the mode and instrument shown - and nothing else', async () => {
    await service.show('lydian', 'guitar');
    await service.record(scoredRunOf(4, { startedAt: 1 }));
    await service.record(scoredRunOf(4, { startedAt: 2 }));
    await service.record(scoredRunOf(4, { startedAt: 3, exercise: 2 }));
    await service.record(scoredRunOf(4, { startedAt: 4, inputs: bass }));

    await service.clear(1);
    expect(service.snapshot.runs.map(run => run.startedAt)).toEqual([3]);
    expect(service.snapshot.ladders[1]).toEqual({ passed: null, next: 60 });

    await service.clear(null);
    expect(service.snapshot.runs).toEqual([]);
    await service.show('lydian', 'bass');
    expect(service.snapshot.runs.length).toBe(1);
  });

  it('leaves out a stored record that is not a run', async () => {
    await service.show('lydian', 'guitar');
    await service.record(scoredRunOf(4, { startedAt: 1 }));
    await service.record({ ...scoredRunOf(4, { startedAt: 2 }), ended: 'later' } as never);
    const logged = spyOn(console, 'error');
    await service.show('lydian', 'bass');
    await service.show('lydian', 'guitar');
    expect(service.snapshot.runs.map(run => run.startedAt)).toEqual([1]);
    expect(logged).toHaveBeenCalled();
  });

  it('publishes each change', async () => {
    const shown = firstValueFrom(service.progress$.pipe(filter(progress => progress.runs.length === 1)));
    await service.show('lydian', 'guitar');
    await service.record(scoredRunOf(4));
    expect((await shown).modeId).toBe('lydian');
  });

  describe('corrections and takes (W6)', () => {
    const heardRun = (): HeardRun => ({
      bars: exerciseBarsAt(100),
      heard: { 2: { audio: new Float32Array(4), detected: [], leadSec: 0.6, latencySec: 0.1, backend: 'webgl' } }
    });

    it('keeps a correction, scores the run and the ladder by it, and reads it back', async () => {
      await service.show('lydian', 'guitar');
      const run = scoredRunOf(4, { startedAt: 1 });
      await service.record(run);
      expect(service.snapshot.ladders[1].passed).toBe(100);

      const corrected = await service.correct(run.id, 2, 0, 'wrong');
      await service.correct(run.id, 2, 1, 'missed');
      expect(corrected?.attempts[0].verdict?.notes[0].mark).toBe('wrong');
      expect(service.snapshot.runs[0].attempts[0].verdict?.accuracy).toBe(0.5);
      expect(service.snapshot.ladders[1].passed).toBeNull();

      await service.show('lydian', 'bass');
      await service.show('lydian', 'guitar');
      expect(service.snapshot.runs[0].attempts[0].heardMarks).toEqual(['right', 'right', 'right', 'right']);
      expect(service.snapshot.runs[0].accuracy).toBe(46 / 48);
      expect(await service.correct('no-such-run', 2, 0, 'wrong')).toBeNull();
    });

    it(`holds what was heard in the latest ${HEARD_RUNS} runs heard, and nothing for a run nothing was heard in`, async () => {
      await service.show('lydian', 'guitar');
      const runs = Array.from({ length: HEARD_RUNS + 1 }, (_, index) => scoredRunOf(4, { id: `run-${index}`, startedAt: index }));
      for (const run of runs) await service.record(run, heardRun());
      await service.record(scoredRunOf(4, { id: 'unheard' }), { bars: exerciseBarsAt(100), heard: {} });
      expect(service.heardOf('run-0')).toBeNull();
      expect(service.heardOf(`run-${HEARD_RUNS}`)?.heard[2].backend).toBe('webgl');
      expect(service.heardOf('unheard')).toBeNull();
    });

    it('lets go of what was heard in the runs it clears', async () => {
      await service.show('lydian', 'guitar');
      await service.record(scoredRunOf(4, { id: 'one' }), heardRun());
      await service.record(scoredRunOf(4, { id: 'two', exercise: 2 }), heardRun());
      await service.clear(1);
      expect(service.heardOf('one')).toBeNull();
      expect(service.heardOf('two')).not.toBeNull();
    });
  });
});
