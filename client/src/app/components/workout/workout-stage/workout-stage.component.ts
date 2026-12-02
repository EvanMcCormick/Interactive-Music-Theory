import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  EventEmitter,
  Input,
  NgZone,
  OnChanges,
  OnDestroy,
  Output,
  SimpleChanges,
  inject
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Observable, Subscription } from 'rxjs';
import { WorkoutExercise } from '../../../models/mode-workout.model';
import { LiveMarks } from '../../../services/workout-listen/live-marks';
import { BarVerdict } from '../../../services/workout-listen/verdict';
import { AttemptVerdict } from '../../../services/workout-listen/workout-listener.service';
import {
  PlaybackClock,
  Stage,
  StageBar,
  StagePosition,
  StageTurn,
  clockTimeOf,
  stagePositionOf,
  stageProgressOf
} from '../../../services/workout-stage';

/** A bar of tab laid out for drawing: where its notes, strings, beats and brackets go. */
interface DrawnBar {
  width: number;
  height: number;
  /** Where the interval labels run, under the lowest string. */
  labelY: number;
  /** Where the listening dots run, under the labels. */
  dotY: number;
  strings: number[];
  beats: number[];
  notes: DrawnNote[];
  tuplets: { x1: number; x2: number; label: string; labelX: number }[];
}

interface DrawnNote {
  x: number;
  y: number;
  /** The note's share of the bar, for the playhead to light it. */
  at: number;
  fret: string;
  colour: string;
  interval: string;
  mark: string;
  pick: string;
}

/** A dot under a note of a YOUR TURN bar: its verdict, or while it is played, its live mark. */
export type DotMark = 'right' | 'early' | 'late' | 'wrong' | 'missed' | 'hit' | 'miss-live' | 'waiting';

/** One of the 1-2-3 circles: where it stands, and how that attempt went. */
export interface AttemptCircle {
  number: number;
  state: 'done' | 'current' | '';
  grade: 'good' | 'fair' | 'poor' | 'pending' | 'unavailable' | '';
  title: string;
}

/** Bar accuracy that reads as good, and as fair: the ladder's own lines (design, Part 4). */
const GOOD_ACCURACY = 0.9;
const FAIR_ACCURACY = 0.75;

/** What the stage shows for the bar the player is in: changes only when the bar does. */
interface Shown {
  bar: DrawnBar | null;
  next: DrawnBar | null;
  turn: StageTurn | null;
  /** The chord, split for the big letter: `G♯` and `min`. Hear it's lines have no letter. */
  letter: string;
  quality: string;
  chord: string;
  nextChord: string;
}

/** The tab's geometry, in the drawing's own units. */
const TAB = {
  width: 800,
  left: 28,
  right: 20,
  top: 58,
  stringGap: 26,
  bottom: 56,
  markY: 16,
  pickY: 33,
  tupletY: 46
} as const;

/** Space left of a note's start for its fret number to sit after the beat line, not on it. */
const NOTE_INSET = 16;

const PICK_GLYPHS: Readonly<Record<string, string>> = { down: '⊓', up: 'V', none: '' };

/**
 * The stage (W4): the exercise drawn the way the call-and-response video draws it - one big bar of tab at a time, the
 * turn and its attempt counter beside it, the chord as a big letter, the next call previewed under it and the ten
 * exercises as a strip along the bottom. The scrolling score still plays it, hidden; the stage follows its clock.
 *
 * Presentational: the page hands it the stage (`stageOf`) and the player's clock, and is told when a segment of the
 * strip is clicked. Between the clock's reports it moves its own playhead, on animation frames outside Angular's zone,
 * checking only itself.
 */
