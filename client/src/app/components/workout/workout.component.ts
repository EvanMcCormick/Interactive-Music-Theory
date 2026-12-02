import {
  AfterViewInit,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  HostListener,
  OnDestroy,
  OnInit,
  ViewChild,
  inject
} from '@angular/core';
import { Router } from '@angular/router';
import { DecimalPipe } from '@angular/common';
import { Subject, takeUntil } from 'rxjs';
import { LoopChord, WorkoutInstrument } from '../../models/mode-workout.model';
import { ComposerService } from '../../services/composer.service';
import { sameLoopChord } from '../../services/mode-workout.data';
import { WORKOUT_TEMPO_RANGE, WorkoutPageState } from '../../services/workout-page';
import { CalibrationPlan, calibrationPlanOf } from '../../services/workout-listen/calibration-view';
import { ListenBar, listenBarsOf } from '../../services/workout-listen/listen-bars';
import { ListenState, WorkoutListenerService } from '../../services/workout-listen/workout-listener.service';
import { downloadFile } from '../../services/download-file';
import { NoteMark } from '../../services/workout-listen/verdict';
import { NOTE_MARKS, ReviewNote, RunReview, reviewNotesOf, runReviewOf } from '../../services/workout-runs/run-history';
import { ExerciseLadder, onLadder } from '../../services/workout-runs/workout-ladder';
import { RunStart, WorkoutRun, workoutRunOf } from '../../services/workout-runs/workout-run';
import { WorkoutProgress, WorkoutRunsService } from '../../services/workout-runs/workout-runs.service';
import { takeFileNameOf, workoutTakeOf } from '../../services/workout-runs/workout-take';
import { Stage, stageOf, stagePositionOf } from '../../services/workout-stage';
import { WorkoutView } from '../../services/workout-views';
import { NeckDot, neckDotsOf } from '../../services/workout-views';
import { WorkoutPage, WorkoutService } from '../../services/workout.service';
import { WorkoutHistoryComponent } from './workout-history/workout-history.component';
import { WorkoutNeckComponent } from './workout-neck/workout-neck.component';
import { PlayedBeat, WorkoutScoreComponent } from './workout-score/workout-score.component';
import { WorkoutStageComponent } from './workout-stage/workout-stage.component';

const LISTENING_ON: readonly ListenState['status'][] = ['starting', 'needsCalibration', 'calibrating', 'listening'];

/** What calibration asks for in each of its bars (`calibration-view.ts`). */
const CALIBRATION_STEPS: readonly string[] = [
  'Stay quiet: listening to the room.',
  'Stay quiet: a chord plays - does the mic hear it?',
  'Play one note on each click.',
  'Play one note on each click.',
  'Done - working it out.'
];

/** The neck as it is drawn now: its window, the box's dots and the note sounding. */
interface NeckState {
  /** What the dots were drawn for: they are drawn again only when it changes. */
  key: string;
  window: number | null;
  dots: NeckDot[];
  lit: { string: number; fret: number } | null;
}

/**
 * The Mode Workout page, `/workout` (design, Part 2): pick a mode, key, instrument, tuning and tempo; Hear it plays the
 * mode against its comparison; each exercise is played call and response over the loop, its tab coloured and labelled
 * and the neck lighting each note. Space plays and pauses. Open in Composer hands the exercise on screen over as a new
 * composition.
 *
 * Every pass of an exercise is kept as a run (W5): the listener reports it once its verdicts are in, and
 * `WorkoutRunsService` keeps it and derives the history and the tempo ladder shown here.
 *
 * Everything chosen lives in `WorkoutService`. What is held here is only what is on screen this moment: which loop
 * chip's picker is open, whether the player is playing, the neck, and a run under review.
 */
