import { useId, type ReactNode } from 'react';
import { Icon } from '../Icon/Icon.tsx';
import { NutrientRow, type NutrientRowProps } from '../NutrientRow/NutrientRow.tsx';
import styles from './TodaysNutrition.module.css';

export interface TodaysNutritionProps {
  /** e.g. "Today's nutrition" (Home) or "Your nutrients" (Nutrition details). */
  title?: string;
  /** The Details link (Home). */
  details?: { label?: string; onClick: () => void };
  /** Figma property Show empty note: shown when nothing is logged yet. */
  emptyNote?: string;
  /** Figma property Show calories: the calorie row. Left out when calories are hidden. */
  calories?: NutrientRowProps;
  showCalories?: boolean;
  /** The other chosen nutrients, in the person's order. */
  rows: readonly NutrientRowProps[];
  /** Label above the rows, e.g. "Macros". */
  rowsLabel?: string;
  /** More nutrients in the same card, under a divider (V2 Today). */
  more?: ReactNode;
  /** Another arrangement of the nutrients, in place of the calorie row and the rows. */
  children?: ReactNode;
}

/** Figma component "Today's Nutrition". */
export function TodaysNutrition({
  title = "Today's nutrition",
  details,
  emptyNote,
  calories,
  showCalories = true,
  rows,
  rowsLabel,
  more,
  children,
}: TodaysNutritionProps) {
  const titleId = useId();
  return (
    <section className={styles.card} aria-labelledby={titleId}>
      <div className={styles.heading}>
        <h2 id={titleId} className={styles.title}>
          {title}
        </h2>
        {details && (
          <button type="button" className={styles.details} onClick={details.onClick}>
            <span>{details.label ?? 'Details'}</span>
            <Icon name="chevron-right" size="md" />
          </button>
        )}
      </div>
      <div className={styles.body}>
        {emptyNote && <p className={styles.emptyNote}>{emptyNote}</p>}
        {children}
        {!children && showCalories && calories && <NutrientRow {...calories} />}
        {!children && rows.length > 0 && (
          <div className={styles.group}>
            {rowsLabel && <p className={styles.groupLabel}>{rowsLabel}</p>}
            {rows.map((r) => (
              <NutrientRow key={r.name} {...r} />
            ))}
          </div>
        )}
      </div>
      {more && <div className={styles.more}>{more}</div>}
    </section>
  );
}
