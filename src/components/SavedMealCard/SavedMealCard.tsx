import { Fragment } from 'react';
import { MAX_SUMMARY_NUTRIENTS, partText, type NutrientPart } from '../shared/nutrientText.ts';
import { IconButton } from '../IconButton/IconButton.tsx';
import { Tag } from '../Tag/Tag.tsx';
import styles from './SavedMealCard.module.css';

export interface SavedMealCardProps {
  /** Figma property Name. */
  name: string;
  /** Figma property Foods: the foods in the meal, e.g. "Rolled oats, Greek yogurt with honey". */
  foods: string;
  /**
   * Figma property Values, first part: the meal's calories. Shown on their own, whenever calorie
   * visibility is on, and never counted toward the two priority nutrients.
   */
  calories?: NutrientPart;
  /**
   * Figma property Values, then: the person's priority nutrients, in their order. Up to two are shown.
   * Empty when no priorities are chosen. Nothing here assumes protein or any other nutrient.
   */
  nutrients?: readonly NutrientPart[];
  showCalories?: boolean;
  /** Figma properties Show tags and Show tag 2. Tags never restrict logging. */
  tags?: readonly string[];
  /** The + button: logs the meal into the session's meal and date. */
  onLog: () => void;
  /** Opens the meal for review or editing. */
  onOpen?: () => void;
}

/** Figma component "Saved Meal Card". */
export function SavedMealCard({ name, foods, calories, nutrients = [], showCalories = true, tags = [], onLog, onOpen }: SavedMealCardProps) {
  const priorities = nutrients.filter((p) => p.nutrient !== 'energy').slice(0, MAX_SUMMARY_NUTRIENTS);
  const values = [...(showCalories && calories ? [calories] : []), ...priorities].map(partText);
  return (
    <article className={styles.card} aria-label={name}>
      <div className={styles.top}>
        <div className={styles.text}>
          <h3 className={styles.name}>
            {onOpen ? (
              <button type="button" className={styles.open} onClick={onOpen}>
                {name}
              </button>
            ) : (
              name
            )}
          </h3>
          <p className={styles.foods}>{foods}</p>
        </div>
        <IconButton icon="plus" label={`Log ${name}`} onClick={onLog} />
      </div>
      {values.length > 0 && (
        // Each value stays on one line; on narrow screens the line wraps between values.
        <p className={styles.values}>
          {values.map((v, i) => (
            <Fragment key={v}>
              {i > 0 && ' · '}
              <span className={styles.value}>{v}</span>
            </Fragment>
          ))}
        </p>
      )}
      {tags.length > 0 && (
        <ul className={styles.tags} aria-label="Meal types">
          {tags.map((t) => (
            <li key={t}>
              <Tag label={t} />
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
