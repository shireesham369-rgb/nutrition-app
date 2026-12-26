import { Fragment, type ReactNode } from 'react';
import { cx } from '../shared/cx.ts';
import { joinParts, type SummaryPart } from '../shared/nutrientText.ts';
import { Icon } from '../Icon/Icon.tsx';
import { IconButton } from '../IconButton/IconButton.tsx';
import styles from './MealCardHeader.module.css';

export interface MealCardHeaderProps {
  /** Figma property Title, e.g. "Breakfast". */
  title: string;
  /** Figma property Summary, e.g. ["2 foods", {nutrient: 'protein', text: '25 g protein'}, …] or "Nothing logged yet". */
  summary?: string | readonly SummaryPart[];
  showCalories?: boolean;
  /** Nutrient values in columns. The title and the summary then share one line. */
  values?: ReactNode;
  /** The + button. Its label names the meal, e.g. "Add food to Breakfast". */
  add?: { label: string; onClick: () => void };
  /** Makes the header open and close its card (V2 Today). `controls` is the id of the part it shows. */
  toggle?: { expanded: boolean; controls: string; onToggle: () => void };
  /** Heading level for the title inside its screen. */
  headingLevel?: 2 | 3;
}

/** Figma component "Meal Card Header". */
export function MealCardHeader({ title, summary, showCalories = true, values, add, toggle, headingLevel = 2 }: MealCardHeaderProps) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <div className={styles.header}>
      <div className={cx(styles.main, toggle && styles.pressable)}>
        <div className={styles.text}>
          <div className={values ? styles.line : undefined}>
            <Heading className={styles.title}>
              {toggle ? (
                // Its ::after covers the whole header except the + button, so the full area opens the card.
                <button type="button" className={styles.toggle} aria-expanded={toggle.expanded} aria-controls={toggle.controls} onClick={toggle.onToggle}>
                  {title}
                </button>
              ) : (
                title
              )}
            </Heading>
            {summary && <p className={styles.summary}>{typeof summary === 'string' ? summary : toggle ? wholeParts(summary, showCalories) : joinParts(summary, showCalories)}</p>}
          </div>
          {values}
        </div>
        {toggle && <Icon name="chevron-down" size="md" className={cx(styles.chevron, toggle.expanded && styles.open)} />}
      </div>
      {add && <IconButton icon="plus" label={add.label} onClick={add.onClick} />}
    </div>
  );
}

/** As joinParts, but a line breaks between values and never inside one ("44 g carbs"), unless it is wider than the card. */
function wholeParts(parts: readonly SummaryPart[], showCalories: boolean) {
  return parts
    .filter((p) => typeof p === 'string' || showCalories || p.nutrient !== 'energy')
    .map((p, i, shown) => (
      <Fragment key={i}>
        <span className={styles.part}>
          {joinParts([p], true)}
          {i < shown.length - 1 && ' ·'}
        </span>{' '}
      </Fragment>
    ));
}
