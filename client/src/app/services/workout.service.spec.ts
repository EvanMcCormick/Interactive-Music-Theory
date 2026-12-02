import { TestBed } from '@angular/core/testing';
import { modeWorkoutDataOf } from './mode-workout.data';
import { WorkoutService } from './workout.service';
import { runInputsOf } from './workout-runs/workout-runs.spec-helper';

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

  it('puts a kept run back on screen, on the stage, and refuses one it can no longer show', () => {
    service.setDisplay('history');
    const loop = [
      { degree: 0, alter: 0, quality: null, extent: 3 as const },
      { degree: 3, alter: 0, quality: null, extent: 7 as const },
      { degree: 0, alter: 0, quality: null, extent: 3 as const },
      { degree: 4, alter: 0, quality: null, extent: 3 as const }
    ];
    const inputs = runInputsOf({ modeId: 'dorian', tonic: 2, instrument: 'bass', tuningId: 'standard-4', tempo: 90, loop, loopEdited: true });
    expect(service.openRun(inputs, 4)).toBeTrue();
    const page = service.getPage();
    expect(page.state).toEqual(jasmine.objectContaining({ modeId: 'dorian', tonic: 2, instrument: 'bass', tuningId: 'standard-4', tempo: 90, selection: 4, display: 'stage' }));
    expect(page.loopEdited).toBeTrue();
    expect(page.loop[1].numeral).toBe('IV7');

    expect(service.openRun(runInputsOf(), 4)).toBeTrue();
    expect(service.getPage().loopEdited).toBeFalse();

    expect(service.openRun(runInputsOf({ tuningId: 'nope' }), 2)).toBeFalse();
    expect(service.openRun(runInputsOf({ modeId: 'nope' }), 2)).toBeFalse();
    expect(service.openRun(runInputsOf(), 11)).toBeFalse();
    expect(service.getPage().state.selection).toBe(4);
  });

  it('says what a run of the exercise on screen is played with, and that Hear it makes none', () => {
    service.select(3);
    service.setTempo(80);
    const label = service.getPage().tuning.label;
    expect(service.runStart()).toEqual({ inputs: runInputsOf({ tempo: 80, tuningLabel: label }), exercise: 3, replaces: null });
    service.select('hearIt');
    expect(service.runStart()).toBeNull();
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
