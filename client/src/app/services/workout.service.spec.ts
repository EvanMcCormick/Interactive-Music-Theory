import { TestBed } from '@angular/core/testing';
import { modeWorkoutDataOf } from './mode-workout.data';
import { WorkoutService } from './workout.service';

describe('WorkoutService', () => {
  let service: WorkoutService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(WorkoutService);
  });

  it('opens on A Lydian on standard guitar, exercise 1 on screen', () => {
    const page = service.getPage();
    expect(page.scales.modeName).toBe('Lydian');
    expect(page.tonicNames[page.state.tonic]).toBe('A');
    expect(page.tuning.id).toBe('standardGuitar-6');
    expect(page.characteristic).toBe('♯4');
    expect(page.exercises.length).toBe(10);
    expect(page.view?.score.masterBars.length).toBe(17);
    expect(page.loop.map(chip => chip.numeral)).toEqual(['I', 'II', 'I', 'vii']);
    expect(page.loopEdited).toBeFalse();
    expect(page.error).toBeNull();
  });

  it('builds the workout once for many selections', () => {
    const exercises = service.getPage().exercises;
    service.select(4);
    service.setPlayMode('loop');
    expect(service.getPage().exercises).toBe(exercises);
    expect(service.getPage().view?.score.masterBars[0].section?.marker).toBe('4');
    service.setTempo(80);
    expect(service.getPage().exercises).not.toBe(exercises);
    expect(service.getPage().view?.score.tempo).toBe(80);
  });

  it('opens on the stage, and shows the tab on asking', () => {
    expect(service.getPage().state.display).toBe('stage');
    service.setDisplay('tab');
    expect(service.getPage().state.display).toBe('tab');
  });

  it('puts Hear it on screen', () => {
    service.select('hearIt');
    expect(service.getPage().view?.frames[1]?.label).toBe('Ionian (Major), up');
  });

  it('edits the loop from the mode own chords, knows an edit put back, and resets', () => {
    const options = service.getPage().loopOptions;
    service.setLoopChord(1, options[8].chord);
    expect(service.getPage().loop.map(chip => chip.numeral)).toEqual(['I', 'II7', 'I', 'vii']);
    expect(service.getPage().loopEdited).toBeTrue();
    expect(service.getPage().exercises.length).toBe(10);

    service.setLoopChord(1, options[1].chord);
    expect(service.getPage().loopEdited).toBeFalse();

    service.setLoopChord(3, options[4].chord);
    service.resetLoop();
    expect(service.getPage().loopEdited).toBeFalse();
  });

  it('takes a new mode with its own shipped loop', () => {
    service.setLoopChord(1, service.getPage().loopOptions[4].chord);
    service.setMode('mixolydian');
    const page = service.getPage();
    expect(page.loopEdited).toBeFalse();
    expect(page.loop.map(chip => chip.chord.degree)).toEqual((modeWorkoutDataOf('mixolydian')?.loop ?? []).map(chord => chord.degree));
    expect(page.characteristic).toBe('♭7');
  });

  it('moves to bass on its standard four strings', () => {
    service.setInstrument('bass');
    expect(service.getPage().tuning.id).toBe('standard-4');
    expect(service.getPage().view?.score.tracks[0].name).toBe('Bass');
    service.setTuning('standardGuitar-6');
    expect(service.getPage().tuning.id).toBe('standard-4');
  });

  it('runs on through all ten, and stops after the tenth', () => {
    expect(service.advanceAfterFinish()).toBeFalse();
    service.setPlayMode('all');
    expect(service.advanceAfterFinish()).toBeTrue();
    expect(service.getPage().state.selection).toBe(2);
    service.select(10);
    expect(service.advanceAfterFinish()).toBeFalse();
    service.select('hearIt');
    expect(service.advanceAfterFinish()).toBeFalse();
  });

  it('refuses what the page cannot show', () => {
    service.select(11);
    service.setMode('nope');
    service.setTonic(12);
    expect(service.getPage().state.selection).toBe(1);
    expect(service.getPage().state.modeId).toBe('lydian');
    expect(service.getPage().state.tonic).toBe(9);
  });
});