@Component({
  selector: 'app-workout',
  standalone: true,
  imports: [DecimalPipe, WorkoutScoreComponent, WorkoutNeckComponent, WorkoutStageComponent, WorkoutHistoryComponent],
  templateUrl: './workout.component.html',
  styleUrls: ['./workout.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [WorkoutListenerService]
})
export class WorkoutComponent implements OnInit, AfterViewInit, OnDestroy {
  /** By its template name, so a spec's stand-in score is found as the real one is. */
  @ViewChild('score') private score?: WorkoutScoreComponent;

  readonly workout = inject(WorkoutService);
  readonly listener = inject(WorkoutListenerService);
  readonly runs = inject(WorkoutRunsService);
  private readonly composer = inject(ComposerService);
  private readonly router = inject(Router);
  private readonly changes = inject(ChangeDetectorRef);
  private readonly destroy$ = new Subject<void>();

  readonly tempoRange = WORKOUT_TEMPO_RANGE;
  readonly instruments: readonly { id: WorkoutInstrument; name: string }[] = [
    { id: 'guitar', name: 'Guitar' },
    { id: 'bass', name: 'Bass' }
  ];
  readonly displays: readonly { id: WorkoutPageState['display']; name: string }[] = [
    { id: 'stage', name: 'Stage' },
    { id: 'tab', name: 'Tab' },
    { id: 'history', name: 'History' }
  ];
  readonly playModes: readonly { id: WorkoutPageState['playMode']; name: string }[] = [
    { id: 'once', name: 'Once' },
    { id: 'loop', name: 'Loop' },
    { id: 'all', name: 'All ten' }
  ];
  readonly modeGroups = [...new Set(this.workout.modeOptions.map(option => option.group))].map(group => ({
    group,
    modes: this.workout.modeOptions.filter(option => option.group === group)
  }));

  page: WorkoutPage = this.workout.getPage();
  chordNames: string[] = [];
  /** The view as the stage draws it; rebuilt when the view or the loop's names change. */
  stage: Stage | null = null;
  /** The loop chip whose picker is open. */
  editing: number | null = null;
  playing = false;
  neck: NeckState = { key: '', window: null, dots: [], lit: null };
  listen: ListenState = this.listener.snapshot;
  /** While calibrating: what plays instead of the exercise, and which of its steps is on. */
  calibration: CalibrationPlan | null = null;
  calibrationStep = 0;
  /** Listening was asked for and the headphones notice has not been answered. */
  askingHeadphones = false;
  progress: WorkoutProgress = this.runs.snapshot;
  /**
   * A kept run opened on the stage, which of its responses is shown, that response's notes and the one chosen to
   * correct (W6); null when none is.
   */
  review: (RunReview & { bar: number; notes: ReviewNote[]; note: number }) | null = null;
  readonly noteMarks = NOTE_MARKS;
  /**
   * What each exercise listened to was played with, by the bars handed to the listener: a pass is reported once its
   * verdicts are in, by which time the page may be on another exercise.
   */
  private readonly runStarts = new WeakMap<readonly ListenBar[], RunStart>();

  ngOnInit(): void {
    this.workout.page$.pipe(takeUntil(this.destroy$)).subscribe(page => {
      const viewChanged = page.view !== this.page.view;
      const chordNames = page.loop.map(chip => chip.name);
      if (viewChanged || !this.stage || chordNames.join('|') !== this.chordNames.join('|') || page.state.tempo !== this.page.state.tempo) {
        this.stage = page.view ? stageOf(page.view, chordNames) : null;
        const bars = this.stage ? listenBarsOf(this.stage, page.state.tempo) : [];
        const start = this.workout.runStart();
        if (start) this.runStarts.set(bars, start);
        this.listener.listenTo(bars);
        this.review = null;
      }
      this.page = page;
      this.chordNames = chordNames;
      if (viewChanged) this.showNeckAt(null);
      void this.runs.show(page.state.modeId, page.state.instrument);
      this.changes.markForCheck();
    });
    this.listener.passes$.pipe(takeUntil(this.destroy$)).subscribe(pass => {
      const start = this.runStarts.get(pass.bars);
      const run = start ? workoutRunOf(start, pass, crypto.randomUUID()) : null;
      if (run) void this.runs.record(run, { bars: pass.bars, heard: pass.heard });
    });
    this.runs.progress$.pipe(takeUntil(this.destroy$)).subscribe(progress => {
      this.progress = progress;
      this.changes.markForCheck();
    });
    this.listener.state$.pipe(takeUntil(this.destroy$)).subscribe(listen => {
      this.listen = listen;
      this.changes.markForCheck();
    });
    this.showNeckAt(null);
  }

  ngAfterViewInit(): void {
    const clock$ = this.score?.clock$;
    if (!clock$) return;
    this.listener.follow(clock$);
    clock$.pipe(takeUntil(this.destroy$)).subscribe(clock => {
      if (!this.calibration) return;
      const step = stagePositionOf(clock.timeMs, this.calibration.tempo, CALIBRATION_STEPS.length)?.bar ?? 0;
      if (step === this.calibrationStep) return;
      this.calibrationStep = step;
      this.changes.markForCheck();
    });
  }

  ngOnDestroy(): void {
    // The pass being played is kept as the page is left, while the page still hears it.
    this.listener.flushPasses();
    this.destroy$.next();
    this.destroy$.complete();
  }

  /** Space plays and pauses, except while typing in a field or working a control that Space presses. */
  @HostListener('document:keydown.space', ['$event'])
  onSpace(event: Event): void {
    const target = event.target as HTMLElement | null;
    if (target?.closest('input, select, textarea, button, [contenteditable="true"]')) return;
    event.preventDefault();
    this.score?.playPause();
  }

  playPause(): void {
    this.score?.playPause();
  }

  stop(): void {
    this.score?.stop();
  }

  numberOf(event: Event): number {
    return Number((event.target as HTMLInputElement | HTMLSelectElement).value);
  }

  valueOf(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }

  toggleChip(index: number): void {
    this.editing = this.editing === index ? null : index;
  }

  pickChord(chord: LoopChord): void {
    if (this.editing === null) return;
    this.workout.setLoopChord(this.editing, chord);
    this.editing = null;
  }

  isCurrentChord(chord: LoopChord): boolean {
    const chip = this.editing === null ? undefined : this.page.loop[this.editing];
    return chip !== undefined && sameLoopChord(chip.chord, chord);
  }

  /**
   * The exercise on screen, as a new composition (the page's decision): not the whole workout. Asks first when the
   * composer holds unsaved work, as opening a transcription does, and changes nothing when told no.
   */
  openInComposer(): void {
    const doc = this.page.view?.score;
    if (!doc || !this.composer.confirmDiscard('open this exercise')) return;
    this.composer.replaceDocument(structuredClone(doc), { newComposition: true });
    void this.router.navigate(['/composer']);
  }

  onBeatPlayed(played: PlayedBeat | null): void {
    this.showNeckAt(played);
  }

  /** What the score plays: the calibration while it runs, else the exercise on screen. */
  get scoreView(): WorkoutView | null {
    return this.calibration?.view ?? this.page.view;
  }

  readonly calibrationSteps = CALIBRATION_STEPS;

  /** Listen asks about headphones first: the chord track plays through YOUR TURN. */
  toggleListening(): void {
    if (this.listen.status === 'off' || this.listen.status === 'denied' || this.listen.status === 'failed') {
      this.askingHeadphones = true;
    } else {
      this.cancelCalibration();
      this.listener.stop();
    }
  }

  /** True from asking for the mic until listening is turned off - including while it waits for calibration. */
  get listeningOn(): boolean {
    return LISTENING_ON.includes(this.listen.status);
  }

  dismissHeadphones(): void {
    this.askingHeadphones = false;
  }

  startListening(): void {
    this.askingHeadphones = false;
    void this.listener.start(this.listen.deviceId);
  }

  pickDevice(event: Event): void {
    void this.listener.start(this.valueOf(event));
  }

  /** Plays the calibration through the workout's own player, as soon as it is drawn. */
  calibrate(): void {
    const view = this.page.view;
    if (!view || this.calibration) return;
    this.score?.stop();
    this.calibration = calibrationPlanOf(view);
    this.calibrationStep = 0;
    this.listener.beginCalibration(this.calibration);
    this.score?.playOnNextLoad();
    this.changes.markForCheck();
  }

  cancelCalibration(): void {
    if (!this.calibration) return;
    this.score?.stop();
    this.calibration = null;
    this.listener.cancelCalibration();
    this.changes.markForCheck();
  }

  /** Running all ten, the next exercise goes on screen and plays as soon as it is drawn. */
  onFinished(): void {
    if (this.calibration) {
      this.calibration = null;
      void this.listener.finishCalibration();
      this.changes.markForCheck();
      return;
    }
    if (this.workout.advanceAfterFinish()) this.score?.playOnNextLoad();
  }

  onPlayingChange(playing: boolean): void {
    this.playing = playing;
    if (playing) this.review = null;
    this.changes.markForCheck();
  }

  /** The ladder of the exercise on screen; null for Hear it. */
  get ladder(): ExerciseLadder | null {
    const selection = this.page.state.selection;
    return selection === 'hearIt' ? null : (this.progress.ladders[selection] ?? null);
  }

  /** The tempo is between the ladder's steps: a run is kept and scored, but moves no ladder. */
  get offLadder(): boolean {
    return !onLadder(this.page.state.tempo);
  }

  /** The runs of the exercise on screen. */
  get exerciseRuns(): WorkoutRun[] {
    const selection = this.page.state.selection;
    return this.progress.runs.filter(run => run.exercise === selection);
  }

  get historyCaption(): string {
    const exercise = this.page.exercises.find(candidate => candidate.number === this.page.state.selection);
    return exercise ? `Exercise ${exercise.number} · ${exercise.title}` : '';
  }

  /** Puts a kept run's workout back on the stage, with its first response's marks. */
  openRun(run: WorkoutRun): void {
    this.score?.stop();
    if (!this.workout.openRun(run.inputs, run.exercise)) return;
    this.showReview(run, run.attempts[0]?.bar ?? 0, 0);
  }

  reviewBar(bar: number): void {
    if (!this.review) return;
    this.showReview(this.review.run, bar, 0);
  }

  /** Chooses a note of the response under review, to correct. */
  chooseNote(note: number): void {
    if (!this.review) return;
    this.review = { ...this.review, note };
    this.changes.markForCheck();
  }

  /**
   * Marks the chosen note as the player says they played it - or puts it back as heard, with null - and keeps it: the
   * run, and the ladder, are scored by it (W6).
   */
  async correctNote(mark: NoteMark | null): Promise<void> {
    const review = this.review;
    if (!review) return;
    const run = await this.runs.correct(review.run.id, review.bar, review.note, mark);
    if (!run || this.review?.run.id !== run.id) return;
    this.showReview(run, this.review.bar, this.review.note);
  }

  /** The run under review was heard this session, and its audio is still held: it can be saved as takes. */
  get canSaveTakes(): boolean {
    return this.review !== null && this.runs.heardOf(this.review.run.id) !== null;
  }

  /**
   * Downloads the run under review as takes (W6): each response's audio, what listening heard, and its marks as they
   * stand - the truth. So the player corrects first, and the button says so.
   */
  saveTakes(): void {
    const review = this.review;
    const heard = review ? this.runs.heardOf(review.run.id) : null;
    if (!review || !heard) return;
    const device = this.listen.devices.find(each => each.id === this.listen.deviceId)?.label || null;
    const take = workoutTakeOf(review.run, heard, device, new Date());
    downloadFile(new Blob([JSON.stringify(take)], { type: 'application/json' }), takeFileNameOf(take));
  }

  private showReview(run: WorkoutRun, bar: number, note: number): void {
    this.review = { ...runReviewOf(run), bar, notes: reviewNotesOf(run, bar), note };
    this.changes.markForCheck();
  }

  closeReview(): void {
    this.review = null;
    this.changes.markForCheck();
  }

  /** Clearing cannot be undone, so it asks first, and says what goes with it. */
  clearHistory(scope: 'exercise' | 'all'): void {
    const what =
      scope === 'exercise'
        ? `every run of ${this.historyCaption}, and its tempo ladder`
        : `every run of all ten ${this.page.scales.modeName} exercises on ${this.page.state.instrument}, and their tempo ladders`;
    if (!window.confirm(`Clear ${what}? This cannot be undone.`)) return;
    const selection = this.page.state.selection;
    void this.runs.clear(scope === 'all' || selection === 'hearIt' ? null : selection);
  }

  /** The neck at a beat, or - not playing - in the first call's window. */
  private showNeckAt(played: PlayedBeat | null): void {
    const view = this.page.view;
    const bar = played?.bar ?? 1;
    const window = view?.windows[bar] ?? null;
    const note = played ? view?.notes[played.bar]?.[played.beat] : undefined;
    const lit = note ? { string: note.string, fret: note.fret } : null;
    const { state, tuning } = this.page;
    const key = `${state.modeId}|${state.tonic}|${tuning.id}|${window}`;
    const dots = key === this.neck.key ? this.neck.dots : window === null ? [] : neckDotsOf(this.page.scales.mode, state.tonic, tuning.tuning, window);
    this.neck = { key, window, dots, lit };
    this.changes.markForCheck();
  }
}
