import { Component, EventEmitter, Input, Output } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BehaviorSubject, filter, firstValueFrom } from 'rxjs';
import { Router, provideRouter } from '@angular/router';
import { ComposerService } from '../../services/composer.service';
import { WorkoutListenerService } from '../../services/workout-listen/workout-listener.service';
import { WORKOUT_RUNS_DB, WorkoutRunsService } from '../../services/workout-runs/workout-runs.service';
import { exerciseBarsAt, runInputsOf, scoredRunOf } from '../../services/workout-runs/workout-runs.spec-helper';
import { WorkoutTake } from '../../services/workout-runs/workout-take';
import { PlaybackClock } from '../../services/workout-stage';
import { WorkoutView } from '../../services/workout-views';
import { WorkoutService } from '../../services/workout.service';
import { WorkoutComponent } from './workout.component';
import { PlayedBeat, WorkoutScoreComponent } from './workout-score/workout-score.component';
import { WorkoutStageComponent } from './workout-stage/workout-stage.component';

/** The score without alphaTab: it counts what the page asks of it. */
@Component({ selector: 'app-workout-score', standalone: true, template: '' })
class StubScoreComponent {
  @Input() view: WorkoutView | null = null;
  @Input() chordNames: readonly string[] = [];
  @Input() looping = false;
  @Input() metronome = false;
  @Input() offstage = false;
  @Output() readonly beatPlayed = new EventEmitter<PlayedBeat | null>();
  @Output() readonly finished = new EventEmitter<void>();
  @Output() readonly playingChange = new EventEmitter<boolean>();
  readonly clock$ = new BehaviorSubject<PlaybackClock>({ timeMs: 0, playing: false, stampMs: 0 });
  playPauses = 0;
  playOnLoads = 0;

  playPause(): void {
    this.playPauses++;
  }

  stop(): void {}

  playOnNextLoad(): void {
    this.playOnLoads++;
  }
}

