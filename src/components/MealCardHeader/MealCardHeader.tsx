import { joinParts, type SummaryPart } from '../shared/nutrientText.ts';
import { IconButton } from '../IconButton/IconButton.tsx';
import styles from './MealCardHeader.module.css';

export interface MealCardHeaderProps {
  /** Figma property Title, e.g. "Breakfast". */
  title: string;
  /** Figma property Summary, e.g. ["2 foods", {nutrient: 'protein', text: '25 g protein'}, …] or "Nothing logged yet". */
  summary: string | readonly SummaryPart[];
  showCalories?: boolean;
  /** The + button. Its label names the meal, e.g. "Add food to Breakfast". */
  add?: { label: string; onClick: () => void };
  /** Heading level for the title inside its screen. */
  headingLevel?: 2 | 3;
}

/** Figma component "Meal Card Header". */
export function MealCardHeader({ title, summary, showCalories = true, add, headingLevel = 2 }: MealCardHeaderProps) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <div className={styles.header}>
      <div className={styles.text}>
        <Heading className={styles.title}>{title}</Heading>
        <p className={styles.summary}>{typeof summary === 'string' ? summary : joinParts(summary, showCalories)}</p>
      </div>
      {add && <IconButton icon="plus" label={add.label} onClick={add.onClick} />}
    </div>
  );
}
