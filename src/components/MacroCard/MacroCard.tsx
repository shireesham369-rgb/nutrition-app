// Carbs, protein and fat as three white cards (V2 Today, layout C3): the name, consumed and target on one
// line, and a bar in the nutrient's own colour. Beside the name, one word where the numbers alone would
// mislead: "at least" for a partial total, "limit" for an upper limit. Passing a goal adds "Above …".
import type { DisplayValue, TargetOutcome } from '../../nutrition/index.ts';
import type { NutrientGoal } from '../NutrientRow/NutrientRow.tsx';
import { GOAL_NAME, goalNumbers, outcomeText, plotted, upperOf } from '../shared/goalText.ts';
import { isIncompleteZero, valueWords } from '../shared/nutrientText.ts';
import { VisuallyHidden } from '../VisuallyHidden/VisuallyHidden.tsx';
import { cx } from '../shared/cx.ts';
import styles from './MacroCard.module.css';

export interface MacroCardProps {
  nutrient: 'carbs' | 'protein' | 'fat';
  name: string;
  unit: string;
  /** The day's total, or null when nothing is logged: then 0 is a real zero. */
  value: DisplayValue | null;
  goal?: NutrientGoal;
  outcome: TargetOutcome;
  /** Opens this nutrient's details. */
  onSelect: () => void;
}

export function MacroCards({ cards }: { cards: readonly MacroCardProps[] }) {
  return (
    <div className={styles.container}>
      <div className={styles.cards}>
        {cards.map((c) => (
          <MacroCard key={c.nutrient} {...c} />
        ))}
      </div>
    </div>
  );
}

function MacroCard({ nutrient, name, unit, value, goal, outcome, onSelect }: MacroCardProps) {
  const words = valueWords(value);
  const amount = plotted(value);
  const atLeast = value?.kind === 'at-least';
  const status = outcomeText(outcome, goal);
  const above = outcome === 'above' ? status : null;
  const note = atLeast ? 'at least' : goal?.type === 'limit' && !above ? 'limit' : null;
  const spoken = value ? words.spoken(unit, 'food') : `0 ${unit}, nothing logged`;
  return (
    <div className={styles.card}>
      <span className={styles.head}>
        <span className={styles.name}>{name}</span>
        {note && (
          <span className={styles.small} aria-hidden="true">
            {note}
          </span>
        )}
      </span>
      <span className={styles.value} aria-hidden="true">
        <span className={!value || words.hasUnit ? styles.number : styles.small}>{!value ? '0' : isIncompleteZero(value) ? 'incomplete' : words.number}</span>
        {(goal || !value || words.hasUnit) && <span className={styles.small}>{`${goal ? `/${goalNumbers(goal)}` : ''}\u202f${unit}`}</span>}
      </span>
      {above && (
        <span className={styles.above} aria-hidden="true">
          {above}
        </span>
      )}
      {goal && (
        <span className={cx(styles.bar, styles[nutrient])} aria-hidden="true">
          {amount !== null && amount > 0 && <span className={cx(styles.fill, atLeast && styles.partial)} style={{ width: `${Math.min(1, amount / upperOf(goal)) * 100}%` }} />}
          {goal.type === 'range' && <span className={styles.mark} style={{ left: `${(goal.min / goal.max) * 100}%` }} />}
        </span>
      )}
      <VisuallyHidden>{`: ${spoken}. ${goal ? `${GOAL_NAME[goal.type]} ${goalNumbers(goal)} ${unit}.` : ''}${status ? ` ${status}.` : ''}`}</VisuallyHidden>
      <button type="button" className={styles.select} aria-label={`${name} details`} onClick={onSelect} />
    </div>
  );
}
