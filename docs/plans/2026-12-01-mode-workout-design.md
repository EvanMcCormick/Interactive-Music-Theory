# Mode Workout: design

**Status:** W1, W2 and W3 implemented, to [2026-12-01-mode-workout-w1.md](2026-12-01-mode-workout-w1.md),
[2026-12-01-mode-workout-w2.md](2026-12-01-mode-workout-w2.md) and
[2026-12-01-mode-workout-w3.md](2026-12-01-mode-workout-w3.md), and on `main` since 2026-12-01. W4 - the video's
stage and listening - implemented to [2026-12-01-mode-workout-w4.md](2026-12-01-mode-workout-w4.md) and on `main` since
2026-12-01, with its real-take fixtures and real-microphone checks still owed by hand. W5 - history and the tempo
ladder - implemented to [2026-12-02-mode-workout-w5.md](2026-12-02-mode-workout-w5.md) and on `main` since 2026-12-02,
its hand checks still owed with W4's. W6 - tuning listening against real takes, Part 6 - agreed with the user on
2026-12-02, planned to [2026-12-02-mode-workout-w6.md](2026-12-02-mode-workout-w6.md), and its code - corrections,
Save takes, the takes fixture and its spec - on `main` since 2026-12-02; its tuning waits on takes only the user can
play. Agreed with the user on 2026-12-01 in a brainstorming session, section by section. What building W1-W6 corrected
and what planning W4-W6 changed are at the end of this document.

A practice page that teaches a mode by playing it with you. It is a call-and-response drill over a chord loop: the app
plays one bar (MY TURN), you play it back three times over the same chord (YOUR TURN). There are ten exercises, each
built around the note that makes the mode sound the way it does, and the rhythm gets busier from one to the next while
the tempo stays put. The tab shows each note's name and interval from the chord root. Listening is optional: the app
can hear your answer, mark each note, and keep a history and a tempo ladder.

The format was suggested by a YouTube Lydian workout (akorculuk, "Lydian Mode Guitar Workout · A Lydian · With Tab").
Its call-and-response structure and interval labels are the idea taken. The exercises are our own: pattern families
written from theory and generated for any mode, plus a hand-written finale for each.

Built on what the app already has: the scale list in `MusicTheoryService`, chords as degrees and
`progressionToScore` from the progression page, the composer's `ScoreDoc` and alphaTab player, the fretboard, the
note-bounds overlay behind the scale highlight, and the Basic Pitch detector from transcription.

## Decisions

| # | Question | Decision |
|---|---|---|
| 1 | Scope of the first version | The whole workout, plus listening: generated exercises, call-and-response playback, interval labels and colours, "Hear it" against a familiar scale, and the app listening on YOUR TURN. |
| 2 | Where the exercises come from | Pattern families generated for any mode, key and loop, **plus one hand-written finale per mode**. |
| 3 | Which modes | The 7 diatonic modes, the 7 melodic minor modes and the 7 harmonic minor modes: 21. |
| 4 | What chords the workout plays over | Each mode ships a four-chord loop, written with its finale. You can change any chord; exercises 1-9 re-fit, and the finale plays only over the shipped loop. |
| 5 | Instruments | Guitar and bass, in the app's tunings. |
| 6 | Where on the neck | The generator picks a position per exercise. |
| 7 | How the app listens | Both: a live pitch tracker lights notes as you play, and Basic Pitch on the recorded bar gives the verdict. |
| 8 | What is kept | Every run, with its marks, and a tempo ladder that opens a faster tempo when you pass an exercise. |

## Part 1: The mode data and the generator

**Each mode has a hand-written entry** in reference data (`mode-workouts.data.ts`, split by family if it nears the
1000-line cap):

```
ModeWorkoutData {
  modeId        // an existing scale id: 'lydian', 'lydianDominant', 'phrygianDominantMode', ...
  compareWith   // the familiar scale it is heard against: 'ionian' for Lydian
  loop          // four ChordSlots, as degrees (models/progression.model.ts)
  finale        // one written bar per loop chord: scale degrees, octaves and rhythms
}
```

- **The characteristic notes are derived, never typed:** the intervals the mode has and `compareWith` lacks. They
  cannot drift from the interval arrays, which `CLAUDE.md` says are never edited.
- **Ids:** the scale list has two near-duplicates, `phrygianDominant` (exotic) beside `phrygianDominantMode`, and
  `melodicMinor` beside `melodicMinorMode1`. The workout uses the mode-family ids, so a mode's neighbours are its own
  family.
- **The loop** is chosen so the characteristic note sits on top of a chord that lacks it *and* inside a chord that
  holds it, wherever the mode allows both. Lydian's is I - II - I - vii (in A: A - B - A - G♯m). The chord changes every
  four bars, so each chord gets one call and its three answers.
- **The finale** is written against the shipped loop only. Over an edited loop, a generated exercise at the finale's
  rhythm level stands in for it, and the list says so.

**The characteristic notes, derived:**

