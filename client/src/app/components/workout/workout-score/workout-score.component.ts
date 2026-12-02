import {
  AfterViewInit,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  EventEmitter,
  Input,
  OnChanges,
  OnDestroy,
  Output,
  SimpleChanges,
  ViewChild,
  inject
} from '@angular/core';
import * as alphaTab from '@coderline/alphatab';
import { BehaviorSubject, Subject, distinctUntilChanged, map, takeUntil } from 'rxjs';
import { AlphaTabService } from '../../../services/alpha-tab.service';
import { ScoreDocMapperService } from '../../../services/score-doc-mapper.service';
import { StaffHitTestService } from '../../../services/staff-hit-test.service';
import { PlaybackClock } from '../../../services/workout-stage';
import { WorkoutView, noteColourOf } from '../../../services/workout-views';

/** Where the player is: a bar of the view, and a beat of the exercise track's voice in it. */
export interface PlayedBeat {
  bar: number;
  beat: number;
}

/** The turn frame, placed over the bar being played, in the score's own pixels. */
interface PlacedFrame {
  label: string;
  tone: 'call' | 'response';
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Room around a bar's drawn box, so the frame clears the labels above the tab. */
const FRAME_PADDING = 4;

/** Pixels the player's scroll leaves above a system: the frame's label sits over its top edge. */
const SCROLL_HEADROOM = 24;

/**
 * One exercise, or Hear it, drawn as tab and played (design, Part 2). Its own alphaTab instance - a component-level
 * `AlphaTabService`, as the transcription review has - so the workout never touches the composer's player: songwriting
 * S2 can take the same pattern. Only the exercise track is drawn; the chords track plays under it, named in the frame.
 *
 * The tab's fret numbers are coloured on the rendered model (`NoteStyle`), never in the `ScoreDoc`, so Open in Composer
 * hands over an ordinary score.
 */
@Component({
  selector: 'app-workout-score',
  standalone: true,
  template: `
    <div class="score" [class.offstage]="offstage" #wrapper>
      <div class="host" #host></div>
      @if (frame) {
        <div
          class="turn"
          [class.call]="frame.tone === 'call'"
          [class.response]="frame.tone === 'response'"
          [style.left.px]="frame.left"
          [style.top.px]="frame.top"
          [style.width.px]="frame.width"
          [style.height.px]="frame.height"
        >
          <span>{{ frame.label }}</span>
        </div>
      }
    </div>
  `,
  styles: [
    `
      /* Its own scroll box, which the player's cursor-follow scrolls - not the page, which would take the neck away. */
      .score {
        position: relative;
        background: #fff;
        border-radius: 6px;
        min-height: 200px;
        max-height: 60vh;
        overflow-y: auto;
      }
      /*
       * Hidden behind the stage, still laid out: alphaTab renders and plays only what has a width. Off the page and
       * invisible, not display: none.
       */
      .score.offstage {
        position: fixed;
        left: -10000px;
        top: 0;
        width: 960px;
        visibility: hidden;
      }
      .turn {
        position: absolute;
        border: 3px solid;
        border-radius: 6px;
        pointer-events: none;
      }
      .turn span {
        position: absolute;
        top: -0.75rem;
        left: 0.5rem;
        padding: 0 0.4rem;
        font: 700 0.75rem/1.4 system-ui, sans-serif;
        letter-spacing: 0.04em;
        white-space: nowrap;
        border-radius: 3px;
        color: #1b2631;
      }
      .turn.call {
        border-color: #f1c40f;
        background: rgba(241, 196, 15, 0.08);
      }
      .turn.call span {
        background: #f1c40f;
      }
      .turn.response {
        border-color: #27ae60;
        background: rgba(39, 174, 96, 0.08);
      }
      .turn.response span {
        background: #27ae60;
        color: #fff;
      }
    `
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [AlphaTabService]
})
export class WorkoutScoreComponent implements AfterViewInit, OnChanges, OnDestroy {
  @Input() view: WorkoutView | null = null;
  /** The loop's chord names, by chord index, for the frame: `MY TURN · B Maj`. */
  @Input() chordNames: readonly string[] = [];
  @Input() looping = false;
  @Input() metronome = false;
  /** Plays without being seen: the stage draws the exercise instead. */
  @Input() offstage = false;

  /** The beat being played, and null once playback stops or finishes. */
  @Output() readonly beatPlayed = new EventEmitter<PlayedBeat | null>();
  /** The end of the score, without looping. */
  @Output() readonly finished = new EventEmitter<void>();
  @Output() readonly playingChange = new EventEmitter<boolean>();

  @ViewChild('wrapper') private wrapper?: ElementRef<HTMLDivElement>;
  @ViewChild('host') private host?: ElementRef<HTMLDivElement>;

  frame: PlacedFrame | null = null;

  /** The player's position as alphaTab reports it, for the stage to follow and the listener to line the mic up with. */
  readonly clock$ = new BehaviorSubject<PlaybackClock>({ timeMs: 0, playing: false, stampMs: 0 });

  private readonly alphaTab = inject(AlphaTabService);
  private readonly mapper = inject(ScoreDocMapperService);
  private readonly hitTest = inject(StaffHitTestService);
  private readonly changes = inject(ChangeDetectorRef);
  private readonly destroy$ = new Subject<void>();

  /** Each drawn bar's box, by bar index, from the last layout. */
  private barBoxes = new Map<number, alphaTab.rendering.Bounds>();
  private currentBar: number | null = null;
  private playOnLoad = false;
  private ready = false;

  ngAfterViewInit(): void {
    const host = this.host?.nativeElement;
    const wrapper = this.wrapper?.nativeElement;
    if (!host || !wrapper) return;
    this.alphaTab.initializeApi(host, {
      core: { fontDirectory: '/font/', useWorkers: true },
      display: { staveProfile: 'tab' },
      // No clicks: a click would seek, and the page plays whole exercises.
      player: {
        enablePlayer: true,
        enableCursor: true,
        enableUserInteraction: false,
        soundFont: '/soundfont/sonivox.sf2',
        scrollElement: wrapper
      }
    });
    const api = this.alphaTab.getApi();
    if (api) {
      // Scrolls a system into view with room above it for the frame's label.
      api.settings.player.scrollOffsetY = -SCROLL_HEADROOM;
      api.updateSettings();
    }
    this.alphaTab.onPostRenderFinished(() => this.measureBars());
    this.alphaTab.onPlayedBeatChanged(beat => this.beatChanged(beat));
    this.alphaTab.onMidiLoaded(() => {
      if (!this.playOnLoad) return;
      this.playOnLoad = false;
      this.alphaTab.play();
    });
    this.alphaTab.onPlayerFinished(() => {
      if (this.looping) return;
      this.showBar(null);
      this.finished.emit();
    });
    const state$ = this.alphaTab.getState().pipe(takeUntil(this.destroy$));
    state$
      .pipe(
        map(state => state.isPlaying),
        distinctUntilChanged()
      )
      .subscribe(playing => this.playingChange.emit(playing));
    state$
      .pipe(distinctUntilChanged((a, b) => a.timePosition === b.timePosition && a.isPlaying === b.isPlaying))
      .subscribe(state => this.clock$.next({ timeMs: state.timePosition, playing: state.isPlaying, stampMs: performance.now() }));
    this.ready = true;
    this.applyPlayback();
    this.render();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (!this.ready) return;
    if (changes['view']) this.render();
    if (changes['looping'] || changes['metronome']) this.applyPlayback();
    if (changes['chordNames']) this.placeFrame();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.clock$.complete();
    this.alphaTab.dispose();
  }

  playPause(): void {
    this.alphaTab.playPause();
  }

  stop(): void {
    this.alphaTab.stop();
    this.showBar(null);
  }

  /** Plays the next score drawn as soon as it can be played: run-all's next exercise. */
  playOnNextLoad(): void {
    this.playOnLoad = true;
  }

  private render(): void {
    const api = this.alphaTab.getApi();
    if (!api || !this.view) return;
    this.alphaTab.stop();
    this.showBar(null);
    const score = this.mapper.toScore(this.view.score, api.settings);
    // The page names the exercise in the score's title; the section marker would sit on the labels above the first call.
    for (const masterBar of score.masterBars) masterBar.section = null;
    this.colourNotes(score, this.view);
    this.alphaTab.renderScore(score, [0]);
  }

  private applyPlayback(): void {
    this.alphaTab.setLooping(this.looping);
    this.alphaTab.setMetronomeVolume(this.metronome ? 1 : 0);
  }

  /** Each call note's fret number in its colour (`noteColourOf`). */
  private colourNotes(score: alphaTab.model.Score, view: WorkoutView): void {
    const bars = score.tracks[0]?.staves[0]?.bars ?? [];
    view.notes.forEach((notes, barIndex) => {
      const beats = bars[barIndex]?.voices[0]?.beats ?? [];
      notes?.forEach((note, beatIndex) => {
        const rendered = beats[beatIndex]?.notes[0];
        if (!rendered) return;
        rendered.style = new alphaTab.model.NoteStyle();
        rendered.style.colors.set(alphaTab.model.NoteSubElement.GuitarTabFretNumber, alphaTab.model.Color.fromJson(noteColourOf(note)));
      });
    });
  }

  private beatChanged(beat: alphaTab.model.Beat): void {
    if (beat.voice.bar.staff.track.index !== 0) return;
    const bar = beat.voice.bar.index;
    this.beatPlayed.emit({ bar, beat: beat.index });
    if (bar !== this.currentBar) this.showBar(bar);
  }

  private showBar(bar: number | null): void {
    if (bar === null && this.currentBar !== null) this.beatPlayed.emit(null);
    this.currentBar = bar;
    this.placeFrame();
  }

  private measureBars(): void {
    this.barBoxes = new Map();
    for (const system of this.alphaTab.getBoundsLookup()?.staffSystems ?? []) {
      for (const bar of system.bars) this.barBoxes.set(bar.index, bar.realBounds);
    }
    this.placeFrame();
  }

  private placeFrame(): void {
    const bar = this.currentBar;
    const frame = bar === null ? null : this.view?.frames[bar] ?? null;
    const box = bar === null ? undefined : this.barBoxes.get(bar);
    const wrapper = this.wrapper?.nativeElement;
    const offset = wrapper ? this.hitTest.lookupOffsetOf(wrapper) : null;
    if (bar === null || !frame || !box || !offset) {
      this.frame = null;
    } else {
      const chordIndex = this.view?.chordIndices[bar] ?? null;
      const chord = chordIndex === null ? undefined : this.chordNames[chordIndex];
      this.frame = {
        label: chord ? `${frame.label} · ${chord}` : frame.label,
        tone: frame.tone,
        left: offset.left + box.x - FRAME_PADDING,
        top: offset.top + box.y - FRAME_PADDING,
        width: box.w + FRAME_PADDING * 2,
        height: box.h + FRAME_PADDING * 2
      };
    }
    this.changes.markForCheck();
  }
}