@Component({
  selector: 'app-workout-stage',
  standalone: true,
  imports: [NgTemplateOutlet],
  templateUrl: './workout-stage.component.html',
  styleUrls: ['./workout-stage.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class WorkoutStageComponent implements OnChanges, OnDestroy {
  @Input() stage: Stage | null = null;
  @Input() exercises: readonly WorkoutExercise[] = [];
  @Input() selection: number | 'hearIt' = 1;
  @Input() tempo = 60;
  @Input() stringCount = 6;
  @Input() clock: Observable<PlaybackClock> | null = null;
  /** Listening: the marks lit and the verdicts given, by view bar. */
  @Input() listening = false;
  @Input() live: Readonly<Record<number, LiveMarks>> = {};
  @Input() verdicts: Readonly<Record<number, AttemptVerdict>> = {};
  /** A bar to show while stopped, in place of the last one played: a kept run's response, under review (W5). */
  @Input() showBar: number | null = null;

  /** A segment of the strip clicked: an exercise's number, or Hear it. */
  @Output() readonly selected = new EventEmitter<number | 'hearIt'>();

  shown: Shown = blankShown();
  /** The playhead's x in the tab's units, or null when it is not drawn. */
  playheadX: number | null = null;
  /** The note the playhead is on, by index into the shown bar's notes. */
  litNote: number | null = null;
  /** How far through the exercise on screen, 0-1, for its segment of the strip. */
  progress = 0;
  /** Under the shown bar's notes, while listening on a YOUR TURN bar; else null. */
  dots: DotMark[] | null = null;
  circles: AttemptCircle[] = [1, 2, 3].map(number => ({ number, state: '', grade: '', title: '' }));
  /** The latest verdict on this call, in words. */
  verdictLine = '';
  /** The header's first line: `Exercise 3/10 · Sequences in threes`, or Hear it. */
  caption = '';

  private readonly changes = inject(ChangeDetectorRef);
  private readonly zone = inject(NgZone);
  private subscription: Subscription | null = null;
  private latest: PlaybackClock = { timeMs: 0, playing: false, stampMs: 0 };
  private frame: number | null = null;
  /** The view bar `shown` was drawn for; -1 before any. */
  private shownBar = -1;
  /**
   * The last bar past the lead-in that played, held on screen once the player stops - it puts itself back at the start -
   * so the marks of what was just played stay readable. Let go on Play, and for another exercise or tempo.
   */
  private heldBar: number | null = null;

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['clock']) {
      this.subscription?.unsubscribe();
      this.subscription = this.clock?.subscribe(clock => this.onClock(clock)) ?? null;
    }
    if (changes['exercises'] || changes['selection']) this.caption = this.captionOf();
    if (changes['stage'] || changes['stringCount']) {
      this.shownBar = -1;
      if (changes['stage']) this.heldBar = null;
      this.follow();
    } else if (changes['showBar']) {
      this.follow();
    }
    if (changes['live'] || changes['verdicts'] || changes['listening']) this.refreshMarks();
  }

  ngOnDestroy(): void {
    this.subscription?.unsubscribe();
    this.stopFrames();
  }

  select(selection: number | 'hearIt'): void {
    this.selected.emit(selection);
  }

  isCurrent(selection: number | 'hearIt'): boolean {
    return this.selection === selection;
  }

  private captionOf(): string {
    if (this.selection === 'hearIt') return 'Hear it';
    const exercise = this.exercises.find(candidate => candidate.number === this.selection);
    return exercise ? `Exercise ${exercise.number}/${this.exercises.length} · ${exercise.title}` : '';
  }

  private onClock(clock: PlaybackClock): void {
    if (clock.playing && !this.latest.playing) this.heldBar = null;
    this.latest = clock;
    if (clock.playing) this.startFrames();
    else this.stopFrames();
    this.follow();
  }

  private startFrames(): void {
    if (this.frame !== null) return;
    this.zone.runOutsideAngular(() => {
      const tick = (): void => {
        this.follow();
        this.frame = requestAnimationFrame(tick);
      };
      this.frame = requestAnimationFrame(tick);
    });
  }

  private stopFrames(): void {
    if (this.frame !== null) cancelAnimationFrame(this.frame);
    this.frame = null;
  }

  /** Moves the stage to where the clock is now: the bar, the playhead, the lit note and the strip. */
  private follow(): void {
    const stage = this.stage;
    const barCount = stage?.bars.length ?? 0;
    const position = stage ? stagePositionOf(clockTimeOf(this.latest, performance.now()), this.tempo, barCount) : null;
    let bar = position?.bar ?? 0;
    if (this.latest.playing) {
      if (bar > 0) this.heldBar = bar;
    } else if (this.showBar !== null) {
      bar = this.showBar;
    } else if (bar === 0) {
      // Stopped: the bar last played, or before any, the lead-in, waiting.
      bar = this.heldBar ?? 0;
    }
    if (bar !== this.shownBar) {
      this.shownBar = bar;
      this.shown = stage ? this.shownAt(stage, bar) : blankShown();
      this.refreshMarks();
    }
    this.placePlayhead(this.latest.playing ? position : null);
    this.progress = stageProgressOf(position, barCount);
    this.changes.detectChanges();
  }

  private placePlayhead(position: StagePosition | null): void {
    const drawn = this.shown.bar;
    if (!position || !drawn) {
      this.playheadX = null;
      this.litNote = null;
      return;
    }
    this.playheadX = TAB.left + position.fraction * innerWidth();
    let lit: number | null = null;
    drawn.notes.forEach((note, index) => {
      if (note.at <= position.fraction) lit = index;
    });
    this.litNote = lit;
  }

  /** The dots, the circles and the verdict line, for the bar shown and its call's three attempts. */
  private refreshMarks(): void {
    const turn = this.shown.turn;
    const bar = this.shownBar;
    const count = this.shown.bar?.notes.length ?? 0;
    this.dots = this.listening && turn?.tone === 'response' ? dotsOf(count, this.verdicts[bar], this.live[bar]) : null;

    // The call's three response bars: a call is followed by them, a response is `attempt` bars after its call.
    const call = turn?.tone === 'call' ? bar : turn?.attempt ? bar - turn.attempt : null;
    const verdictOf = (number: number): AttemptVerdict | undefined =>
      this.listening && call !== null ? this.verdicts[call + number] : undefined;
    this.circles = [1, 2, 3].map(number => {
      const state = !turn?.attempt ? '' : number < turn.attempt ? 'done' : number === turn.attempt ? 'current' : '';
      const verdict = verdictOf(number);
      return { number, state, grade: gradeOf(verdict), title: verdict?.state === 'done' ? `${Math.round(verdict.verdict.accuracy * 100)}%` : '' };
    });
    // The attempt on screen once its verdict is in, else the one before it - never a later one, which on a second
    // pass is the pass before's. Over a call, the latest of its three.
    const spoken = turn?.attempt ? [turn.attempt, turn.attempt - 1] : [3, 2, 1];
    this.verdictLine = spoken.map(number => attemptLineOf(number, verdictOf(number))).find(line => line !== '') ?? '';
  }

  private shownAt(stage: Stage, bar: number): Shown {
    const shownBar = stage.bars[bar] ?? null;
    const next = stage.next[bar] ?? null;
    const chord = shownBar?.chord ?? '';
    const split = /^([A-G][#♯b♭]?)\s*(.*)$/.exec(chord);
    return {
      bar: shownBar ? drawnBarOf(shownBar, this.stringCount) : null,
      next: next ? drawnBarOf(next, this.stringCount) : null,
      turn: stage.turns[bar] ?? null,
      letter: split?.[1] ?? '',
      quality: split ? split[2] : chord,
      chord,
      nextChord: next?.chord ?? ''
    };
  }
}

function dotsOf(count: number, verdict: AttemptVerdict | undefined, live: LiveMarks | undefined): DotMark[] {
  if (verdict?.state === 'done') return verdict.verdict.notes.map(note => note.mark);
  return Array.from({ length: count }, (_, index) => {
    const mark = live?.marks[index];
    return mark === 'hit' ? 'hit' : mark === 'wrong' ? 'miss-live' : 'waiting';
  });
}

function gradeOf(verdict: AttemptVerdict | undefined): AttemptCircle['grade'] {
  if (!verdict) return '';
  if (verdict.state === 'pending') return 'pending';
  if (verdict.state === 'unavailable') return 'unavailable';
  const accuracy = verdict.verdict.accuracy;
  return accuracy >= GOOD_ACCURACY ? 'good' : accuracy >= FAIR_ACCURACY ? 'fair' : 'poor';
}

function attemptLineOf(attempt: number, verdict: AttemptVerdict | undefined): string {
  if (verdict?.state === 'done') return verdictLineOf(attempt, verdict.verdict);
  if (verdict?.state === 'unavailable') return `Attempt ${attempt}: no verdict - ${verdict.reason}`;
  return '';
}

function verdictLineOf(attempt: number, verdict: BarVerdict): string {
  const right = verdict.notes.filter(note => note.mark === 'right').length;
  const parts = [`Attempt ${attempt}: ${right} of ${verdict.notes.length} right`];
  if (verdict.meanOffsetMs !== null && Math.abs(verdict.meanOffsetMs) >= 10) {
    parts.push(`${Math.abs(Math.round(verdict.meanOffsetMs))} ms ${verdict.meanOffsetMs < 0 ? 'early' : 'late'} on average`);
  }
  if (verdict.extras) parts.push(`${verdict.extras} extra`);
  return parts.join(' · ');
}

function blankShown(): Shown {
  return { bar: null, next: null, turn: null, letter: '', quality: '', chord: '', nextChord: '' };
}

function innerWidth(): number {
  return TAB.width - TAB.left - TAB.right;
}

/** A stage bar laid out on `stringCount` strings. */
function drawnBarOf(bar: StageBar, stringCount: number): DrawnBar {
  const stringY = (string: number): number => TAB.top + (string - 1) * TAB.stringGap;
  const noteX = (at: number): number => TAB.left + at * innerWidth() + NOTE_INSET;
  const notes = bar.notes.map(note => ({
    x: noteX(note.at),
    y: stringY(note.string),
    at: note.at,
    fret: `${note.fret}`,
    colour: note.colour,
    interval: note.interval,
    mark: note.mark,
    pick: PICK_GLYPHS[note.pick] ?? ''
  }));
  return {
    width: TAB.width,
    height: stringY(stringCount) + TAB.bottom,
    labelY: stringY(stringCount) + 26,
    dotY: stringY(stringCount) + 44,
    strings: Array.from({ length: stringCount }, (_, index) => stringY(index + 1)),
    beats: [0, 0.25, 0.5, 0.75, 1].map(at => TAB.left + at * innerWidth()),
    notes,
    tuplets: bar.tuplets.map(tuplet => {
      const x1 = (notes[tuplet.first]?.x ?? 0) - 8;
      const x2 = (notes[tuplet.last]?.x ?? 0) + 8;
      return { x1, x2, label: tuplet.label, labelX: (x1 + x2) / 2 };
    })
  };
}
