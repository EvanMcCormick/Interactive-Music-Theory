import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';
import { modeWorkout } from '../../../services/mode-workout';
import { workoutInputsOf, workoutScalesOf } from '../../../services/mode-workout.spec-helper';
import { PlaybackClock, stageOf } from '../../../services/workout-stage';
import { exerciseViewOf } from '../../../services/workout-views';
import { verdictWith } from '../../../services/workout-runs/workout-runs.spec-helper';
import { WorkoutStageComponent } from './workout-stage.component';

describe('WorkoutStageComponent', () => {
  const A = 9;
  const workout = modeWorkout(workoutInputsOf('lydian', A, 'guitar'), workoutScalesOf('lydian', A));
  const stage = stageOf(exerciseViewOf(workout, 1), ['A Maj', 'B Maj', 'A Maj', 'G♯ min']);

  let fixture: ComponentFixture<WorkoutStageComponent>;
  let component: WorkoutStageComponent;
  let clock: BehaviorSubject<PlaybackClock>;

  beforeEach(() => {
    fixture = TestBed.createComponent(WorkoutStageComponent);
    component = fixture.componentInstance;
    clock = new BehaviorSubject<PlaybackClock>({ timeMs: 0, playing: false, stampMs: 0 });
    fixture.componentRef.setInput('stage', stage);
    fixture.componentRef.setInput('exercises', workout.exercises);
    fixture.componentRef.setInput('selection', 1);
    fixture.componentRef.setInput('tempo', 60);
    fixture.componentRef.setInput('clock', clock);
    fixture.detectChanges();
  });

  afterEach(() => fixture.destroy());

  it('waits on the lead-in, showing the first call', () => {
    expect(component.shown.turn).toBeNull();
    expect(component.shown.letter).toBe('A');
    expect(component.shown.quality).toBe('Maj');
    expect(component.shown.nextChord).toBe('B Maj');
    expect(component.shown.bar?.notes.length).toBe(4);
    expect(component.playheadX).toBeNull();
    expect(component.caption).toBe(`Exercise 1/10 · ${workout.exercises[0].title}`);
  });

  it('follows the clock to a response, counting the attempt', () => {
    // 60 BPM: four seconds a bar. Halfway through bar 3, the second response.
    clock.next({ timeMs: 14_000, playing: false, stampMs: performance.now() });
    expect(component.shown.turn?.tone).toBe('response');
    expect(component.shown.turn?.attempt).toBe(2);
    expect(component.circles.map(circle => circle.state)).toEqual(['done', 'current', '']);
    expect(component.progress).toBeCloseTo(3.5 / 17, 5);
  });

  it('draws the playhead and lights the note under it while playing', () => {
    clock.next({ timeMs: 14_000, playing: true, stampMs: performance.now() });
    expect(component.playheadX).not.toBeNull();
    // Half a bar in: the third quarter note.
    expect(component.litNote).toBe(2);
    clock.next({ timeMs: 14_000, playing: false, stampMs: performance.now() });
    expect(component.playheadX).toBeNull();
  });

  it('splits Hear it\'s lines from the letter', () => {
    fixture.componentRef.setInput('stage', stageOf(exerciseViewOf(workout, 1), ['A Maj', 'Hear it line', '', '']));
    clock.next({ timeMs: 22_000, playing: false, stampMs: performance.now() });
    expect(component.shown.letter).toBe('');
    expect(component.shown.quality).toBe('Hear it line');
  });

  describe('listening', () => {
    const right = { mark: 'right' as const, offsetMs: 0, playedMidi: 63 };
    const missed = { mark: 'missed' as const, offsetMs: null, playedMidi: null };

    beforeEach(() => {
      fixture.componentRef.setInput('listening', true);
      // Bar 3, the call's second response.
      clock.next({ timeMs: 14_000, playing: false, stampMs: performance.now() });
    });

    it('lights the live marks under a response being played', () => {
      fixture.componentRef.setInput('live', { 3: { marks: ['hit', 'wrong', null, null], next: 2 } });
      fixture.detectChanges();
      expect(component.dots).toEqual(['hit', 'miss-live', 'waiting', 'waiting']);
    });

    it('puts the verdict in place of the live marks, and grades each attempt by its accuracy', () => {
      fixture.componentRef.setInput('live', { 3: { marks: ['hit', 'hit', 'hit', 'hit'], next: 4 } });
      fixture.componentRef.setInput('verdicts', {
        2: { state: 'done', verdict: { notes: [right, right, right, missed], extras: 1, accuracy: 0.75, meanOffsetMs: 40 } },
        3: { state: 'done', verdict: { notes: [right, right, right, right], extras: 0, accuracy: 1, meanOffsetMs: 0 } },
        4: { state: 'pending' }
      });
      fixture.detectChanges();
      expect(component.dots).toEqual(['right', 'right', 'right', 'right']);
      expect(component.circles.map(circle => circle.grade)).toEqual(['fair', 'good', 'pending']);
      expect(component.verdictLine).toBe('Attempt 2: 4 of 4 right');
    });

    it('says how the attempt went, in words', () => {
      fixture.componentRef.setInput('verdicts', {
        2: { state: 'done', verdict: { notes: [right, right, right, missed], extras: 1, accuracy: 0.75, meanOffsetMs: 40 } }
      });
      fixture.detectChanges();
      expect(component.verdictLine).toBe('Attempt 1: 3 of 4 right · 40 ms late on average · 1 extra');
    });

    it("speaks of the attempt on screen, or the one before it, never a later one from an earlier pass", () => {
      const earlier = { state: 'done' as const, verdict: { notes: [right, right, right, missed], extras: 0, accuracy: 0.75, meanOffsetMs: 0 } };
      // Bar 3 (attempt 2) is being played again: its verdict is pending; attempt 3's is left from the pass before.
      fixture.componentRef.setInput('verdicts', { 2: earlier, 3: { state: 'pending' }, 4: earlier });
      fixture.detectChanges();
      expect(component.verdictLine).toBe('Attempt 1: 3 of 4 right');
      // Bar 2 (attempt 1), stopped part way.
      fixture.componentRef.setInput('verdicts', { 2: { state: 'unavailable', reason: 'Stopped before the bar ended.' }, 3: earlier, 4: earlier });
      clock.next({ timeMs: 9_000, playing: false, stampMs: performance.now() });
      expect(component.verdictLine).toBe('Attempt 1: no verdict - Stopped before the bar ended.');
    });

    it('shows no dots over a call, nor when not listening', () => {
      clock.next({ timeMs: 6_000, playing: false, stampMs: performance.now() });
      expect(component.dots).toBeNull();
      clock.next({ timeMs: 14_000, playing: false, stampMs: performance.now() });
      fixture.componentRef.setInput('listening', false);
      fixture.detectChanges();
      expect(component.dots).toBeNull();
    });
  });

  describe('after a stop', () => {
    const now = (timeMs: number, playing: boolean): PlaybackClock => ({ timeMs, playing, stampMs: performance.now() });

    beforeEach(() => {
      // Bar 2, the first response, playing; then the player stops, which puts it back at the start.
      clock.next(now(9_000, true));
      clock.next(now(0, false));
    });

    it('holds the last bar played, with its marks, instead of going back to the lead-in', () => {
      expect(component.shown.turn?.attempt).toBe(1);
      expect(component.playheadX).toBeNull();
      fixture.componentRef.setInput('listening', true);
      fixture.componentRef.setInput('verdicts', { 2: { state: 'unavailable', reason: 'Stopped before the bar ended.' } });
      fixture.detectChanges();
      expect(component.verdictLine).toBe('Attempt 1: no verdict - Stopped before the bar ended.');
    });

    it('holds the last bar of a run that played to the end, past the player putting itself back at the start', () => {
      clock.next(now(66_000, true));
      clock.next(now(0, true));
      clock.next(now(0, false));
      expect(component.shown.turn?.attempt).toBe(3);
    });

    it('lets go on Play, and for another exercise or tempo', () => {
      clock.next(now(0, true));
      expect(component.shown.turn).toBeNull();
      clock.next(now(9_000, true));
      clock.next(now(0, false));
      fixture.componentRef.setInput('stage', stageOf(exerciseViewOf(workout, 2), ['A Maj', 'B Maj', 'A Maj', 'G♯ min']));
      fixture.detectChanges();
      expect(component.shown.turn).toBeNull();
    });
  });

  describe('a kept run under review (W5)', () => {
    const now = (timeMs: number, playing: boolean): PlaybackClock => ({ timeMs, playing, stampMs: performance.now() });

    beforeEach(() => {
      fixture.componentRef.setInput('listening', true);
      fixture.componentRef.setInput('verdicts', { 7: { state: 'done', verdict: verdictWith(3) } });
      fixture.componentRef.setInput('showBar', 7);
      fixture.detectChanges();
    });

    it('shows the bar asked for while stopped, with its marks', () => {
      expect(component.shown.chord).toBe('B Maj');
      expect(component.shown.turn?.attempt).toBe(2);
      expect(component.dots).toEqual(['right', 'right', 'right', 'missed']);
      expect(component.verdictLine).toBe('Attempt 2: 3 of 4 right');
    });

    it('follows the player once it plays, and goes back to what was played when the review ends', () => {
      clock.next(now(9_000, true));
      expect(component.shown.turn?.attempt).toBe(1);
      clock.next(now(0, false));
      fixture.componentRef.setInput('showBar', null);
      fixture.detectChanges();
      expect(component.shown.turn?.attempt).toBe(1);
    });
  });

  it('asks for the segment clicked', () => {
    const picked: (number | 'hearIt')[] = [];
    component.selected.subscribe(selection => picked.push(selection));
    component.select(4);
    component.select('hearIt');
    expect(picked).toEqual([4, 'hearIt']);
  });
});
