import type { NutrientTone } from '../NutrientRow/NutrientRow.tsx';
import { cx } from '../shared/cx.ts';
import styles from './ContributionRow.module.css';

export interface ContributionRowProps {
  /** Figma property Name: a meal or a food. */
  name: string;
  /** Figma property Detail, e.g. "Lunch · 150 g · 53%". */
  detail: string;
  /** Figma property Value, already worded, e.g. "46 g", "≈3 g" or "—". */
  value: string;
  /** Figma property Show bar: the share of the total, 0 to 1. Omit to hide the bar. */
  share?: number;
  tone?: NutrientTone;
}

/** Figma component "Contribution Row": one meal's or food's share of a nutrient. */
export function ContributionRow({ name, detail, value, share, tone = 'protein' }: ContributionRowProps) {
  const pct = share === undefined ? undefined : Math.max(0, Math.min(1, share)) * 100;
  return (
    <div className={styles.row}>
      <div className={styles.info}>
        <span className={styles.name}>{name}</span>
        <span className={styles.detail}>{detail}</span>
      </div>
      {pct !== undefined && (
        <span className={styles.bar} aria-hidden="true">
          <span className={cx(styles.fill, styles[`tone-${tone}`])} style={{ width: `${pct}%` }} />
        </span>
      )}
      <span className={styles.value}>{value}</span>
    </div>
  );
}
