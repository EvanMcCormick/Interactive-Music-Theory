import { Injectable, InjectionToken, NgZone, inject } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import { WorkoutInstrument } from '../../models/mode-workout.model';
import { messageOf } from '../error-message';
import { committed } from '../indexed-db';
import { ListenBar } from '../workout-listen/listen-bars';
import { NoteMark } from '../workout-listen/verdict';
import { HeardBar } from '../workout-listen/workout-listener.service';
import { ExerciseLadder, laddersOf } from './workout-ladder';
import { WorkoutRun, correctedRunOf, workoutRunRecordOf } from './workout-run';

/**
 * The IndexedDB database runs are kept in: `workout-runs`. A token, as `SONG_LIBRARY_DB` is, so each spec opens a
 * database of its own and deletes it after, rather than share - or clear - the history a browser already holds.
 */
export const WORKOUT_RUNS_DB = new InjectionToken<string>('WORKOUT_RUNS_DB', {
  providedIn: 'root',
  factory: () => 'workout-runs'
});

const DB_VERSION = 1;
const STORE_NAME = 'runs';
/** Runs by mode, instrument and exercise: progress is per mode, exercise and instrument, not per key (design Part 4). */
const BY_PROGRESS = 'progress';
const PROGRESS_KEY_PATH = ['inputs.modeId', 'inputs.instrument', 'exercise'];
const EXERCISES = 10;

const ABANDONED = 'The browser abandoned the change.';
const ABANDONED_READ = 'The browser abandoned the read.';

/** The history and ladders of the mode and instrument on screen. */
export interface WorkoutProgress {
  modeId: string | null;
  instrument: WorkoutInstrument | null;
  /** Every run kept for them, oldest first. */
  runs: WorkoutRun[];
  /** By exercise, 1-10. */
  ladders: Record<number, ExerciseLadder>;
  loading: boolean;
  /** Why the history could not be read or written, as the page shows it; null when it could. */
  error: string | null;
}

/** What listening heard in a run (W6): the bars it listened to, and each response judged, by view bar. */
export interface HeardRun {
  bars: ListenBar[];
  heard: Record<number, HeardBar>;
}

/**
 * How many runs' audio is held for Save takes: the latest listened. A run's audio is a few megabytes - a bar and two
 * beats per response, at 22.05 kHz - and is held in memory only, never stored: a take is saved while it is fresh.
 */
export const HEARD_RUNS = 5;

const NOTHING: WorkoutProgress = { modeId: null, instrument: null, runs: [], ladders: laddersOf([]), loading: false, error: null };

/**
 * Every run of the workout (W5, design Part 4), kept in IndexedDB, and the history and ladders of the mode and
 * instrument on screen derived from them.
 *
 * Built as the song library is: one database promise, let go on a `versionchange`, and every write settled on its
 * commit (`committed`), never on its request. Records are checked on the way out (`workoutRunRecordOf`); one that
 * fails is left out and logged - a run is a line of history, not work the user would lose.
 *
 * Nothing here throws at the page: a failure is put in `progress$`'s `error`, and the workout plays on.
 *
 * **Corrections and takes (W6):** `correct` keeps the player's mark for a note, and the run is scored by it. What
 * listening heard in the latest `HEARD_RUNS` runs is held in memory, until the app is reloaded, for Save takes.
 */
@Injectable({ providedIn: 'root' })
export class WorkoutRunsService {
  private readonly dbName: string = inject(WORKOUT_RUNS_DB);
  private readonly ngZone = inject(NgZone);
  private readonly progressSubject = new BehaviorSubject<WorkoutProgress>(NOTHING);
  private readyPromise: Promise<IDBDatabase> | null = null;
  /** The newest read started, so an older one finishing after it cannot replace its result. */
  private reads = 0;
  /** What listening heard, by run id, oldest first: at most `HEARD_RUNS`. */
  private readonly heardRuns = new Map<string, HeardRun>();

  readonly progress$: Observable<WorkoutProgress> = this.progressSubject.asObservable();

  get snapshot(): WorkoutProgress {
    return this.progressSubject.value;
  }

  /** Reads the history of `modeId` on `instrument`, unless it is the one shown already. */
  async show(modeId: string, instrument: WorkoutInstrument): Promise<void> {
    const shown = this.snapshot;
    if (shown.modeId === modeId && shown.instrument === instrument) return;
    await this.read(modeId, instrument);
  }

  /** What listening heard in a run, while it is one of the latest `HEARD_RUNS` heard; null after, or if nothing was. */
  heardOf(runId: string): HeardRun | null {
    return this.heardRuns.get(runId) ?? null;
  }

  /**
   * Keeps `run`, and adds it to the history shown when it is of the same mode and instrument. What listening heard in
   * it, if anything, is held for Save takes.
   */
  async record(run: WorkoutRun, heard: HeardRun | null = null): Promise<void> {
    if (heard && Object.keys(heard.heard).length > 0) {
      this.heardRuns.set(run.id, heard);
      for (const id of this.heardRuns.keys()) {
        if (this.heardRuns.size <= HEARD_RUNS) break;
        this.heardRuns.delete(id);
      }
    }
    try {
      const transaction = (await this.database()).transaction(STORE_NAME, 'readwrite');
      transaction.objectStore(STORE_NAME).add(run);
      await committed(transaction, ABANDONED);
    } catch (error) {
      this.publish({ ...this.snapshot, error: `This run could not be kept: ${messageOf(error)}` });
      return;
    }
    const shown = this.snapshot;
    if (shown.modeId !== run.inputs.modeId || shown.instrument !== run.inputs.instrument) return;
    const runs = [...shown.runs, run].sort((a, b) => a.startedAt - b.startedAt);
    this.publish({ ...shown, runs, ladders: laddersOf(runs, EXERCISES), error: null });
  }

