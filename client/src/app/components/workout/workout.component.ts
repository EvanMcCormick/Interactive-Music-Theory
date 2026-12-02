import { ChangeDetectionStrategy, ChangeDetectorRef, Component, HostListener, OnDestroy, OnInit, ViewChild, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Subject, takeUntil } from 'rxjs';
import { LoopChord, WorkoutInstrument } from '../../models/mode-workout.model';
import { ComposerService } from '../../services/composer.service';
import { sameLoopChord } from '../../services/mode-workout.data';
import { WORKOUT_TEMPO_RANGE, WorkoutPageState } from '../../services/workout-page';
import { NeckDot, neckDotsOf } from '../../services/workout-views';
import { WorkoutPage, WorkoutService } from '../../services/workout.service';
import { WorkoutNeckComponent } from './workout-neck/workout-neck.component';
import { PlayedBeat, WorkoutScoreComponent } from './workout-score/workout-score.component';

/** The neck as it is drawn now: its window, the box's dots and the note sounding. */
interface NeckState {
  /** What the dots were drawn for: they are drawn again only when it changes. */
  key: string;
  window: number | null;
  dots: NeckDot[];
  lit: { string: number; fret: number } | null;
}

/**
 * The Mode Workout page, `/workout` (design, Part 2): pick a mode, key, instrument, tuning and tempo; Hear it plays the
 * mode against its comparison; each exercise is played call and response over the loop, its tab coloured and labelled
 * and the neck lighting each note. Space plays and pauses. Open in Composer hands the exercise on screen over as a new
 * composition.
 *
 * Everything chosen lives in `WorkoutService`. What is held here is only what is on screen this moment: which loop
 * chip's picker is open, whether the player is playing, and the neck.
 */
@Component({
  selector: 'app-workout',
  standalone: true,
  imports: [WorkoutScoreComponent, WorkoutNeckComponent],
  templateUrl: './workout.component.html',
  styleUrls: ['./workout.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class WorkoutComponent implements OnInit, OnDestroy {
  /** By its template name, so a spec's stand-in score is found as the real one is. */
  @ViewChild('score') private score?: WorkoutScoreComponent;

  readonly workout = inject(WorkoutService);
  private readonly composer = inject(ComposerService);
  private readonly router = inject(Router);
  private readonly changes = inject(ChangeDetectorRef);
  private readonly destroy$ = new Subject<void>();

  readonly tempoRange = WORKOUT_TEMPO_RANGE;
  readonly instruments: readonly { id: WorkoutInstrument; name: string }[] = [
    { id: 'guitar', name: 'Guitar' },
    { id: 'bass', name: 'Bass' }
  ];
  readonly playModes: readonly { id: WorkoutPageState['playMode']; name: string }[] = [
    { id: 'once', name: 'Once' },
    { id: 'loop', name: 'Loop' },
    { id: 'all', name: 'All ten' }
  ];
  readonly modeGroups = [...new Set(this.workout.modeOptions.map(option => option.group))].map(group => ({
    group,
    modes: this.workout.modeOptions.filter(option => option.group === group)
  }));

  page: WorkoutPage = this.workout.getPage();
  chordNames: string[] = [];
  /** The loop chip whose picker is open. */
  editing: number | null = null;
  playing = false;
  neck: NeckState = { key: '', window: null, dots: [], lit: null };

  ngOnInit(): void {
    this.workout.page$.pipe(takeUntil(this.destroy$)).subscribe(page => {
      const viewChanged = page.view !== this.page.view;
      this.page = page;
      this.chordNames = page.loop.map(chip => chip.name);
      if (viewChanged) this.showNeckAt(null);
      this.changes.markForCheck();
    });
    this.showNeckAt(null);
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /** Space plays and pauses, except while typing in a field or working a control that Space presses. */
  @HostListener('document:keydown.space', ['$event'])
  onSpace(event: Event): void {
    const target = event.target as HTMLElement | null;
    if (target?.closest('input, select, textarea, button, [contenteditable="true"]')) return;
    event.preventDefault();
    this.score?.playPause();
  }

  playPause(): void {
    this.score?.playPause();
  }

  stop(): void {
    this.score?.stop();
  }

  numberOf(event: Event): number {
    return Number((event.target as HTMLInputElement | HTMLSelectElement).value);
  }

  valueOf(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }

  toggleChip(index: number): void {
    this.editing = this.editing === index ? null : index;
  }

  pickChord(chord: LoopChord): void {
    if (this.editing === null) return;
    this.workout.setLoopChord(this.editing, chord);
    this.editing = null;
  }

  isCurrentChord(chord: LoopChord): boolean {
    const chip = this.editing === null ? undefined : this.page.loop[this.editing];
    return chip !== undefined && sameLoopChord(chip.chord, chord);
  }

  /**
   * The exercise on screen, as a new composition (the page's decision): not the whole workout. Asks first when the
   * composer holds unsaved work, as opening a transcription does, and changes nothing when told no.
   */
  openInComposer(): void {
    const doc = this.page.view?.score;
    if (!doc || !this.composer.confirmDiscard('open this exercise')) return;
    this.composer.replaceDocument(structuredClone(doc), { newComposition: true });
    void this.router.navigate(['/composer']);
  }

  onBeatPlayed(played: PlayedBeat | null): void {
    this.showNeckAt(played);
  }

  /** Running all ten, the next exercise goes on screen and plays as soon as it is drawn. */
  onFinished(): void {
    if (this.workout.advanceAfterFinish()) this.score?.playOnNextLoad();
  }

  onPlayingChange(playing: boolean): void {
    this.playing = playing;
    this.changes.markForCheck();
  }

  /** The neck at a beat, or - not playing - in the first call's window. */
  private showNeckAt(played: PlayedBeat | null): void {
    const view = this.page.view;
    const bar = played?.bar ?? 1;
    const window = view?.windows[bar] ?? null;
    const note = played ? view?.notes[played.bar]?.[played.beat] : undefined;
    const lit = note ? { string: note.string, fret: note.fret } : null;
    const { state, tuning } = this.page;
    const key = `${state.modeId}|${state.tonic}|${tuning.id}|${window}`;
    const dots = key === this.neck.key ? this.neck.dots : window === null ? [] : neckDotsOf(this.page.scales.mode, state.tonic, tuning.tuning, window);
    this.neck = { key, window, dots, lit };
    this.changes.markForCheck();
  }
}