describe('WorkoutComponent', () => {
  let fixture: ComponentFixture<WorkoutComponent>;
  let workout: WorkoutService;
  let score: StubScoreComponent;
  /** The runs are kept in a database of the spec's own, deleted after it. */
  let dbName: string;

  beforeEach(async () => {
    dbName = `workout-page-spec-${Math.random().toString(36).slice(2)}`;
    await TestBed.configureTestingModule({
      imports: [WorkoutComponent],
      providers: [provideRouter([]), { provide: WORKOUT_RUNS_DB, useValue: dbName }]
    })
      .overrideComponent(WorkoutComponent, { remove: { imports: [WorkoutScoreComponent] }, add: { imports: [StubScoreComponent] } })
      .compileComponents();
    workout = TestBed.inject(WorkoutService);
    fixture = TestBed.createComponent(WorkoutComponent);
    fixture.detectChanges();
    score = fixture.debugElement.query(debug => debug.componentInstance instanceof StubScoreComponent).componentInstance;
  });

  afterEach(async () => {
    fixture.destroy();
    TestBed.resetTestingModule();
    await new Promise<void>(resolve => {
      const request = indexedDB.deleteDatabase(dbName);
      request.onsuccess = request.onerror = request.onblocked = () => resolve();
    });
  });

  function press(target: EventTarget): KeyboardEvent {
    const event = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true });
    target.dispatchEvent(event);
    return event;
  }

  it('hands the score the exercise on screen and how it plays', () => {
    expect(score.view).toBe(workout.getPage().view);
    expect(score.chordNames).toEqual(workout.getPage().loop.map(chip => chip.name));
    workout.setPlayMode('loop');
    fixture.detectChanges();
    expect(score.looping).toBeTrue();
  });

  it('plays and pauses on Space, but not while a control has it', () => {
    const event = press(document.body);
    expect(score.playPauses).toBe(1);
    expect(event.defaultPrevented).toBeTrue();
    press(fixture.nativeElement.querySelector('input.tempo'));
    press(fixture.nativeElement.querySelector('select'));
    expect(score.playPauses).toBe(1);
  });

  it('runs on to the next exercise and plays it, only when running all ten', () => {
    score.finished.emit();
    expect(score.playOnLoads).toBe(0);
    expect(workout.getPage().state.selection).toBe(1);
    workout.setPlayMode('all');
    score.finished.emit();
    expect(score.playOnLoads).toBe(1);
    expect(workout.getPage().state.selection).toBe(2);
  });

  it('lights the note being played on the neck, in its window', () => {
    const view = workout.getPage().view;
    const note = view?.notes[1]?.[2];
    score.beatPlayed.emit({ bar: 1, beat: 2 });
    expect(fixture.componentInstance.neck.lit).toEqual({ string: note?.string ?? -1, fret: note?.fret ?? -1 });
    expect(fixture.componentInstance.neck.window).toBe(view?.windows[1] ?? -1);
    score.beatPlayed.emit(null);
    expect(fixture.componentInstance.neck.lit).toBeNull();
  });

  it('changes a loop chord from its chip picker', () => {
    fixture.componentInstance.toggleChip(1);
    fixture.componentInstance.pickChord(workout.getPage().loopOptions[8].chord);
    expect(workout.getPage().loop[1].numeral).toBe('II7');
    expect(fixture.componentInstance.editing).toBeNull();
  });

  it('opens the exercise on screen in the composer as a new composition, and only if told yes', () => {
    const composer = TestBed.inject(ComposerService);
    const router = TestBed.inject(Router);
    const navigate = spyOn(router, 'navigate').and.resolveTo(true);
    const confirm = spyOn(composer, 'confirmDiscard').and.returnValue(false);
    const replace = spyOn(composer, 'replaceDocument');
    fixture.componentInstance.openInComposer();
    expect(replace).not.toHaveBeenCalled();

    confirm.and.returnValue(true);
    fixture.componentInstance.openInComposer();
    expect(replace).toHaveBeenCalledWith(workout.getPage().view?.score ?? jasmine.anything(), { newComposition: true });
    expect(replace.calls.mostRecent().args[0].masterBars.length).toBe(17);
    expect(navigate).toHaveBeenCalledWith(['/composer']);
  });

  describe('the stage and listening', () => {
    let listener: WorkoutListenerService;

    beforeEach(() => {
      listener = fixture.debugElement.injector.get(WorkoutListenerService);
    });

    it('draws the stage, with the score playing offstage, and the tab on asking', () => {
      expect(fixture.nativeElement.querySelector('app-workout-stage')).not.toBeNull();
      expect(score.offstage).toBeTrue();
      workout.setDisplay('tab');
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('app-workout-stage')).toBeNull();
      expect(score.offstage).toBeFalse();
    });

    it('asks about headphones before it asks for the mic, and Not now leaves it off', () => {
      const start = spyOn(listener, 'start').and.resolveTo();
      fixture.componentInstance.toggleListening();
      expect(fixture.componentInstance.askingHeadphones).toBeTrue();
      expect(start).not.toHaveBeenCalled();
      fixture.componentInstance.dismissHeadphones();
      expect(start).not.toHaveBeenCalled();

      fixture.componentInstance.toggleListening();
      fixture.componentInstance.startListening();
      expect(start).toHaveBeenCalledTimes(1);
      expect(fixture.componentInstance.askingHeadphones).toBeFalse();
    });

    it('listens for the responses of the exercise on screen', () => {
      const listenTo = spyOn(listener, 'listenTo');
      workout.select(2);
      expect(listenTo).toHaveBeenCalledTimes(1);
      expect(listenTo.calls.mostRecent().args[0].length).toBe(12);
      workout.select('hearIt');
      expect(listenTo.calls.mostRecent().args[0]).toEqual([]);
    });

    it('keeps each pass of the exercise as a run - practised, with listening off', () => {
      const runs = TestBed.inject(WorkoutRunsService);
      const record = spyOn(runs, 'record').and.resolveTo();
      // 60 BPM: the first response, bar 2, begins at 8 s. Played into it, then stopped - which puts the player back.
      score.clock$.next({ timeMs: 0, playing: true, stampMs: performance.now() });
      score.clock$.next({ timeMs: 9_000, playing: true, stampMs: performance.now() });
      score.clock$.next({ timeMs: 0, playing: true, stampMs: performance.now() });
      score.clock$.next({ timeMs: 0, playing: false, stampMs: performance.now() });
      expect(record).toHaveBeenCalledTimes(1);
      expect(record.calls.mostRecent().args[0]).toEqual(
        jasmine.objectContaining({ exercise: 1, listened: false, ended: 'stopped', responsesBegun: 1, accuracy: null })
      );
      expect(record.calls.mostRecent().args[0].inputs).toEqual(jasmine.objectContaining({ modeId: 'lydian', tonic: 9, tempo: 60 }));
      // With what was heard - nothing, here - held for Save takes (W6).
      expect(record.calls.mostRecent().args[1]).toEqual({ bars: jasmine.any(Array) as never, heard: {} });
    });

    it('plays the calibration through the score in place of the exercise, and hands back when it ends', () => {
      const begin = spyOn(listener, 'beginCalibration');
      const finish = spyOn(listener, 'finishCalibration').and.resolveTo();
      fixture.componentInstance.calibrate();
      fixture.detectChanges();
      expect(begin).toHaveBeenCalledTimes(1);
      expect(score.view).toBe(fixture.componentInstance.calibration?.view ?? null);
      expect(score.view?.score.masterBars.length).toBe(5);
      expect(score.offstage).toBeTrue();
      expect(score.playOnLoads).toBe(1);

      score.finished.emit();
      fixture.detectChanges();
      expect(finish).toHaveBeenCalledTimes(1);
      expect(score.view).toBe(workout.getPage().view);
      // The calibration's end is not the exercise's: running all ten does not move on.
      expect(workout.getPage().state.selection).toBe(1);
    });
  });

  describe('history and the tempo ladder (W5)', () => {
    let runs: WorkoutRunsService;

    beforeEach(async () => {
      runs = TestBed.inject(WorkoutRunsService);
      await firstValueFrom(runs.progress$.pipe(filter(progress => progress.modeId === 'lydian' && !progress.loading)));
    });

    const stage = (): WorkoutStageComponent =>
      fixture.debugElement.query(debug => debug.componentInstance instanceof WorkoutStageComponent).componentInstance;

    it('marks the step each exercise has passed, and offers the next - setting the tempo only when asked', async () => {
      await runs.record(scoredRunOf(4, { inputs: runInputsOf({ tempo: 60 }) }));
      fixture.detectChanges();
      const element: HTMLElement = fixture.nativeElement;
      expect(element.querySelector('.exercises .passed')?.textContent?.trim()).toBe('✓60');
      const ladder = element.querySelector<HTMLButtonElement>('button.ladder');
      expect(ladder?.textContent?.trim()).toBe('Ladder ♩ 70');
      expect(workout.getPage().state.tempo).toBe(60);
      ladder?.click();
      expect(workout.getPage().state.tempo).toBe(70);
    });

    it('says when the tempo is between the ladder\'s steps', () => {
      workout.setTempo(95);
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.off-ladder')).not.toBeNull();
    });

    it("shows the exercise's history in place of the stage, with the score still offstage", () => {
      workout.setDisplay('history');
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('app-workout-history')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('app-workout-stage')).toBeNull();
      expect(score.offstage).toBeTrue();
    });

    it('opens a kept run on the stage with its marks, response by response, until Play', () => {
      workout.setDisplay('history');
      const run = scoredRunOf(3, { exercise: 3, inputs: runInputsOf({ tonic: 2, tempo: 80 }) });
      fixture.componentInstance.openRun(run);
      fixture.detectChanges();
      expect(workout.getPage().state).toEqual(jasmine.objectContaining({ tonic: 2, tempo: 80, selection: 3, display: 'stage' }));
      expect(stage().showBar).toBe(2);
      expect(stage().listening).toBeTrue();
      expect(stage().verdicts[16]).toEqual({ state: 'done', verdict: run.attempts[11].verdict ?? jasmine.anything() });

      fixture.componentInstance.reviewBar(7);
      fixture.detectChanges();
      expect(stage().showBar).toBe(7);

      score.playingChange.emit(true);
      fixture.detectChanges();
      expect(fixture.componentInstance.review).toBeNull();
      expect(stage().showBar).toBeNull();
    });

    it('asks before clearing, says it cannot be undone, and clears nothing when told no', () => {
      const confirm = spyOn(window, 'confirm').and.returnValue(false);
      const clear = spyOn(runs, 'clear').and.resolveTo();
      workout.select(2);
      fixture.componentInstance.clearHistory('exercise');
      expect(confirm.calls.mostRecent().args[0]).toContain('cannot be undone');
      expect(clear).not.toHaveBeenCalled();
      confirm.and.returnValue(true);
      fixture.componentInstance.clearHistory('exercise');
      expect(clear).toHaveBeenCalledWith(2);
      fixture.componentInstance.clearHistory('all');
      expect(clear).toHaveBeenCalledWith(null);
    });
  });

  describe('correcting what was heard, and saving takes (W6)', () => {
    let runs: WorkoutRunsService;

    beforeEach(async () => {
      runs = TestBed.inject(WorkoutRunsService);
      await firstValueFrom(runs.progress$.pipe(filter(progress => progress.modeId === 'lydian' && !progress.loading)));
    });

    const kept = () => runs.snapshot.runs[0];
    const page = () => fixture.componentInstance;

    it('corrects a note of a run under review: the run is scored by it, and the ladder follows', async () => {
      await runs.record(scoredRunOf(4, { inputs: runInputsOf({ tempo: 100 }) }));
      expect(runs.snapshot.ladders[1].passed).toBe(100);
      page().openRun(kept());
      fixture.detectChanges();
      expect(page().review?.notes.length).toBe(4);

      await page().correctNote('wrong');
      page().chooseNote(1);
      await page().correctNote('missed');
      fixture.detectChanges();
      expect(kept().attempts[0].verdict?.accuracy).toBe(0.5);
      expect(runs.snapshot.ladders[1].passed).toBeNull();
      const notes: HTMLElement[] = Array.from(fixture.nativeElement.querySelectorAll('.correct .note'));
      expect(notes.map(note => note.classList.contains('corrected'))).toEqual([true, true, false, false]);
      expect(fixture.nativeElement.querySelector('.correct .marks .current')?.textContent?.trim()).toBe('Missed');

      await page().correctNote(null);
      page().chooseNote(0);
      await page().correctNote(null);
      expect(kept().attempts[0].heardMarks).toBeUndefined();
      expect(runs.snapshot.ladders[1].passed).toBe(100);
    });

    it('saves a run heard this session as takes - its audio, what was heard and the marks as they stand', async () => {
      const heard = { audio: new Float32Array(8), detected: [], leadSec: 0.6, latencySec: 0.1, backend: 'webgl' };
      await runs.record(scoredRunOf(4, { inputs: runInputsOf({ tempo: 100 }) }), { bars: exerciseBarsAt(100), heard: { 2: heard } });
      page().openRun(kept());
      await page().correctNote('late');
      fixture.detectChanges();

      const saved: Blob[] = [];
      spyOn(URL, 'createObjectURL').and.callFake((blob: Blob | MediaSource) => {
        saved.push(blob as Blob);
        return 'blob:take';
      });
      const click = spyOn(HTMLAnchorElement.prototype, 'click');
      const button: HTMLButtonElement = fixture.nativeElement.querySelector('.correct .save');
      expect(button.disabled).toBeFalse();
      button.click();
      expect(click).toHaveBeenCalledTimes(1);
      const take = JSON.parse(await saved[0].text()) as WorkoutTake;
      expect(take.bars.length).toBe(1);
      expect(take.bars[0].truth).toEqual(['late', 'right', 'right', 'right']);
      expect(take.bars[0].heard).toEqual(['right', 'right', 'right', 'right']);
      expect(take.bars[0].audio).toBeDefined();
    });

    it('offers no Save takes for a run whose audio is not held', async () => {
      await runs.record(scoredRunOf(4));
      page().openRun(kept());
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.correct .save').disabled).toBeTrue();
      expect(page().canSaveTakes).toBeFalse();
    });
  });
});