| Family | Mode | Compared with | Characteristic note |
|---|---|---|---|
| Diatonic | Ionian | Lydian | ♮4 |
| | Dorian | Aeolian | ♮6 |
| | Phrygian | Aeolian | ♭2 |
| | Lydian | Ionian | ♯4 |
| | Mixolydian | Ionian | ♭7 |
| | Aeolian | Dorian | ♭6 |
| | Locrian | Phrygian | ♭5 |
| Melodic minor | Melodic Minor | Dorian | ♮7 |
| | Dorian ♭2 | Dorian | ♭2 |
| | Lydian Augmented | Lydian | ♯5 |
| | Lydian Dominant | Mixolydian | ♯4 |
| | Mixolydian ♭6 | Mixolydian | ♭6 |
| | Locrian ♮2 | Locrian | ♮2 |
| | Super Locrian | Locrian | ♭4 (sounds as a major 3rd) |
| Harmonic minor | Harmonic Minor | Aeolian | ♮7 |
| | Locrian ♮6 | Locrian | ♮6 |
| | Ionian Augmented | Ionian | ♯5 |
| | Dorian ♯4 | Dorian | ♯4 |
| | Phrygian Dominant | Phrygian | ♮3 |
| | Lydian ♯2 | Lydian | ♯2 |
| | Ultra Locrian | Super Locrian | 𝄫7 |

Every mode differs from its comparison by exactly one note, which is why these comparisons were chosen. Super Locrian's
and Ultra Locrian's notes are spelled by degree (♭4, 𝄫7), not by sound, so the spelling code has to carry those
letters through.

**A workout is derived from its inputs, never stored:** mode, tonic, loop, instrument and tuning, tempo, and
`generatorVersion`. The same inputs give the same tab, exactly, so the history (Part 4) stores only those inputs. The
generator is pure, named for what it returns (`modeWorkoutScore`, `exerciseLine`), with no Angular and no alphaTab.

**Ten exercises of 16 bars each.** A count-in bar comes first. Each loop chord gets four bars: one call bar, then three
response bars in which the exercise track rests and the chords keep playing. The rhythm level rises through the
exercises (quarters, eighths, triplets, sixteenths, sextuplets in the finale) while the tempo stays where it is set.

**The pattern families**, each a pure function from the mode data, a chord and a rhythm level to pitches:

1. Step into the characteristic note and resolve it to its neighbouring chord tone.
2. Descend through it from the 5th.
3. The triad that holds it, played over the tonic chord.
4. Triad pairs: that triad and its neighbour.
5. An arpeggio with it on top: a sweep on guitar, a plain arpeggio on bass.
6. Seventh arpeggios of the loop chords.
7. The pentatonic plus the characteristic notes.
8. A substitute pentatonic: one built on another degree that holds the characteristic note.
9. An enclosure around it.
10. The finale (hand-written).

**A family that cannot be built in a mode is replaced, never forced.** The harmonic minor modes hold no pentatonic
that contains their characteristic note. When a family has no form, or cannot be fingered on the tuning, the nearest
earlier family whose own exercise is at a different rhythm, and which has not already stood in, takes the slot, and the
list says why. (Corrected by W1: the next family would repeat one exercise at one rhythm.)

