import { Injectable, inject } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import {
  HearIt,
  LoopChord,
  MODE_WORKOUT_GENERATOR_VERSION,
  ModeWorkout,
  WorkoutExercise,
  WorkoutInputs,
  WorkoutInstrument,
  WorkoutScales
} from '../models/mode-workout.model';
import { hearIt, modeWorkout } from './mode-workout';
import { modeWorkoutDataOf, sameLoopChord } from './mode-workout.data';
import { MusicTheoryService } from './music-theory.service';
import { ProgressionKeyContext } from './progression-key-context';
import {
  DEFAULT_WORKOUT_STATE,
  LoopChordOption,
  WorkoutModeOption,
  WorkoutPageState,
  loopChipsOf,
  loopOptionsOf,
  tonicNamesOf,
  workoutModeOptionsOf,
  workoutTempoOf
} from './workout-page';
import { RunInputs, RunStart } from './workout-runs/workout-run';
import { workoutScalesOf } from './workout-scales';
import { WorkoutTuning, workoutTuningsOf } from './workout-tunings';
import { WorkoutView, exerciseViewOf, hearItViewOf } from './workout-views';

/** Everything the workout page shows, derived from its state. */
export interface WorkoutPage {
  state: WorkoutPageState;
  scales: WorkoutScales;
  tuning: WorkoutTuning;
  tunings: WorkoutTuning[];
  tonicNames: string[];
  /** The loop's chords, for its chips. */
  loop: LoopChordOption[];
  /** The chords a chip can be changed to. */
  loopOptions: LoopChordOption[];
  /** Whether the loop differs from the mode's shipped one. */
  loopEdited: boolean;
  /** The characteristic note's degree label: `'♯4'`. Null when the workout could not be built. */
  characteristic: string | null;
  /** The characteristic note's interval from the tonic, 0-11, for the neck. Null with `characteristic`. */
  characteristicInterval: number | null;
  /** The exercise list; empty when the workout could not be built. */
  exercises: WorkoutExercise[];
  /** What the score draws; null when the workout could not be built. */
  view: WorkoutView | null;
  /** Why the workout could not be built - a tuning no exercise can be fingered on, say. */
  error: string | null;
}

/** The last exercise: run-all stops after it. */
const LAST_EXERCISE = 10;

/**
 * The Mode Workout page's state (design, Part 2): the mode, key, instrument, tuning, tempo and loop chosen, which
 * exercise is on screen and how it plays. Root-provided, so leaving the page and coming back finds the same workout.
 *
 * The generator runs only when its inputs change - choosing an exercise, or how it plays, reuses the workout built.
 */
@Injectable({ providedIn: 'root' })
export class WorkoutService {
  private readonly music = inject(MusicTheoryService);
  private readonly keys = new ProgressionKeyContext(this.music);
  private readonly tuningsByInstrument: Readonly<Record<WorkoutInstrument, WorkoutTuning[]>> = {
    guitar: workoutTuningsOf('guitar', this.music.getInstrumentTunings('guitar')),
    bass: workoutTuningsOf('bass', this.music.getInstrumentTunings('bassGuitar'))
  };
  /** The modes with a workout, for the mode picker. */
  readonly modeOptions: readonly WorkoutModeOption[] = workoutModeOptionsOf(this.keys);

  private state: WorkoutPageState = DEFAULT_WORKOUT_STATE;
  private built: { key: string; workout: ModeWorkout | null; hearIt: HearIt | null; error: string | null } | null = null;
  private readonly pageSubject = new BehaviorSubject<WorkoutPage>(this.pageOf(this.state));

  /** The page, again on every change. */
  readonly page$: Observable<WorkoutPage> = this.pageSubject.asObservable();

  getPage(): WorkoutPage {
    return this.pageSubject.getValue();
  }

  /** Another mode: its shipped loop, in the same key, on the same instrument. */
  setMode(modeId: string): void {
    if (!modeWorkoutDataOf(modeId) || modeId === this.state.modeId) return;
    this.update({ modeId, loop: null });
  }

  setTonic(tonic: number): void {
    if (!Number.isInteger(tonic) || tonic < 0 || tonic > 11) return;
    this.update({ tonic });
  }

  /** Guitar or bass, on the instrument's first tuning: standard. */
  setInstrument(instrument: WorkoutInstrument): void {
    if (instrument === this.state.instrument) return;
    this.update({ instrument, tuningId: this.tuningsByInstrument[instrument][0].id });
  }

  setTuning(tuningId: string): void {
    if (!this.tuningsByInstrument[this.state.instrument].some(tuning => tuning.id === tuningId)) return;
    this.update({ tuningId });
  }

  setTempo(tempo: number): void {
    this.update({ tempo: workoutTempoOf(tempo) });
  }

  /** Puts `chord` at `index` of the loop. */
  setLoopChord(index: number, chord: LoopChord): void {
    const loop = [...this.effectiveLoop()];
    if (index < 0 || index >= loop.length) return;
    loop[index] = { ...chord };
    const shipped = this.shippedLoop();
    const same = loop.every((candidate, at) => sameLoopChord(candidate, shipped[at]));
    this.update({ loop: same ? null : loop });
  }

  /** The mode's shipped loop again. */
  resetLoop(): void {
    this.update({ loop: null });
  }

