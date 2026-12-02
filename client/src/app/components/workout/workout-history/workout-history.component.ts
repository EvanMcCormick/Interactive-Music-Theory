import { ChangeDetectionStrategy, Component, EventEmitter, Input, OnChanges, Output } from '@angular/core';
import { ExerciseLadder, PASS_ACCURACY } from '../../../services/workout-runs/workout-ladder';
import { WorkoutRun } from '../../../services/workout-runs/workout-run';
import { HistoryRow, accuracyTrendOf, historyRowsOf, trendYOf } from '../../../services/workout-runs/run-history';

/** The trend's box, in its own units. */
const TREND = { width: 240, height: 48 } as const;

/**
 * An exercise's history (W5, design Part 4): its ladder, an accuracy trend, and every run kept - tempo, result and
 * timing - newest first. A listened run opens on the stage with its marks; Clear asks the page, which asks first.
 *
 * Presentational: the page hands it the exercise's runs and ladder, and is told what was asked for.
 */
@Component({
  selector: 'app-workout-history',
  standalone: true,
  templateUrl: './workout-history.component.html',
  styleUrls: ['./workout-history.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class WorkoutHistoryComponent implements OnChanges {
  /** The exercise's runs; the order does not matter. */
  @Input() runs: readonly WorkoutRun[] = [];
  @Input() ladder: ExerciseLadder | null = null;
  /** `Exercise 3 · Triad over I`. */
  @Input() caption = '';
  /** The page's names for the twelve keys. */
  @Input() tonicNames: readonly string[] = [];
  @Input() loading = false;

  @Output() readonly opened = new EventEmitter<WorkoutRun>();
  /** Clear this exercise's history, or all ten's. */
  @Output() readonly cleared = new EventEmitter<'exercise' | 'all'>();

  readonly trendBox = TREND;
  /** Where 90% - a pass - falls in the trend. */
  readonly passY = trendYOf(PASS_ACCURACY, TREND.height);
  rows: HistoryRow[] = [];
  trend = '';
  /** Time played, in minutes, every run counted - practised ones too. */
  minutes = 0;

  ngOnChanges(): void {
    this.rows = historyRowsOf(this.runs, this.tonicNames);
    this.trend = accuracyTrendOf(this.runs, TREND.width, TREND.height);
    this.minutes = Math.round(this.runs.reduce((sum, run) => sum + run.playedSec, 0) / 60);
  }

  open(row: HistoryRow): void {
    if (row.openable) this.opened.emit(row.run);
  }

  clear(scope: 'exercise' | 'all'): void {
    this.cleared.emit(scope);
  }
}
