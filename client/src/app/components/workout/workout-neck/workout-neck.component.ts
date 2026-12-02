import { ChangeDetectionStrategy, Component, Input, OnChanges } from '@angular/core';
import { NOTE_COLOURS, NeckDot } from '../../../services/workout-views';

/** A dot as drawn: its centre, colour and whether it is the note sounding now. */
interface DrawnDot {
  x: number;
  y: number;
  colour: string;
  lit: boolean;
  key: string;
}

/** Frets drawn: one before the window, the window's five, one after - the hand's box with a fret of context. */
const FRETS_SHOWN = 7;
const FRET_WIDTH = 56;
const STRING_GAP = 22;
const MARGIN = { left: 28, top: 16, bottom: 24 } as const;
const DOT_RADIUS = 8;

/**
 * The neck under the tab (design, Part 2, corrected in W2): the mode's notes in the exercise's position window, the
 * root red and the characteristic note amber, and the note sounding now ringed. Its own small drawing rather than the
 * fretboard page's `FretboardComponent`, which draws every fret of the instrument the fretboard page has selected and
 * would have to be taught a window, a tuning of the workout's own, and a lit note. Presentational: the page hands it
 * everything.
 *
 * Strings run as the tab's do, string 1 - the highest - at the top.
 */
@Component({
  selector: 'app-workout-neck',
  standalone: true,
  template: `
    <svg [attr.viewBox]="'0 0 ' + width + ' ' + height" [attr.width]="width" [attr.height]="height" role="img" [attr.aria-label]="label">
      @for (string of strings; track string) {
        <line [attr.x1]="left" [attr.x2]="right" [attr.y1]="string" [attr.y2]="string" class="string" />
      }
      @for (fret of fretLines; track fret.x) {
        <line [attr.x1]="fret.x" [attr.x2]="fret.x" [attr.y1]="top" [attr.y2]="bottom" [class.nut]="fret.nut" class="fret" />
      }
      @for (number of fretNumbers; track number.fret) {
        <text [attr.x]="number.x" [attr.y]="height - 6" class="number">{{ number.fret }}</text>
      }
      @for (dot of drawn; track dot.key) {
        <circle [attr.cx]="dot.x" [attr.cy]="dot.y" [attr.r]="dot.lit ? dotRadius + 3 : dotRadius" [attr.fill]="dot.colour" [class.lit]="dot.lit" />
      }
    </svg>
  `,
  styles: [
    `
      svg {
        display: block;
        background: #fdfaf3;
        border-radius: 6px;
      }
      .string {
        stroke: #7f8c8d;
        stroke-width: 1;
      }
      .fret {
        stroke: #95a5a6;
        stroke-width: 2;
      }
      .fret.nut {
        stroke: #2c3e50;
        stroke-width: 5;
      }
      .number {
        font: 11px system-ui, sans-serif;
        fill: #566573;
        text-anchor: middle;
      }
      circle.lit {
        stroke: #1b2631;
        stroke-width: 3;
      }
    `
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class WorkoutNeckComponent implements OnChanges {
  /** Open strings, MIDI, string 1 first. */
  @Input() tuning: readonly number[] = [];
  @Input() dots: readonly NeckDot[] = [];
  /** The window's lowest fret; null draws an empty neck. */
  @Input() window: number | null = null;
  @Input() lit: { string: number; fret: number } | null = null;
  /** The characteristic note's interval from the tonic, 0-11. */
  @Input() characteristic: number | null = null;

  readonly dotRadius = DOT_RADIUS;
  readonly top = MARGIN.top;
  readonly left = MARGIN.left;
  readonly right = MARGIN.left + FRETS_SHOWN * FRET_WIDTH;
  readonly width = this.right + DOT_RADIUS * 2;
  height = 0;
  bottom = 0;
  label = '';
  strings: number[] = [];
  fretLines: { x: number; nut: boolean }[] = [];
  fretNumbers: { fret: number; x: number }[] = [];
  drawn: DrawnDot[] = [];

  ngOnChanges(): void {
    const first = Math.max(0, (this.window ?? 0) - 1);
    this.strings = this.tuning.map((_, index) => MARGIN.top + index * STRING_GAP);
    this.bottom = MARGIN.top + Math.max(0, this.tuning.length - 1) * STRING_GAP;
    this.height = this.bottom + MARGIN.bottom;
    // A fret's wire sits at the right of its cell; fret 0 is the nut, drawn at the left edge.
    this.fretLines = Array.from({ length: FRETS_SHOWN + 1 }, (_, index) => ({
      x: MARGIN.left + index * FRET_WIDTH,
      nut: first === 0 && index === 0
    }));
    this.fretNumbers = Array.from({ length: FRETS_SHOWN }, (_, index) => ({
      fret: first + index + (first === 0 ? 1 : 0),
      x: this.cellCentreOf(first + index + (first === 0 ? 1 : 0), first)
    }));
    this.drawn = this.window === null ? [] : this.dots.map(dot => ({
      x: this.cellCentreOf(dot.fret, first),
      y: MARGIN.top + (dot.string - 1) * STRING_GAP,
      // The fretboard page's scheme: root red, the mode's other notes blue - here the characteristic one amber.
      colour: dot.interval === 0 ? NOTE_COLOURS.root : dot.interval === this.characteristic ? NOTE_COLOURS.characteristic : NOTE_COLOURS.chordTone,
      lit: this.lit?.string === dot.string && this.lit.fret === dot.fret,
      key: `${dot.string}:${dot.fret}`
    }));
    this.label = this.window === null ? 'Neck' : `Neck from fret ${this.window}`;
  }

  /** The middle of the cell behind `fret`'s wire; an open string sits just left of the nut. */
  private cellCentreOf(fret: number, first: number): number {
    if (fret === 0) return MARGIN.left - DOT_RADIUS - 2;
    const cell = fret - first - (first === 0 ? 1 : 0);
    return MARGIN.left + cell * FRET_WIDTH + FRET_WIDTH / 2;
  }
}
