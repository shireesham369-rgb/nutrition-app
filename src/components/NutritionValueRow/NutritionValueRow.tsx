import type { DisplayValue } from '../../nutrition/index.ts';
import type { NutrientKey } from '../../nutrition/foodRecord.ts';
import { cx } from '../shared/cx.ts';
import { missingText, valueText, valueWords } from '../shared/nutrientText.ts';
import styles from './NutritionValueRow.module.css';

export interface NutritionValueRowProps {
  nutrient: NutrientKey;
  /** e.g. "Protein". */
  name: string;
  /** The engine's display value, or null when there is no total. */
  value: DisplayValue | null;
  unit: string;
  /** A line under the name, e.g. "Target 2,400 kcal" on Progress. */
  detail?: string;
  /** Replaces the automatic completeness line, e.g. "Not available for 6 foods" for added sugar. */
  completeness?: string;
  /** What the missing count counts, e.g. "food". */
  missingNoun?: string;
  showCalories?: boolean;
  /** compact: "Row · Protein" on Food details and Create meal; detailed: name and value with a completeness line. */
  size?: 'compact' | 'detailed';
  /** Opens this nutrient's details. The whole row is then one 44 px target. */
  onSelect?: () => void;
}

/** Figma frames "Row · Protein" and similar: a nutrient name and its value. */
export function NutritionValueRow({
  nutrient,
  name,
  value,
  unit,
  detail,
  completeness,
  missingNoun = 'food',
  showCalories = true,
  size = 'compact',
  onSelect,
}: NutritionValueRowProps) {
  if (!showCalories && nutrient === 'energy') return null;
  const words = valueWords(value);
  const line = completeness ?? (value?.kind === 'at-least' ? cap(missingText(value.missing, missingNoun)) : undefined);
  return (
    <div className={cx(styles.row, styles[size], onSelect && styles.selectable)}>
      <span className={styles.label}>
        <span className={styles.name}>{name}</span>
        {detail && <span className={styles.detail}>{detail}</span>}
      </span>
      <span className={styles.value}>
        <span className={styles.number} aria-label={words.spoken(unit, missingNoun)}>
          {valueText(value, unit)}
        </span>
        {line && <span className={styles.completeness}>{line}</span>}
      </span>
      {onSelect && <button type="button" className={styles.select} aria-label={`${name} details`} onClick={onSelect} />}
    </div>
  );
}

function cap(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
