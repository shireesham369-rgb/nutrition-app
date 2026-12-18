import type { ReactNode } from 'react';
import { cx } from '../shared/cx.ts';
import { partText, visibleNutrients, type NutrientPart } from '../shared/nutrientText.ts';
import { IconButton } from '../IconButton/IconButton.tsx';
import styles from './FoodRow.module.css';

export interface FoodRowProps {
  /** Figma property Name. Long names wrap to two lines, then truncate; the full name stays readable. */
  name: string;
  /** Figma property Initial. Defaults to the name's first letter (foods have no images). */
  initial?: string;
  /** Figma property Amount, e.g. "1 bowl (60 g)" or "Last: 150 g". */
  amount: string;
  /** Marks an entry whose amount was estimated (spec: "Estimated" marker in rows). */
  estimated?: boolean;
  /** An extra line under the amount, e.g. "Already logged today". */
  note?: ReactNode;
  /** Figma properties Value 1 and Value 2: the person's top tracked nutrients (at most two are shown). */
  values?: readonly NutrientPart[];
  /** Calorie visibility (Profile). When false, calorie values are left out. */
  showCalories?: boolean;
  /** Figma property Show quick add. */
  quickAdd?: { label: string; onClick: () => void; disabled?: boolean };
  /** Opens the food or entry. Without it the row is static. */
  onSelect?: () => void;
  className?: string;
}

/** Figma component "Food Row". */
export function FoodRow({
  name,
  initial,
  amount,
  estimated,
  note,
  values = [],
  showCalories = true,
  quickAdd,
  onSelect,
  className,
}: FoodRowProps) {
  const shown = visibleNutrients(values, showCalories);
  const body = (
    <>
      <span className={styles.avatar} aria-hidden="true">
        {(initial ?? name.trim().charAt(0)).toUpperCase()}
      </span>
      <span className={styles.text}>
        <span className={styles.name} title={name}>
          {name}
        </span>
        <span className={styles.amount}>
          {amount}
          {estimated && <span className={styles.estimated}> · estimated portion</span>}
        </span>
        {note && <span className={styles.note}>{note}</span>}
      </span>
      {shown.length > 0 && (
        <span className={styles.values}>
          {shown.map((v) => (
            <span key={v.nutrient} className={styles.value}>
              {partText(v)}
            </span>
          ))}
        </span>
      )}
    </>
  );
  return (
    <div className={cx(styles.row, className)}>
      {onSelect ? (
        <button type="button" className={cx(styles.main, styles.pressable)} onClick={onSelect}>
          {body}
        </button>
      ) : (
        <div className={styles.main}>{body}</div>
      )}
      {quickAdd && (
        <IconButton
          icon="plus"
          label={quickAdd.label}
          onClick={quickAdd.onClick}
          disabled={quickAdd.disabled}
        />
      )}
    </div>
  );
}
