import { ComponentFixture, TestBed } from '@angular/core/testing';
import { STANDARD_GUITAR_TUNING } from '../../../models/composer.model';
import { intervalsOf } from '../../../services/mode-workout.spec-helper';
import { NOTE_COLOURS, neckDotsOf } from '../../../services/workout-views';
import { WorkoutNeckComponent } from './workout-neck.component';

describe('WorkoutNeckComponent', () => {
  let fixture: ComponentFixture<WorkoutNeckComponent>;
  let neck: WorkoutNeckComponent;
  const A = 9;
  const SHARP_FOUR = 6;

  beforeEach(() => {
    fixture = TestBed.createComponent(WorkoutNeckComponent);
    neck = fixture.componentInstance;
  });

  function draw(window: number | null, lit: { string: number; fret: number } | null = null): void {
    fixture.componentRef.setInput('tuning', STANDARD_GUITAR_TUNING);
    fixture.componentRef.setInput('dots', window === null ? [] : neckDotsOf(intervalsOf('lydian'), A, STANDARD_GUITAR_TUNING, window));
    fixture.componentRef.setInput('window', window);
    fixture.componentRef.setInput('lit', lit);
    fixture.componentRef.setInput('characteristic', SHARP_FOUR);
    fixture.detectChanges();
  }

  it('draws six strings and seven frets from the one before the window', () => {
    draw(4);
    expect(neck.strings.length).toBe(6);
    expect(neck.fretNumbers.map(number => number.fret)).toEqual([3, 4, 5, 6, 7, 8, 9]);
    expect(neck.fretLines.some(line => line.nut)).toBeFalse();
  });

  it('draws the nut when the window starts at the first fret', () => {
    draw(1);
    expect(neck.fretNumbers[0].fret).toBe(1);
    expect(neck.fretLines[0].nut).toBeTrue();
  });

  it('colours the tonic red and the characteristic note amber, and rings the note sounding', () => {
    draw(4, { string: 1, fret: 5 });
    const at = (string: number, fret: number) => neck.drawn.find(dot => dot.key === `${string}:${fret}`);
    expect(at(1, 5)?.colour).toBe(NOTE_COLOURS.root);
    expect(at(1, 5)?.lit).toBeTrue();
    // D♯ on the B string, fret 4: the ♯4 of A.
    expect(at(2, 4)?.colour).toBe(NOTE_COLOURS.characteristic);
    expect(neck.drawn.filter(dot => dot.lit).length).toBe(1);
  });

  it('draws no dots without a window', () => {
    draw(null);
    expect(neck.drawn).toEqual([]);
  });
});
