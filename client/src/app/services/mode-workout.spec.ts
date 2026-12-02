import { BeatDoc } from '../models/composer.model';
import { LoopChord, ModeWorkout, WorkoutInputs, WorkoutInstrument } from '../models/mode-workout.model';
import { hearIt, modeWorkout } from './mode-workout';
import { MODE_WORKOUTS } from './mode-workout.data';
import { workoutInputsOf, workoutScalesOf } from './mode-workout.spec-helper';
import { CHARACTERISTIC_FAMILIES } from './workout-families';
import { finaleBarOf } from './workout-finale';
import { WINDOW_SPAN } from './workout-fingering';
import { barRhythmOf } from './workout-rhythm';

describe('modeWorkout', () => {
  const A = 9;
  const build = (modeId: string, tonic: number, instrument: WorkoutInstrument): ModeWorkout =>
    modeWorkout(workoutInputsOf(modeId, tonic, instrument), workoutScalesOf(modeId, tonic));

  describe('A Lydian on guitar', () => {
    const workout = build('lydian', A, 'guitar');
    const first = workout.exercises[0];

    it('names the characteristic note', () => {
      expect(workout.characteristic).toEqual({ interval: 6, label: '♯4' });
    });

    it('opens with the ♯4 resolving, in quarter notes', () => {
      expect(first.family).toBe('resolve');
      expect(first.title).toBe('♯4 and where it resolves');
      expect(first.rhythm).toBe('quarter');
      expect(first.replaces).toBeNull();
      expect(first.notice).toBeNull();
    });

    it('plays D♯ over A as a ♯4 that the chord lacks, and resolves it to the fifth', () => {
      const call = first.calls[0];
      expect(call.map(note => note.midi)).toEqual([63, 61, 63, 64]);
      expect(call.map(note => note.name)).toEqual(['D♯', 'C♯', 'D♯', 'E']);
      expect(call.map(note => note.interval)).toEqual(['♯4', '3', '♯4', '5']);
      expect(call.map(note => note.role)).toEqual(['modeTone', 'chordTone', 'modeTone', 'chordTone']);
      expect(call.map(note => note.characteristic)).toEqual(['over', null, 'over', null]);
    });

    it('hears the same D♯ as the third of B, inside the chord', () => {
      const call = first.calls[1];
      expect(call.map(note => note.midi)).toEqual([63, 61, 63, 66]);
      expect(call.map(note => note.interval)).toEqual(['3', '2', '3', '5']);
      expect(call[0].characteristic).toBe('inside');
      expect(call[0].role).toBe('chordTone');
    });

    it('marks the characteristic note under the tab: ◆ over a chord that lacks it, ◇ inside one that holds it', () => {
      const lyricsAt = (chordIndex: number): (string | null)[] =>
        workout.score.tracks[0].staves[0].bars[first.bars[chordIndex * 4].barIndex].voices[0].beats.map(beat => beat.lyrics);
      expect(lyricsAt(0)[0]).toBe('◆ D♯ ♯4');
      expect(lyricsAt(1)[0]).toBe('◇ D♯ 3');
      expect(lyricsAt(1)[1]).toBe('C♯ 2');
    });

    it('spells G♯ minor\'s notes from its root', () => {
      expect(first.calls[3].map(note => note.interval)).toEqual(['5', '4', '5', '♭3']);
    });

    it('alternates the pick, starting down', () => {
      expect(first.calls[0].map(note => note.pick)).toEqual(['down', 'up', 'down', 'up']);
    });

    it('builds every exercise from its own family: Lydian needs no stand-in', () => {
      expect(workout.exercises.map(exercise => exercise.family)).toEqual([
        'resolve',
        'descend',
        'holdingTriad',
        'triadPairs',
        'arpeggioOnTop',
        'seventhArpeggios',
        'pentatonicPlus',
        'substitutePentatonic',
        'enclosure',
        'finale'
      ]);
      expect(workout.exercises.every(exercise => exercise.replaces === null)).toBeTrue();
    });

    it('titles the exercises from the mode\'s own notes', () => {
      expect(workout.exercises[2].title).toBe('The B triad over A');
      expect(workout.exercises[4].title).toBe('Sweep: ♯4 on top');
      expect(workout.exercises[7].title).toBe('B major pentatonic over A');
    });

    it('ends on the written finale, titled from the data', () => {
      const finale = workout.exercises[9];
      expect(finale.title).toBe('Finale: the floating ♯4');
      expect(finale.rhythm).toBe('sextuplet');
      expect(finale.notice).toBeNull();
    });

    it('plays the finale\'s first bar as written: a run up, an enclosure, and the ♯4 held over A', () => {
      const call = workout.exercises[9].calls[0];
      expect(call.map(note => note.midi)).toEqual([57, 59, 61, 64, 63, 61, 64, 66, 68, 69, 68, 66, 64, 61, 63]);
      expect(call[call.length - 1].name).toBe('D♯');
      expect(call[call.length - 1].characteristic).toBe('over');
      expect(call.map(note => note.pick).slice(0, 4)).toEqual(['down', 'up', 'down', 'up']);
    });
  });

  describe('the finale over an edited loop', () => {
    const inputs = workoutInputsOf('lydian', A, 'guitar');
    const fifth: LoopChord = { degree: 4, alter: 0, quality: null, extent: 3 };
    const edited: WorkoutInputs = { ...inputs, loop: [inputs.loop[0], fifth, inputs.loop[2], inputs.loop[3]] };
    const finale = modeWorkout(edited, workoutScalesOf('lydian', A)).exercises[9];

    it('stands triad pairs in, in sextuplets, and says the finale is written for the shipped loop', () => {
      expect(finale.family).toBe('triadPairs');
      expect(finale.replaces).toBe('finale');
      expect(finale.rhythm).toBe('sextuplet');
      expect(finale.title).toBe('Triad pairs: B and C♯');
      expect(finale.notice).toBe('The finale has no form here: it is written for the shipped loop. Triad pairs stands in, at this exercise\'s rhythm.');
      expect(finale.calls.every(call => call.length === 24)).toBeTrue();
    });
  });

  describe('the score', () => {
    const workout = build('lydian', A, 'guitar');
    const [exerciseTrack, chordsTrack] = workout.score.tracks;
    const exerciseBars = exerciseTrack.staves[0].bars;
    const beatsOf = (barIndex: number): BeatDoc[] => exerciseBars[barIndex].voices[0].beats;

    it('is 170 bars of 4/4: ten exercises of a lead-in and sixteen', () => {
      expect(workout.score.masterBars.length).toBe(170);
      expect(workout.score.masterBars[0].timeSignature).toEqual({ numerator: 4, denominator: 4, isCommon: false });
      expect(exerciseBars.length).toBe(170);
      expect(chordsTrack.staves[0].bars.length).toBe(170);
      expect(workout.score.tempo).toBe(100);
    });

    it('marks each exercise\'s lead-in with its number and title', () => {
      workout.exercises.forEach((exercise, index) => {
        expect(exercise.leadInBar).toBe(index * 17);
        expect(workout.score.masterBars[exercise.leadInBar].section).toEqual({
          marker: `${exercise.number}`,
          text: exercise.title
        });
      });
    });

    it('rests on the lead-in and every response, and plays on every call', () => {
      for (const exercise of workout.exercises) {
        expect(beatsOf(exercise.leadInBar).every(beat => beat.isRest)).toBeTrue();
        expect(chordsTrack.staves[0].bars[exercise.leadInBar].voices[0].beats.every(beat => beat.isRest)).toBeTrue();
        for (const bar of exercise.bars) {
          const beats = beatsOf(bar.barIndex);
          if (bar.turn === 'response') expect(beats.every(beat => beat.isRest)).toBeTrue();
          else expect(beats.every(beat => !beat.isRest)).toBeTrue();
        }
      }
    });

    it('writes each call note as tab, with its name and interval under it and its pick stroke', () => {
      const exercise = workout.exercises[0];
      const beats = beatsOf(exercise.bars[0].barIndex);
      expect(beats.map(beat => beat.lyrics)).toEqual(['◆ D♯ ♯4', 'C♯ 3', '◆ D♯ ♯4', 'E 5']);
      expect(beats.map(beat => beat.notes[0].pitch)).toEqual(
        exercise.calls[0].map(note => ({ kind: 'fretted', string: note.string, fret: note.fret }))
      );
      expect(beats.map(beat => beat.effects.pickStroke)).toEqual(['down', 'up', 'down', 'up']);
    });

    it('writes each finale note at its own value: sextuplet runs, eighths, and a quarter to land on', () => {
      const beats = beatsOf(workout.exercises[9].bars[0].barIndex);
      expect(beats.length).toBe(15);
      expect(beats.slice(0, 12).every(beat => beat.duration === 16 && beat.tuplet?.numerator === 6)).toBeTrue();
      expect(beats.slice(12).map(beat => [beat.duration, beat.tuplet])).toEqual([
        [8, null],
        [8, null],
        [4, null]
      ]);
      expect(beats[14].lyrics).toBe('◆ D♯ ♯4');
    });

    it('is tab on the tuning it was given', () => {
      const staff = exerciseTrack.staves[0];
      expect(staff.tuning).toEqual([64, 59, 55, 50, 45, 40]);
      expect(staff.showTablature).toBeTrue();
      expect(exerciseTrack.id).toBe('workout-exercise');
      expect(chordsTrack.id).toBe('workout-chords');
    });
  });

  describe('on bass', () => {
    const workout = build('lydian', A, 'bass');

    it('writes in the bass clef, on the bass\'s strings, without pick strokes', () => {
      const staff = workout.score.tracks[0].staves[0];
      expect(staff.tuning).toEqual([43, 38, 33, 28]);
      expect(staff.bars[0].clef).toBe('f4');
      expect(workout.exercises.every(exercise => exercise.calls.flat().every(note => note.pick === 'none'))).toBeTrue();
    });

    it('calls the arpeggio an arpeggio, not a sweep', () => {
      expect(workout.exercises[4].title).toBe('Arpeggio: ♯4 on top');
    });
  });

  describe('stand-ins', () => {
    it('replaces the substitute pentatonic in harmonic minor with the nearest family at another rhythm', () => {
      const eighth = build('harmonicMinorMode1', A, 'guitar').exercises[7];
      expect(eighth.replaces).toBe('substitutePentatonic');
      expect(eighth.family).toBe('seventhArpeggios');
      expect(eighth.rhythm).toBe('sixteenth');
      expect(eighth.notice).toContain('no pentatonic inside the mode holds the characteristic note');
    });

    it('never puts the same family in at the same rhythm twice', () => {
      for (const entry of MODE_WORKOUTS) {
        for (const instrument of ['guitar', 'bass'] as const) {
          const exercises = build(entry.modeId, A, instrument).exercises;
          const pairs = exercises.map(exercise => `${exercise.family}@${exercise.rhythm}`);
          expect(new Set(pairs).size).withContext(`${entry.modeId} on ${instrument}`).toBe(pairs.length);
        }
      }
    });
  });

  it('builds the same workout from the same inputs', () => {
    expect(build('dorian', 2, 'guitar')).toEqual(build('dorian', 2, 'guitar'));
  });

  describe('every mode, key and instrument', () => {
    for (const entry of MODE_WORKOUTS) {
      it(`${entry.modeId}: stays in the mode, holds the characteristic note, and fits the hand`, () => {
        for (let tonic = 0; tonic < 12; tonic++) {
          for (const instrument of ['guitar', 'bass'] as const) {
            const where = `${entry.modeId} on ${tonic}, ${instrument}`;
            const inputs = workoutInputsOf(entry.modeId, tonic, instrument);
            const scales = workoutScalesOf(entry.modeId, tonic);
            const workout = modeWorkout(inputs, scales);

            expect(workout.exercises.length).withContext(where).toBe(10);
            // The written finale, not a stand-in, on the shipped loop in every key and on both instruments.
            expect(workout.exercises[9].family).withContext(where).toBe('finale');
            for (const exercise of workout.exercises) {
              const context = `${where}, exercise ${exercise.number} (${exercise.family})`;
              const notesPerBar = (chordIndex: number): number =>
                exercise.family === 'finale'
                  ? finaleBarOf(entry.finale.bars[chordIndex]).steps.length
                  : barRhythmOf(exercise.rhythm).notesPerBar;
              const sweep = exercise.family === 'arpeggioOnTop' && instrument === 'guitar';
              if (exercise.replaces !== null) expect(exercise.notice).withContext(context).not.toBeNull();
              expect(exercise.bars.length).withContext(context).toBe(16);
              expect(exercise.calls.length).withContext(context).toBe(4);

              exercise.calls.forEach((call, chordIndex) => {
                expect(call.length).withContext(context).toBe(notesPerBar(chordIndex));
                // In the mode.
                for (const note of call) {
                  expect(scales.mode).withContext(context).toContain((((note.midi - tonic) % 12) + 12) % 12);
                  expect(inputs.tuning[note.string - 1] + note.fret).withContext(context).toBe(note.midi);
                }
                // The characteristic note, where the family promises it.
                if (exercise.family === 'finale' || CHARACTERISTIC_FAMILIES.has(exercise.family)) {
                  expect(call.some(note => note.characteristic !== null)).withContext(context).toBeTrue();
                }
                // One position: every fret inside the bar's window.
                const window = exercise.windows[chordIndex];
                for (const note of call) {
                  expect(note.fret).withContext(context).toBeGreaterThanOrEqual(window);
                  expect(note.fret).withContext(context).toBeLessThanOrEqual(window + WINDOW_SPAN);
                }
                // A sweep is one note per string.
                if (sweep) {
                  for (let index = 1; index < call.length; index++) {
                    const step = Math.sign(call[index].midi - call[index - 1].midi);
                    expect(call[index].string).withContext(context).toBe(call[index - 1].string - step);
                  }
                }
              });
            }
          }
        }
      });
    }
  });
});

