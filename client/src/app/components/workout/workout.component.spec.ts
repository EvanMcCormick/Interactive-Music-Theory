import { Component, EventEmitter, Input, Output } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { ComposerService } from '../../services/composer.service';
import { WorkoutView } from '../../services/workout-views';
import { WorkoutService } from '../../services/workout.service';
import { WorkoutComponent } from './workout.component';
import { PlayedBeat, WorkoutScoreComponent } from './workout-score/workout-score.component';

/** The score without alphaTab: it counts what the page asks of it. */
@Component({ selector: 'app-workout-score', standalone: true, template: '' })
class StubScoreComponent {
  @Input() view: WorkoutView | null = null;
  @Input() chordNames: readonly string[] = [];
  @Input() looping = false;
  @Input() metronome = false;
  @Output() readonly beatPlayed = new EventEmitter<PlayedBeat | null>();
  @Output() readonly finished = new EventEmitter<void>();
  @Output() readonly playingChange = new EventEmitter<boolean>();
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

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [WorkoutComponent], providers: [provideRouter([])] })
      .overrideComponent(WorkoutComponent, { remove: { imports: [WorkoutScoreComponent] }, add: { imports: [StubScoreComponent] } })
      .compileComponents();
    workout = TestBed.inject(WorkoutService);
    fixture = TestBed.createComponent(WorkoutComponent);
    fixture.detectChanges();
    score = fixture.debugElement.query(debug => debug.componentInstance instanceof StubScoreComponent).componentInstance;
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
});
