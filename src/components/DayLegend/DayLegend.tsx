// Day Legend (code-only): "Logged" and "No entries" under the Progress logging card, as drawn in the
// Progress frame, plus the trend chart's partial and unknown day marks when a chart is shown.
import { cx } from '../shared/cx.ts';
import styles from './DayLegend.module.css';

export type LegendItem = 'logged' | 'no-entries' | 'partial' | 'unknown';

const LABELS: Record<LegendItem, string> = {
  logged: 'Logged',
  'no-entries': 'No entries',
  partial: 'At least (some foods unknown)',
  unknown: 'Unknown',
};

export function DayLegend({ items = ['logged', 'no-entries'], tone = 'default' }: { items?: readonly LegendItem[]; tone?: 'protein' | 'carbs' | 'fat' | 'calories' | 'default' }) {
  return (
    <ul className={cx(styles.legend, styles[`tone-${tone}`])} aria-label="Legend">
      {items.map((i) => (
        <li key={i} className={styles.item}>
          <span className={cx(styles.mark, styles[i])} aria-hidden="true">
            {i === 'unknown' ? '?' : null}
          </span>
          {LABELS[i]}
        </li>
      ))}
    </ul>
  );
}