  /** Puts an exercise, 1-10, or Hear it on screen. */
  select(selection: number | 'hearIt'): void {
    if (selection !== 'hearIt' && !(Number.isInteger(selection) && selection >= 1 && selection <= LAST_EXERCISE)) return;
    this.update({ selection });
  }

  setPlayMode(playMode: WorkoutPageState['playMode']): void {
    this.update({ playMode });
  }

  setMetronome(metronome: boolean): void {
    this.update({ metronome });
  }

  setDisplay(display: WorkoutPageState['display']): void {
    this.update({ display });
  }

  /**
   * Puts a kept run's workout back on screen, on the stage - its mode, key, instrument, tuning, tempo, loop and
   * exercise - so its marks can go back on its tab. False, changing nothing, when the page no longer offers its mode or
   * tuning.
   */
  openRun(inputs: RunInputs, exercise: number): boolean {
    const tunings = this.tuningsByInstrument[inputs.instrument];
    if (!modeWorkoutDataOf(inputs.modeId) || !tunings?.some(tuning => tuning.id === inputs.tuningId)) return false;
    if (!Number.isInteger(exercise) || exercise < 1 || exercise > LAST_EXERCISE) return false;
    this.update({
      modeId: inputs.modeId,
      tonic: inputs.tonic,
      instrument: inputs.instrument,
      tuningId: inputs.tuningId,
      tempo: workoutTempoOf(inputs.tempo),
      loop: inputs.loopEdited ? inputs.loop.map(chord => ({ ...chord })) : null,
      selection: exercise,
      display: 'stage'
    });
    return true;
  }

  /** What a run of the exercise on screen is played with (W5); null for Hear it, or a workout that could not be built. */
  runStart(): RunStart | null {
    const page = this.getPage();
    const { state } = page;
    const exercise = page.exercises.find(candidate => candidate.number === state.selection);
    if (!exercise) return null;
    return {
      inputs: {
        modeId: state.modeId,
        tonic: state.tonic,
        instrument: state.instrument,
        tuningId: page.tuning.id,
        tuningLabel: page.tuning.label,
        tempo: state.tempo,
        loop: this.effectiveLoop().map(chord => ({ ...chord })),
        loopEdited: page.loopEdited,
        generatorVersion: MODE_WORKOUT_GENERATOR_VERSION
      },
      exercise: exercise.number,
      replaces: exercise.replaces
    };
  }

  /**
   * The player reached the end of what is on screen. Running all ten, puts the next exercise on screen and answers
   * true - play it; otherwise, and after the tenth, false.
   */
  advanceAfterFinish(): boolean {
    const { playMode, selection } = this.state;
    if (playMode !== 'all' || selection === 'hearIt' || selection >= LAST_EXERCISE) return false;
    this.update({ selection: selection + 1 });
    return true;
  }

  private update(partial: Partial<WorkoutPageState>): void {
    this.state = { ...this.state, ...partial };
    this.pageSubject.next(this.pageOf(this.state));
  }

  private shippedLoop(): readonly LoopChord[] {
    return modeWorkoutDataOf(this.state.modeId)?.loop ?? [];
  }

  private effectiveLoop(): readonly LoopChord[] {
    return this.state.loop ?? this.shippedLoop();
  }

  private pageOf(state: WorkoutPageState): WorkoutPage {
    const scales = workoutScalesOf(this.keys, state.modeId, state.tonic);
    if (!scales) throw new Error(`No workout for '${state.modeId}'`);
    const tunings = this.tuningsByInstrument[state.instrument];
    const tuning = tunings.find(candidate => candidate.id === state.tuningId) ?? tunings[0];
    const loop = state.loop ?? modeWorkoutDataOf(state.modeId)?.loop ?? [];
    const loopOptions = loopOptionsOf(this.keys, state.modeId, state.tonic);
    const inputs: WorkoutInputs = {
      modeId: state.modeId,
      tonic: state.tonic,
      loop,
      instrument: state.instrument,
      tuning: tuning.tuning,
      tuningLabel: tuning.label,
      tempo: state.tempo
    };
    const built = this.builtFor(inputs, scales);

    let view: WorkoutView | null = null;
    if (state.selection === 'hearIt') view = built.hearIt ? hearItViewOf(built.hearIt) : null;
    else if (built.workout) view = exerciseViewOf(built.workout, state.selection);

    return {
      state,
      scales,
      tuning,
      tunings,
      tonicNames: tonicNamesOf(this.keys, state.modeId),
      loop: loopChipsOf(loopOptions, loop),
      loopOptions,
      loopEdited: state.loop !== null,
      characteristic: built.workout?.characteristic.label ?? null,
      characteristicInterval: built.workout?.characteristic.interval ?? null,
      exercises: built.workout?.exercises ?? [],
      view,
      error: built.error
    };
  }

  /** The workout and Hear it for `inputs`, built once per change of inputs. */
  private builtFor(inputs: WorkoutInputs, scales: WorkoutScales): { workout: ModeWorkout | null; hearIt: HearIt | null; error: string | null } {
    const key = JSON.stringify(inputs);
    if (this.built?.key === key) return this.built;
    let built: { key: string; workout: ModeWorkout | null; hearIt: HearIt | null; error: string | null };
    try {
      built = { key, workout: modeWorkout(inputs, scales), hearIt: hearIt(inputs, scales), error: null };
    } catch (error) {
      built = { key, workout: null, hearIt: null, error: error instanceof Error ? error.message : String(error) };
    }
    this.built = built;
    return built;
  }
}