describe('hearIt', () => {
  const A = 9;

  describe('A Lydian on guitar', () => {
    const heard = hearIt(workoutInputsOf('lydian', A, 'guitar'), workoutScalesOf('lydian', A));
    const exercise = heard.score.tracks[0].staves[0].bars;

    it('plays Ionian up and down, then Lydian, from the A nearest the guitar centre', () => {
      expect(heard.labels).toEqual(['Ionian (Major), up', 'Ionian (Major), down', 'Lydian, up', 'Lydian, down']);
      expect(heard.calls.map(call => call.map(note => note.midi))).toEqual([
        [57, 59, 61, 62, 64, 66, 68, 69],
        [69, 68, 66, 64, 62, 61, 59, 57],
        [57, 59, 61, 63, 64, 66, 68, 69],
        [69, 68, 66, 64, 63, 61, 59, 57]
      ]);
    });

    it('marks only the Lydian ♯4, and names the D it replaces', () => {
      expect(heard.calls[0][3].name).toBe('D');
      expect(heard.calls[0][3].interval).toBe('4');
      expect(heard.calls[0].every(note => note.characteristic === null)).toBeTrue();
      expect(heard.calls[2][3].characteristic).toBe('over');
      expect(exercise[3].voices[0].beats[3].lyrics).toBe('◆ D♯ ♯4');
    });

    it('scores a lead-in and four bars of eighths over the tonic triad', () => {
      expect(heard.score.title).toBe('Hear it: Lydian');
      expect(heard.score.masterBars.length).toBe(5);
      expect(heard.score.masterBars[0].section).toEqual({ marker: 'Hear it', text: 'Ionian (Major), then Lydian' });
      expect(exercise[0].voices[0].beats.every(beat => beat.isRest)).toBeTrue();
      expect(exercise.slice(1).every(bar => bar.voices[0].beats.length === 8)).toBeTrue();
      const chords = heard.score.tracks[1].staves[0].bars;
      expect(chords.length).toBe(5);
      expect(chords[0].voices[0].beats.every(beat => beat.isRest)).toBeTrue();
      expect(chords.slice(1).every(bar => bar.voices[0].beats.some(beat => !beat.isRest))).toBeTrue();
    });
  });

  it('fingers both scales in every mode, key and instrument', () => {
    for (const entry of MODE_WORKOUTS) {
      for (let tonic = 0; tonic < 12; tonic++) {
        for (const instrument of ['guitar', 'bass'] as const) {
          const where = `${entry.modeId} on ${tonic}, ${instrument}`;
          const heard = hearIt(workoutInputsOf(entry.modeId, tonic, instrument), workoutScalesOf(entry.modeId, tonic));
          expect(heard.calls.length).withContext(where).toBe(4);
          heard.calls.forEach((call, index) => {
            for (const note of call) {
              expect(note.fret).withContext(where).toBeGreaterThanOrEqual(heard.windows[index]);
              expect(note.fret).withContext(where).toBeLessThanOrEqual(heard.windows[index] + WINDOW_SPAN);
            }
          });
          expect(heard.calls.slice(2).flat().some(note => note.characteristic !== null)).withContext(where).toBeTrue();
        }
      }
    }
  });
});