  /**
   * Marks note `note` of the response at view bar `bar` of a run shown `mark` - or puts it back as heard, with null -
   * and keeps the run scored by it (W6). The ladder follows. Returns the run as it now is; null when it is not shown,
   * or could not be kept.
   */
  async correct(runId: string, bar: number, note: number, mark: NoteMark | null): Promise<WorkoutRun | null> {
    const shown = this.snapshot;
    const run = shown.runs.find(each => each.id === runId);
    if (!run) return null;
    const corrected = correctedRunOf(run, bar, note, mark);
    try {
      const transaction = (await this.database()).transaction(STORE_NAME, 'readwrite');
      transaction.objectStore(STORE_NAME).put(corrected);
      await committed(transaction, ABANDONED);
    } catch (error) {
      this.publish({ ...this.snapshot, error: `The correction could not be kept: ${messageOf(error)}` });
      return null;
    }
    const now = this.snapshot;
    const runs = now.runs.map(each => (each.id === runId ? corrected : each));
    this.publish({ ...now, runs, ladders: laddersOf(runs, EXERCISES), error: null });
    return corrected;
  }

  /**
   * Deletes the history of one exercise of the mode and instrument shown - or of all ten, with `exercise` null - and
   * with it their ladders. Cannot be undone: the page asks first.
   */
  async clear(exercise: number | null): Promise<void> {
    const { modeId, instrument } = this.snapshot;
    if (modeId === null || instrument === null) return;
    const range =
      exercise === null
        ? IDBKeyRange.bound([modeId, instrument, 1], [modeId, instrument, EXERCISES])
        : IDBKeyRange.only([modeId, instrument, exercise]);
    try {
      const transaction = (await this.database()).transaction(STORE_NAME, 'readwrite');
      const cursor = transaction.objectStore(STORE_NAME).index(BY_PROGRESS).openKeyCursor(range);
      const store = transaction.objectStore(STORE_NAME);
      cursor.onsuccess = () => {
        const at = cursor.result;
        if (!at) return;
        store.delete(at.primaryKey);
        at.continue();
      };
      await committed(transaction, ABANDONED);
    } catch (error) {
      this.publish({ ...this.snapshot, error: `The history could not be cleared: ${messageOf(error)}` });
      return;
    }
    const cleared = this.snapshot.runs.filter(run => exercise === null || run.exercise === exercise);
    cleared.forEach(run => this.heardRuns.delete(run.id));
    await this.read(modeId, instrument);
  }

  private async read(modeId: string, instrument: WorkoutInstrument): Promise<void> {
    const ticket = ++this.reads;
    this.publish({ ...NOTHING, modeId, instrument, loading: true });
    const runs: WorkoutRun[] = [];
    let error: string | null = null;
    try {
      const transaction = (await this.database()).transaction(STORE_NAME, 'readonly');
      const range = IDBKeyRange.bound([modeId, instrument, 1], [modeId, instrument, EXERCISES]);
      const request = transaction.objectStore(STORE_NAME).index(BY_PROGRESS).getAll(range);
      request.onsuccess = () => {
        for (const value of request.result) {
          const run = workoutRunRecordOf(value);
          if (run) runs.push(run);
          else console.error('A stored workout run could not be read, and is left out:', value);
        }
      };
      await committed(transaction, ABANDONED_READ);
    } catch (failure) {
      error = `The history could not be read: ${messageOf(failure)}`;
    }
    if (ticket !== this.reads) return;
    runs.sort((a, b) => a.startedAt - b.startedAt);
    this.publish({ modeId, instrument, runs, ladders: laddersOf(runs, EXERCISES), loading: false, error });
  }

  /** IndexedDB's callbacks run outside Angular's zone. */
  private publish(progress: WorkoutProgress): void {
    this.ngZone.run(() => this.progressSubject.next(progress));
  }

  /** Opens the database once; a failed open, or a connection let go, is opened again by the next call. */
  private database(): Promise<IDBDatabase> {
    if (this.readyPromise) return this.readyPromise;

    const opening = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(this.dbName, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' }).createIndex(BY_PROGRESS, PROGRESS_KEY_PATH);
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        const letGo = (): void => {
          if (this.readyPromise === opening) this.readyPromise = null;
        };
        // A delete, or another tab's upgrade, waits for every connection to close: this one must not hold it up.
        db.onversionchange = () => {
          db.close();
          letGo();
        };
        db.onclose = letGo;
        resolve(db);
      };
      request.onerror = () => {
        if (this.readyPromise === opening) this.readyPromise = null;
        reject(request.error ?? new Error('The browser refused to open it.'));
      };
    });

    this.readyPromise = opening;
    return opening;
  }
}
