import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MODE_WORKOUT_GENERATOR_VERSION } from '../../../models/mode-workout.model';
import { WorkoutRun, correctedRunOf } from '../../../services/workout-runs/workout-run';
import { runInputsOf, scoredRunOf } from '../../../services/workout-runs/workout-runs.spec-helper';
import { WorkoutHistoryComponent } from './workout-history.component';

describe('WorkoutHistoryComponent', () => {
  const names = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
  let fixture: ComponentFixture<WorkoutHistoryComponent>;
  let component: WorkoutHistoryComponent;

  const show = (runs: WorkoutRun[]): void => {
    fixture.componentRef.setInput('runs', runs);
    fixture.componentRef.setInput('ladder', { passed: 80, next: 90 });
    fixture.componentRef.setInput('caption', 'Exercise 1 · Step into ♯4');
    fixture.componentRef.setInput('tonicNames', names);
    fixture.detectChanges();
  };

  beforeEach(() => {
    fixture = TestBed.createComponent(WorkoutHistoryComponent);
    component = fixture.componentInstance;
  });

  it('lists the runs newest first, with the time played - practised runs too - and a trend once two are scored', () => {
    show([
      scoredRunOf(4, { startedAt: 1, playedSec: 60 }),
      scoredRunOf(3, { startedAt: 2, playedSec: 60 }),
      scoredRunOf(4, { startedAt: 3, playedSec: 60, listened: false, attempts: [], accuracy: null })
    ]);
    expect(component.rows.map(row => row.result)).toEqual(['Practised', '75%', '100%']);
    expect(component.minutes).toBe(3);
    expect(component.trend).not.toBe('');
  });

  it('says how many notes of a run the player corrected (W6)', () => {
    const corrected = correctedRunOf(correctedRunOf(scoredRunOf(3, { startedAt: 2 }), 2, 3, 'right'), 3, 3, 'right');
    show([corrected, scoredRunOf(4, { startedAt: 1 })]);
    const cells: string[] = Array.from(fixture.nativeElement.querySelectorAll('tbody tr'), (row: Element) => row.textContent ?? '');
    expect(cells[0]).toContain('2 corrected');
    expect(cells[1]).not.toContain('corrected');
  });

  it('asks the page to open only a run whose marks can go back on its tab', () => {
    const opened: WorkoutRun[] = [];
    component.opened.subscribe(run => opened.push(run));
    const current = scoredRunOf(4, { startedAt: 2 });
    const earlier = scoredRunOf(4, { startedAt: 1, inputs: runInputsOf({ generatorVersion: MODE_WORKOUT_GENERATOR_VERSION - 1 }) });
    show([current, earlier]);
    component.rows.forEach(row => component.open(row));
    expect(opened).toEqual([current]);
  });

  it('asks the page to clear this exercise, or all ten', () => {
    const cleared: string[] = [];
    component.cleared.subscribe(scope => cleared.push(scope));
    show([]);
    component.clear('exercise');
    component.clear('all');
    expect(cleared).toEqual(['exercise', 'all']);
  });
});