**Fingering:** the notes are placed by string and fret in five-fret position windows (decision 6). Each call bar gets
the cheapest window by a dynamic-programming pass that keeps string crossings and fret moves to a minimum. A second pass
charges for every fret the hand shifts between bars, so an exercise stays in one position when it can. (Corrected by
W1: one window per exercise could not hold four chords' sweeps.) A sweep is held to one note per string within a bar.
Bass has its own range.

**The output is a `ScoreDoc` with two tracks:** the exercise, with its tuning so it engraves as tab, and the chords,
through `progressionToScore`. The composer's player and Open in Composer take it with nothing extra.

## Part 2: The page and playback

*Building W2 changed parts of this: see "What building W2 corrected" at the end.*

**A new standalone page at `/workout`:**

```
┌ Mode [Lydian ▾]  Key [A ▾]  Guitar · Standard ▾  ♩=[100]   Hear it   Open in Composer ┐
│ Loop:  [A] [B] [A] [G#m]   ✎                                                         │
├ Exercises ─────────────┬──────────────────────────────────────────────────────────────┤
│ 1 ♯4 and resolve  ✓100 │  ┌ MY TURN ─────┐  YOUR TURN    YOUR TURN    YOUR TURN        │
│ 2 Down from 5     ✓90  │  │ T 4  6  7  4 │  𝄽           𝄽            𝄽               │
│ 3 Triad over I    ·    │  │   E  D♯ E  …  │  • • • •     • • • •      • • • •          │
│ …                      │  └──────────────┘                                           │
│ 10 Finale              │  [fretboard: the mode in this exercise's window, the        │
│                        │   sounding note lit]                                        │
└────────────────────────┴──────────────────────────────────────────────────────────────┘
```

- **Hear it** comes first: over the tonic chord, it plays `compareWith` up and down, then the mode, marking the
  characteristic note as it sounds. You hear the difference before you practise it.
- **Playback** is the composer's alphaTab player, mounted hidden by this page: count-in, metronome, loop and a guitar
  that sounds like one, without building them again. Space plays and pauses. Play one exercise, loop it, or run all
  ten. Songwriting S2 designs the same hidden player and is not built yet; **whichever of the two lands first builds it
  as a shared piece**, and the other uses it.
- **The turn frame** is a rectangle over the current bar, from alphaTab's bounds lookup, the mechanism the caret and
  the scale highlight already use: yellow and labelled MY TURN on a call bar, green and labelled YOUR TURN on a
  response bar.
- **Under each note,** the beat's `lyrics` carries its name and its interval from the chord root: `D♯ ♯4`.
- **Note colours follow the app's scheme**, not a colour per interval: the chord root red, other chord tones blue,
  other mode notes neutral, the characteristic note amber. It is marked ◆ over a chord that lacks it and ◇ where it is
  a chord tone. The label gives the exact interval; the colour says chord tone or tension.
  - The colours are set on alphaTab's per-note style, on the rendered model only, so `ScoreDoc` grows no colour field.
  - **W2 opens by checking that alphaTab 1.8 colours a tab fret number.** If it does not, the colour is drawn as marks
    over the note heads, as `scale-highlight.ts` draws its marks.
- **Pick direction** (⊓ down, V up) is the beat's existing `pickStroke` effect. Guitar only.
- **Changing the loop:** ✎ opens the progression palette's chord vocabulary (`chordVocabulary`). A changed loop
  regenerates exercises 1-9, the finale's slot shows "written for the shipped loop" with a generated stand-in, and
  Reset brings the shipped loop back.
- **The fretboard** is the existing `FretboardComponent`, showing the mode in the exercise's position window and
  lighting each note as it sounds, so the tab and the neck read together.
- **Open in Composer** sends the workout as an ordinary, editable composition.

## Part 3: Listening

**Your choice to turn on.** A **Listen** button asks for the microphone, with echo cancellation, noise suppression and
automatic gain off, because they mangle a guitar's sound. If you refuse or have no mic, listening stays off and the
workout plays as before.

**Set-up, once per device:**
- **Headphones are asked for.** The chord track plays through YOUR TURN, and through speakers it would reach the mic.
- **Calibration:** play one note along with 8 clicks. The median offset is the round-trip delay; a few seconds of
  silence set the noise floor. Both are stored per device. If calibration still hears the chord track, it says so and
  suggests headphones.

**The live tracker is for feel only:**
- YIN in an `AudioWorklet`, 2048-sample windows: long enough for a bass's low E (41 Hz, two cycles in about 42 ms),
  with an energy-based onset detector. It emits `{ midi, time }` events.
- During YOUR TURN the call bar's notes light again one by one as you play the expected next note: green for a hit, red
  for a wrong pitch.
- It never decides a score.

**The per-bar verdict decides the score:**
- Each YOUR TURN bar is recorded with a beat of margin either side and sent to the existing Basic Pitch worker
  (`WorkerDetector`) as the bar ends. Always in the browser, never the server: a round trip per bar is too slow.
- The detected notes are aligned against the call by a sequence alignment that matches pitch and costs timing.
- Each expected note is **right** (pitch right, onset within 35% of the gap to the next note), **early** or **late**
  (pitch right, outside that window), **wrong pitch**, or **missed**. Extra notes are counted apart.
- Each response bar gets a row of dots under it, one per expected note; the verdict replaces the live marks.
- **Bar accuracy** is the share of notes right. Timing is reported separately.

**When things fail:**
- No detector worker (no WebGL, say): live lighting only, and the verdict reads "unavailable", never a score.
- A verdict slower than a bar: verdicts queue and arrive late, but always land on their own attempt.
- **To measure while building:** Basic Pitch on a 3.6-second clip has to finish within a bar, 2.4 s at 100 BPM. If it
  does not, that is recorded, and verdicts trail by more than a bar.

## Part 4: Progress and the tempo ladder

**Every run is kept,** in a new IndexedDB store, `workout-runs`, through `indexed-db.ts`, its database name behind an
injection token so specs never touch the real one:

```
WorkoutRun { id, startedAt, inputs: { modeId, tonic, loop, instrument, tuning, tempo, generatorVersion },
             exercise, listened, attempts: [{ bar, chordIndex, marks[], accuracy, meanOffsetMs }],
             accuracy | null }
```

- **A run without listening is kept as "practised"**, with no score. It counts as time spent and never moves the ladder.
- **Progress is per mode, exercise and instrument, not per key.** A key is a transposition; each run records its key.

**The tempo ladder:**
- Steps of 10 BPM from 60.
- **A step is passed** when the whole exercise scores 90% or better with no bar under 75%. The next step opens and
  becomes that exercise's default tempo.
- **Any tempo can still be typed.** A run off the ladder is scored and kept, but does not move you up.
- **No exercise is ever locked.** All ten can always be played.

**What you see:**
- The exercise list shows each exercise's highest passed step (`✓100`).
- **History** for an exercise lists its runs with tempo, accuracy and timing, and a small accuracy trend. Opening a run
  rebuilds its tab from the stored inputs and puts that attempt's marks back. If the generator has changed since, it
  shows the numbers only.
- **Clear history**, for one exercise or all, asks first and says it cannot be undone.

**When the generator changes,** old runs keep their version, and ladder steps carry over: a step is only a tempo.

## Part 5: Build order and testing

History and the ladder need scores, and scores come from listening, so listening comes before them.

| | Milestone | Ships |
|---|---|---|
| W1 | **Generator** | The 21 modes' data with `compareWith` and loops; characteristic notes derived; the nine families; fingering for guitar and bass; the workout as a `ScoreDoc`. Pure, no page. |
| W2 | **The page** | Opens with the alphaTab colour check. Rendering and playback (and the shared hidden player, if songwriting S2 has not built it), turn frames, labels, colours, Hear it, the fretboard, loop editing, Open in Composer. Exercise 10 is generated until W3. |
| W3 | **Finales** | 21 hand-written finales, each checked by ear. |
| W4 | **Listening** | Mic and calibration, the YIN worklet, the per-bar Basic Pitch verdict, the marks. |
| W5 | **History and ladder** | `workout-runs`, the ladder rules, the History view, Clear history. |
| W6 | **Tuning listening** | Part 6: corrections that score, Save takes, the takes fixture and its spec; then, with the user's takes, the tuning. |

**Testing** (Jasmine, beside each module; nothing on DOM structure or styling):
- **The generator,** for every mode × family × loop chord, on guitar and on bass:
  - every note is in the mode, unless the family declares it an approach tone;
  - every family that promises the characteristic note contains it;
  - every fret is in range, and a position window spans no more than 4 frets;
  - a sweep has one note per string;
  - each bar sums to its meter;
  - the same inputs give a deep-equal score.
- **The characteristic-note table above,** asserted against hand-written answers, including the ♭4 and 𝄫7 spellings.
- **Alignment and verdict:** pure specs on made-up detections, plus recorded guitar and bass takes as fixtures, after
  `harmonic-eval/real-detections.fixture.ts`.
- **The YIN core** as a pure function, on generated tones, plucked as well as sine, down to 41 Hz.
- **The ladder rules,** pure.
- **Hand checks:** an ear check of every loop and finale; listening with a real guitar and bass on headphones;
  calibration on two devices; the Basic Pitch speed check from Part 3. A check that cannot be performed (the built-in
  browser pane may have no microphone) is recorded as not performed, never as passed.

## Part 6: Tuning listening (W6)

Added on 2026-12-02, after W5. The ladder is only as fair as the verdicts under it, and every verdict so far has been
of a synthesized mic: W4's plan said to tune nothing before real takes, and asked for them by hand. W6 makes taking
them part of the page, and gives the player the last word on what they played.

| # | Question | Decision (the user's, 2026-12-02) |
|---|---|---|
| 1 | What W6 is | **Tune listening**, over a progress overview and teaching handouts. |
| 2 | How a take gets from playing into a fixture | A **Save takes** button on a run under review downloads one file; a script turns a folder of them into the fixture. |
| 3 | How the truth is recorded | **The player corrects the marks in the review**; the marks as they stand are the truth. |
| 4 | Whether a correction counts | **Yes**: the run, and the ladder, are scored by it, and the run says it was corrected. |

**What listening keeps.** Each response judged keeps the audio Basic Pitch was given - the bar, a beat either side, at
22.05 kHz - what it reported, the lead and the calibrated latency, on its pass. The page holds them for the latest
five runs listened to, in memory: a few megabytes a run, never stored, gone on reload.

**Correcting.** A run under review lists the shown response's notes in the stage's mark colours; choosing one, a
palette - Right, Early, Late, Wrong note, Missed, As heard - sets what was played. The correction becomes the verdict:
the response's accuracy, the run's score and the ladder follow, and the marks listening gave are kept beside it
(`heardMarks`). History says how many notes were corrected: "86% · 2 corrected". Only a response with a verdict can be corrected.

**A take** is one JSON file: the run's inputs, the mic's name, and for each response its bar as the listener had it,
what Basic Pitch reported (`[onsetSec, midi, durationSec, confidence]`), the marks heard, the truth, and the audio as
16-bit PCM in base64. The audio is the player's and stays out of the repository. `tools/workout-takes-fixture.cjs`
writes a folder of takes to `real-takes.fixture.ts` without it: what Basic Pitch reported is enough to judge a take
again, so the specs run with no audio, model or GPU - as `real-detections.fixture.ts` keeps a real recording.

**The spec** (`real-takes.spec.ts`) judges every note of every take again with today's verdict and today's windows
(`onTimeWindowSecOf`), and holds it to the truth. A note that cannot be got right without breaking another goes in
its `KNOWN_LIMITS`, with why, rather than being over-fitted. What can be tuned against it: `COST` in `verdict.ts`,
`ON_TIME_SHARE`, and - on the frozen detections' confidence and duration - a filter before alignment, if takes show
one is needed. Basic Pitch's own thresholds are out of reach of frozen detections and out of W6.

## What building W1 corrected

W1 landed on 2026-12-01 as six code commits, test first, to the plan, and this record. The plan's code had been run before the plan was
written. Suite: **4,645 specs, 0 failures**, against a baseline of 4,484.

1. **Fingering is per call bar, with a shift penalty**, not one window per exercise (Part 1, corrected above). In A
   Lydian on guitar every exercise still keeps one window.
2. **The arpeggio keeps a third between its top chord tone and the characteristic note.** With only a step there, a
   sweep needs a six-fret reach. Every mode now sweeps in one position except Ultra Locrian, whose tonic sweep is a
   diminished seventh.
3. **The substitute pentatonic tries major, minor, minor 6 and dominant.** With major and minor alone every melodic
   minor mode lost it; now only the harmonic minor modes do.
4. **A stand-in is the nearest earlier family at a different rhythm that has not already stood in** (Part 1, corrected
   above). A family that cannot be fingered counts as having no form.
5. **The diatonic loops are written for how each mode is usually heard**, such as Mixolydian I - ♭VII - I - v and
   Phrygian i - ♭II - i - ♭vii. The minor-family loops follow the rule in `mode-workout.data.ts`.
6. **A workout is 170 bars:** each of the ten exercises is a lead-in rest bar carrying its section marker, then 16 bars.

`ModeWorkoutData` has no `finale` field yet; W3 adds it with the finales.

**Stand-ins, as built** (the same in all 12 keys; the other 14 modes need none):

| Mode | Instrument | Exercise | Replaced by |
|---|---|---|---|
| Harmonic Minor, Locrian ♮6, Ionian Augmented, Dorian ♯4, Lydian ♯2 | both | 8, substitute pentatonic | seventh arpeggios |
| Phrygian Dominant | both | 7, pentatonic plus | seventh arpeggios |
| | both | 8, substitute pentatonic | arpeggio on top |
| Ultra Locrian | guitar | 5, sweep | triad pairs |
| | both | 7, pentatonic plus | seventh arpeggios |
| | guitar | 8, substitute pentatonic | the triad that holds it |
| | bass | 8, substitute pentatonic | arpeggio on top |

**Hand check (plan Task 8): not performed.** The ear check of the 21 loops needs a listener; it is owed. Play each
loop in A on the Progression page from `mode-workout.data.ts`. A loop that changes after W1 is on `main` bumps
`MODE_WORKOUT_GENERATOR_VERSION`.

## What building W2 corrected

W2 landed on 2026-12-01 as ten code commits, test first, to the plan, and this record. The plan's code had been run
before the plan was written, and the branch was checked line for line against it. Suite: **4,686 specs, 0 failures**,
against W1's 4,645. The page is its own lazy chunk, `/workout`, about 45 kB.

1. **The page draws one exercise at a time,** a 17-bar slice of the workout, **in its own alphaTab instance** - a
   component-level `AlphaTabService`, the transcription review's pattern. There is no hidden player, shared or
   otherwise; songwriting S2 can take the same pattern.
2. **Labels are above the tab,** where alphaTab draws a beat's lyrics, not under it.
3. **The neck is a new component, above the score,** not `FretboardComponent` under it: 17 bars run to four systems,
   and the score scrolls in its own box so the neck stays in sight.
4. **The metronome toggle is the count-in:** the lead-in bar of rest is the count. There is no separate count-in.
5. **Only the exercise track is drawn.** The chords still sound - alphaTab builds its MIDI from every track - and the
   turn frame names the chord: `MY TURN · B Maj`.

Also settled while building: a loop holds the mode's own triads and sevenths (the user's choice); Open in Composer sends
the exercise on screen (the user's choice); `playerFinished` fires on every pass while looping, so run-all ignores it
then; the bass tuning table is written an octave above sounding and the workout shifts it down; section markers are
hidden in the render, where they collide with the labels; Hear it plays both scales over the mode's tonic triad.

**Hand check (plan Task 11): browser checks performed, listening not.** Colours, labels, frames, the neck, Space, stop,
loop, run-all, bass Hear it, loop editing and Open in Composer were each checked in the browser. No one has listened:
the chord level under the guitar and the metronome lead-in as a count-in are owed by ear, with the 21 loops from W1.

## What building W3 corrected

W3 landed on 2026-12-01 as four code commits, test first, to the plan, and this record. Every task had been run from a
clean tree before the plan was written, and the branch matched that run file for file. Suite: **4,782 specs, 0
failures**, against W2's 4,686. The `/workout` chunk is about 52 kB.

1. **Octaves are written into the degrees,** not beside them: 8 is the tonic an octave up, 0 the seventh below. The
   generator places a finale in the instrument's register - the octave whose average pitch is nearest the centre, then
   one down, then one up - so no finale carries an octave of its own, and one line serves every key on guitar and bass.
2. **An exercise's kind is `ExerciseKind`,** the nine families plus `'finale'`, rather than a tenth family: the
   families each build a cell, and a finale has none.
3. **Every note carries its own value** (`NoteValue`). A generated bar spells its rhythm level out note by note; a
   finale bar mixes sextuplets, eighths and a held quarter or half.

Also settled while building: finale bars are runs with landings, 12-18 notes, and draw on the workout's own ideas (the
user's choices); each is written as a line such as `6: 1 2 3 5 4 3 | 6: 5 6 7 8 7 6 | 2: 5 3 | 1: 4`, read strictly
by `finaleBarOf`; a spec holds every finale to 4/4, the characteristic note in every bar, landings on a chord tone or
the note itself, and a nine-step span; over an edited loop triad pairs in sextuplets stand in, and the list says the
finale is written for the shipped loop; `sameLoopChord` moved into the data module; the generator version is 2.

**Hand check (plan Task 6): performed by the user, 2026-12-01.** After listening to the finales on the page, using the
plan's Task 6 table, the user's verdict was "lgtm"; no line was rewritten. The browser checks in plan Task 5 were each
performed too - the finale's title, its mixed values and ◆ landing, the stand-in over an edited loop, Reset loop, and
bass. The 21 loops from W1 and W2's listen-through (chord level, the metronome lead-in as count-in) were offered in the
same pass but not reported on separately, so they stay recorded as owed.

## What planning W4 changed

W4 was planned on 2026-12-01 with its code run first: fourteen tasks, test first, each committed in a worktree, then
the page driven in the browser with a synthesized stand-in mic. No real microphone has been used yet.

**The stage (the user's decision, 2026-12-01).** Asked about the video's interface, the user chose to fold it into W4
and to build the video's stage: one big bar at a time, drawn by the app, with a header strip (exercise n/10 and title,
chord, next chord, BPM), MY TURN or YOUR TURN with a 1-2-3 attempt counter, a large chord letter, a NEXT preview and a
ten-exercise progress strip. alphaTab still plays the sound, from a score kept offstage; **Stage | Tab** switches to
the full tab, and Open in Composer still sends the whole exercise. The listening marks (Part 3) are drawn on the
stage: a row of dots under each response's notes and a graded circle per attempt.

**Corrections to Part 3:**
1. **YIN runs in a Web Worker, not the `AudioWorklet`.** Angular's build cannot bundle a worklet module, so the worklet
   is a few lines of inline JavaScript that only captures, and hands timed blocks to the listening worker over a
   `MessagePort`.
2. **The tracker works at 22,050 Hz.** 2,048 samples at 48 kHz (43 ms) cannot hold two periods of 41 Hz; at 22,050 Hz
   they are 93 ms and reach 38 Hz. It is Basic Pitch's rate too, so the worker keeps one resampled stream - through a
   streaming windowed-sinc filter, since an `OfflineAudioContext` aliases - for both.
3. **Calibration's answers are timed by Basic Pitch,** not the live tracker, whose onsets trail by up to about 46 ms;
   the verdicts come from Basic Pitch, so any lean in its onsets is measured out. Calibration plays as five bars at
   90 BPM through the workout's own player: quiet, the loop's chord (bleed), eight clicks, room.
4. **Every played note belongs to exactly one bar.** The beat of margin either side of a slice overlaps the next
   response; the line between two responses falls halfway from one's last note to the next's first, and half a beat
   out beside a call.
5. **A bar stopped part way is "unavailable",** never scored or missed - not only when the detector is missing.
6. **Live marks forgive the tracker:** a ringing note, a note caught from a neighbour in the call, and a skipped note
   in a fast run change nothing or catch up; only a pitch the call does not hold is red.

**Measured (Part 3's speed check, on the stand-in):** Basic Pitch took about 30-170 ms a bar on WebGL against 2.4 s a
bar at 100 BPM; 845 ms for the first, model load included. Injected mistakes in exercise 1 came back exactly; the
finale played as written scored 87-100% a bar, every loss a ringing semitone neighbour on a synthetic tone. Nothing is
tuned until real guitar and bass takes are frozen as fixtures (plan Task 16). The real-mic hand checks (plan Task 17)
are owed.

**After a stop the stage holds the last bar played** (the user's choice, 2026-12-01). Proving found that the stage went
back to its lead-in when the player stopped - alphaTab puts itself back at the start - taking the marks of what was
just played off screen. It now keeps the last bar past the lead-in that played, with its dots, circles and verdict
line, until Play is pressed again or the exercise or tempo changes.

## What building W4 corrected

W4 landed on 2026-12-01 as fourteen code commits, test first, to the plan, one fix found while verifying it, and this
record. The user asked for it to be run to the end overnight and for decisions to be made as needed; the two below
were made that way. Every task's spec failed first and then passed with the plan's counts, and the branch matched the
proven run file for file before the fix. Suite: **4,884 specs, 0 failures**, against W3's 4,782. The `/workout` chunk
is about 94 kB (52 kB after W3); the listening worker is its own 6 kB chunk.

1. **The verdict line spoke of the wrong attempt on a second pass.** It took the highest-numbered attempt with a
   verdict, so stopping part way through attempt 1 showed attempt 3's result from the run before. It now speaks of the
   attempt on screen once its verdict lands, else the one before it, never a later one; over a call, the latest of
   its three. Found by plan Task 15's check 6; fixed test first (`fix: Speak of the attempt on screen...`). Each
   attempt's circle still shows its latest verdict, which for attempts not yet played again is the pass before's, until
   its bar begins and the circle turns pending.
2. **The listening worker is not in the build until the page reaches the listener** (Task 14), not at Task 12 as the
   plan first said; the plan's Task 12 and 14 now say so.

**Plan Task 15 (verification), performed 2026-12-01 in the browser pane with the plan's synthesized stand-in mic:** the
stage opened as described; the playhead ran and lit the sounding note; Tab and Stage switched; the finale's two
sextuplet brackets stood clear of the pick strokes. Calibration measured 97 ms (80 ms injected). Exercise 1 at 100 BPM
with the plan's three mistakes came back exactly - wrong, missed, late by 303 ms - and nothing else; verdicts took 38-89
ms on WebGL. At the run's end the stage held its last bar with its marks; stopped part way, it held that bar with "no
verdict - Stopped before the bar ended." (after the fix above), and Play went back to the lead-in.

**Owed by hand - not performed, never passed:**
- **Plan Task 16, real takes as fixtures:** recording the user's guitar and bass, freezing Basic Pitch's detections and
  speccing the verdicts against them. Nothing in `verdict.ts` or the live marks has been tuned; the only takes so far
  are synthetic.
- **Plan Task 17, the hand checks:** a real guitar on headphones, a real bass, bleed on speakers, two devices, the mic
  refused, the speed on the user's machine, and the stage read at playing distance. No real microphone has been used.
- From W1-W2, still: the 21 loops' ear check and the page listen-through.

## What planning W5 changed

W5 was planned on 2026-12-02 with its code run first: nine tasks, test first, each committed in a worktree, then the
page driven in the browser with W4's synthesized stand-in mic. No real playing has been scored yet.

**Three decisions were the user's (2026-12-02):**
1. **The ladder offers its step; it never sets the tempo.** Part 4 said a passed step "becomes that exercise's default
   tempo", but the page has one tempo for all ten exercises. A **Ladder ♩ 80** button beside the tempo box sets the
   exercise's next step in one click; nothing moves the tempo unasked, and All ten keeps one tempo.
2. **Any step counts.** A pass at 90 with nothing passed before is a pass at 90, and 100 opens; only a tempo between
   steps, such as 95, is off the ladder. Climbing from 60 one step at a time would be 21 modes x 10 exercises x 2
   instruments of it.
3. **A run stopped part way is kept, marked stopped,** with the responses that were judged - never scored as a whole,
   never moving the ladder.

**Corrections to Part 4:**
1. **A run is one pass of one exercise,** counted as the listener counts passes: until the loop comes round, Stop, the
   end, another exercise or tempo, or the page is left. The listener reports each once every verdict of it has landed;
   one that never reached its first response is not a run.
2. **The ladder is derived from the runs, never stored.** Generator changes carry every step over, as Part 4 says, and
   clearing an exercise's history clears its ladder; the confirmation says so.
3. **"Clear all" is all ten exercises of the mode and instrument on screen,** not every mode's history.
4. **The finale's stand-in moves no ladder:** over an edited loop, exercise 10 is not the finale.
5. **A run's inputs also carry its tuning's id and whether the loop was edited,** so opening it puts the page back
   exactly.
6. **History is a third display beside Stage and Tab,** for the exercise on screen. Opening a run puts its workout back
   on the page and its verdicts on the stage, with each response as a graded cell under its chord to step through.

**Measured while proving (the stand-in mic):** a run played as written at 100 BPM scored 100% and passed; one at 110
with a response at 50% scored 96% and did not pass, the floor holding; runs came back after a reload; All ten and Loop
kept one run per exercise and per pass. The `/workout` chunk grows to about 118 kB; the first bundle is unchanged, once
the dates were formatted with `Intl` rather than Angular's `DatePipe`, which had put 9 kB into it. The ladder's lines
are only as good as the verdicts under them, which wait on W4's real takes (W4 plan Task 16); W5's own hand checks are
its plan's Task 11.

## What building W5 corrected

W5 landed on 2026-12-02 as nine code commits, test first, to the plan, and this record; the user asked for it to be
run once the plan was on main. The commits are the ones the plan was proven with, put onto the plan's own commit
unchanged: the client matched the proven branch file for file. Suite: **4,932 specs, 0 failures**, against W4's 4,884;
the app and the specs type-check. The `/workout` chunk is 117.6 kB (94 kB after W4); the first bundle is unchanged at
823.42 kB. No code changed while verifying.

**Plan Task 10 (verification), performed 2026-12-02 in the browser pane with W4's stand-in mic,** calibrated at 85 ms
(80 injected). All nine checks came out as the plan says, except one wording:
1. **A run's timing read "13 ms late", not "On time".** Both listened runs were 13 ms late on average; "On time" is
   under 10 ms either way, so it reads the stand-in's sync on the day, not the scoring - while proving, the same run
   came in under 10. The plan's check 6 now says timing is a mean offset, "On time" only within 10 ms.

Seen in passing, older than W5 and not changed: **Play pressed while All ten's score is still loading does nothing.**
The player is not ready until alphaTab has laid out all ten exercises; a second press plays. W2's score player, not
W5's code. Calibrating made no run; a play stopped before the first response made none either, as designed.

**Owed by hand - not performed, never passed:**
- **Plan Task 11, W5's hand checks:** a real pass on guitar, the ladder over a session, the history read by eye after
  a dozen runs, a review of a run with mistakes, and bass's ladder apart from guitar's. No real playing has been
  scored, and the ladder's lines are only as good as verdicts that are not yet tuned.
- From W4: Task 16 (real takes as fixtures) and Task 17 (the real-microphone checks).
- From W1-W2: the 21 loops' ear check and the page listen-through.

## What planning W6 changed

W6 was planned on 2026-12-02 with its code run first: six tasks, test first, each committed in a worktree, then the
page driven in the browser with W4's stand-in mic. Its point - tuning against real takes - is not done: there are none
yet.

**Corrections to Part 6 while proving it:**
1. **Basic Pitch is given its audio, not lent it.** `WorkerDetector` transfers the slice's buffer to its worker, so the
   first take kept empty audio - 0 samples - though the verdicts were right. The listener now keeps a copy before
   detecting. The listener spec missed it because its stand-in detector lent; it now transfers as the real one does.
2. **The browser pane saves no downloads.** Save takes was checked by the file it builds - 2.5 MB, all twelve responses
   with their audio - read back in the page; the fixture script was run on that take with its audio cut short.
3. **The fixture holds a stand-in until there are real takes:** exercise 1 at 100 BPM, W4's three planted mistakes
   (a wrong note, a skipped one, one 300 ms late), all heard as played. It proves the path, not the tuning; the user's
   takes replace it.
4. **History did not say a run was corrected.** The proof counted corrections but never showed them; found while
   writing the plan, added test first to its Task 5, and not yet seen in the browser.

**Measured while proving (the stand-in mic):** calibration 87 ms; the planted mistakes came back exactly - wrong,
missed, late - and nothing else; each response held 79,380 samples (3.6 s); a correction of the wrong note to right
took the run from 94% to 96% and its cell from poor to good, and As heard put it back; after a reload the run could
still be corrected and Save takes said its audio was gone. Suite: **4,958 specs**. No real take has been played.

## What building W6 corrected

W6's code landed on 2026-12-02 as six commits, test first, to the plan (its Tasks 1-6), and this record; the user asked
for it to be run once the plan was on main. The commits are the ones the plan was proven with, put onto the plan's own
commit unchanged: the client matched the proven branch file for file. Suite: **4,958 specs, 0 failures**, against
W5's 4,932; the app and the specs type-check. The `/workout` chunk is 126.4 kB (117.6 kB after W5); the first bundle
is unchanged at 823.42 kB. No code changed while verifying.

**Plan Task 7 (verification), performed 2026-12-02 in the browser pane with W4's stand-in mic,** calibrated at 110 ms.
All six checks came out as the plan says:
1. Exercise 1 at 100 BPM with the three planted mistakes: one run at 94%, marked wrong, missed and late - those, and
   nothing else.
2. Each of its twelve responses held 79,380 samples of audio and what Basic Pitch reported (5 or 6 notes).
3. Opened: the first response's four notes in the mark colours, the second red; the palette with As heard disabled.
4. The second note set Right: 96%, and History read "96% ✓ · 1 corrected" - the count added while planning, now seen.
   As heard: 94% again, nothing corrected.
5. Save takes built `take-lydian-ex1-100bpm-2026-12-02-1551.json`, 2.55 MB, twelve responses each with audio,
   detections, the marks heard and the truth; read back in the page, since the pane saves no downloads. The mic's
   label was empty - the stand-in has none - so the take's `device` is null.
6. Reloaded: the run was there and could still be corrected (96% again); Save takes disabled, its title saying why.

Seen in passing, not W6's and not changed:
- **The 94% run passed ♩ = 100.** Its worst response was 75% - three of four - exactly W5's line, and 94% is over 90%.
  W5's rule as designed; worth knowing when reading a stand-in run's ✓.
- **alphaTab logs `InvalidStateError: cannot call stop without calling start first`** from its AudioWorklet output's
  pause - the error diagnosed in composer M2, a pause before its buffer source has started. Nothing on the page went
  wrong with it; W6 does not touch playback.

**Not done - the point of W6, and the user's:**
- **Plan Task 8, real takes:** exercises 1 and 10 of A Lydian at 80 and 100 BPM, as written and with called-out
  mistakes, on guitar and bass; corrected, saved outside the repository, frozen with the script. This replaces W4's
  Task 16. Until then `real-takes.fixture.ts` holds the stand-in take.
- **Plan Task 9, the tuning:** `ON_TIME_SHARE`, `COST`, perhaps a filter - only against those takes.
- **Plan Task 10, W6's hand checks**, and still from earlier: W5 Task 11, W4 Task 17 (the real-microphone checks), and
  W1-W2's loop ear check and listen-through.
