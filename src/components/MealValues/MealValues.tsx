import type { NutrientPart } from '../shared/nutrientText.ts';
import { valueWords } from '../shared/nutrientText.ts';
import { VisuallyHidden } from '../VisuallyHidden/VisuallyHidden.tsx';
import styles from './MealValues.module.css';

/** A meal's or a food's values in columns, in the same order on every card (V2 Today). */
export function MealValues({ values }: { values: readonly NutrientPart[] }) {
  return (
    <span className={styles.values}>
      {values.map(({ nutrient, label, unit, value }) => {
        const words = valueWords(value);
        return (
          <span key={nutrient} className={styles.value}>
            {words.prefix === 'at least' && (
              <span className={styles.label} aria-hidden="true">
                at least
              </span>
            )}
            <span className={words.hasUnit ? styles.number : styles.label} aria-hidden="true">
              {words.prefix === '≈' && '≈'}
              {words.number}
              {words.hasUnit && label && ` ${unit}`}
            </span>
            <span className={styles.label} aria-hidden="true">
              {label || unit}
            </span>
            <VisuallyHidden>
              {words.spoken(unit, 'food')} {label || 'calories'},{' '}
            </VisuallyHidden>
          </span>
        );
      })}
    </span>
  );
}
