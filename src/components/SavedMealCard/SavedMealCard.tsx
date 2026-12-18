import { joinParts, visibleNutrients, type NutrientPart } from '../shared/nutrientText.ts';
import { IconButton } from '../IconButton/IconButton.tsx';
import { Tag } from '../Tag/Tag.tsx';
import styles from './SavedMealCard.module.css';

export interface SavedMealCardProps {
  /** Figma property Name. */
  name: string;
  /** Figma property Foods: the foods in the meal, e.g. "Rolled oats, Greek yogurt with honey". */
  foods: string;
  /**
   * Figma property Values: the person's chosen nutrients for the meal, in their order. At most two
   * are shown; calories are left out when hidden. Empty when no nutrients are chosen: the line is
   * then not shown. Nothing here assumes protein or any other nutrient.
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
export function SavedMealCard({ name, foods, nutrients = [], showCalories = true, tags = [], onLog, onOpen }: SavedMealCardProps) {
  const shown = visibleNutrients(nutrients, showCalories);
  const values = joinParts(shown, showCalories);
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
      {values && <p className={styles.values}>{values}</p>}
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
