// The core nutrients on Today (V2 plan A7, layout D2): calories as a large number over a bar, then protein,
// carbs and fat side by side. Every progress mark uses the same olive tokens whatever the outcome, so a
// target that is not reached yet never looks like a warning.
import type { DisplayValue, TargetOutcome } from '../../nutrition/index.ts';
import type { NutrientGoal, NutrientRowProps } from '../NutrientRow/NutrientRow.tsx';
import { isIncompleteZero, missingText, valueWords } from '../shared/nutrientText.ts';
import { VisuallyHidden } from '../VisuallyHidden/VisuallyHidden.tsx';
import styles from './DaySummary.module.css';

export type SummaryRow = NutrientRowProps & { outcome: TargetOutcome };

export const upperOf = (goal: NutrientGoal) => (goal.type === 'range' ? goal.max : goal.value);

/** The outcome in words, only where the total settles it. "Not reached yet" is never said. */
export function outcomeText(outcome: TargetOutcome, goal: NutrientGoal | undefined): string | null {
  if (outcome === 'met') return 'Target reached';
  if (outcome === 'above') return goal?.type === 'range' ? 'Above range' : 'Above limit';
  if (outcome === 'within' && goal?.type === 'range') return 'In range';
  return null;
}

export function Amount({ value, unit, size }: { value: DisplayValue | null; unit: string; size: 'sizeLarge' | 'sizeColumn' | 'sizeRing' }) {
  const words = valueWords(value);
  const text = value?.kind === 'unknown' || isIncompleteZero(value);
  return (
    <>
      <span className={`${styles.amount} ${styles[size]}`} aria-hidden="true">
        {words.prefix === 'at least' && <span className={styles.small}>at least</span>}
        <span className={text ? styles.unknown : styles.number}>
          {words.prefix === '≈' && '≈'}
          {words.number}
        </span>
        {words.hasUnit && <span className={styles.small}>{unit}</span>}
      </span>
      <VisuallyHidden>{words.spoken(unit, 'food')}</VisuallyHidden>
    </>
  );
}

/** `short` fits a column of three. Screen readers hear the full wording with the amount. */
export function Missing({ value, short }: { value: DisplayValue | null; short?: boolean }) {
  if (value?.kind !== 'at-least') return null;
  const text = short ? `${value.missing} ${value.missing === 1 ? 'food' : 'foods'} unknown` : missingText(value.missing, 'food');
  return (
    <span className={styles.note} aria-hidden="true">
      {text.charAt(0).toUpperCase() + text.slice(1)}
    </span>
  );
}

export const plotted = (value: DisplayValue | null) => (value && value.kind !== 'unknown' ? value.value : null);

/** Where the goal, or a range's upper bound, sits on the bar: the Nutrient Row's ruler (77 of 96). */
const GOAL_AT = 77 / 96;

/** The Nutrient Row's ruler at any width: goal mark, range band, limit zone, and a hollow end for a partial total. */
function GoalBar({ goal, value, calories }: { goal: NutrientGoal; value: DisplayValue | null; calories?: boolean }) {
  const at = (n: number) => `${Math.min(1, (n / upperOf(goal)) * GOAL_AT) * 100}%`;
  const amount = plotted(value);
  return (
    <span className={`${styles.bar} ${calories ? styles.calories : ''}`} aria-hidden="true">
      <span className={styles.track} />
      {goal.type === 'limit' && <span className={styles.limitZone} style={{ left: at(goal.value) }} />}
      {goal.type === 'range' && <span className={styles.range} style={{ left: at(goal.min), right: `${(1 - GOAL_AT) * 100}%` }} />}
      {goal.type === 'range' && <span className={styles.mark} style={{ left: at(goal.min) }} />}
      <span className={styles.mark} style={{ left: at(upperOf(goal)) }} />
      {amount !== null && <span className={styles.fill} style={{ width: at(amount) }} />}
      {amount !== null && <span className={`${styles.marker} ${value?.kind === 'at-least' ? styles.hollow : ''}`} style={{ left: at(amount) }} />}
    </span>
  );
}

export const Details = ({ name, onSelect }: { name: string; onSelect?: () => void }) =>
  onSelect ? <button type="button" className={styles.select} aria-label={`${name} details`} onClick={onSelect} /> : null;

/** Calories as a large number over a full-width bar. Without a target there is no bar. */
export function CalorieSummary({ name, goal, goalText, value, unit, outcome, onSelect }: SummaryRow) {
  const status = outcomeText(outcome, goal);
  return (
    <div className={styles.calorieBar}>
      <div className={styles.calorieLine}>
        <div className={styles.info}>
          <span className={styles.name}>{name}</span>
          {goalText && <span className={styles.goal}>{goalText}</span>}
          {status && <span className={styles.note}>{status}</span>}
          <Missing value={value} />
        </div>
        <Amount value={value} unit={unit} size="sizeLarge" />
      </div>
      {goal && <GoalBar goal={goal} value={value} calories />}
      <Details name={name} onSelect={onSelect} />
    </div>
  );
}

/** Protein, carbs and fat side by side. */
export function MacroColumns({ rows }: { rows: readonly SummaryRow[] }) {
  return (
    <div className={styles.columns}>
      {rows.map(({ name, goal, goalText, value, unit, outcome, onSelect }) => {
        const status = outcomeText(outcome, goal);
        return (
          <div key={name} className={styles.column}>
            <span className={styles.name}>{name}</span>
            <Amount value={value} unit={unit} size="sizeColumn" />
            {goal && <GoalBar goal={goal} value={value} />}
            {goalText && <span className={styles.goal}>{goalText}</span>}
            {status && <span className={styles.note}>{status}</span>}
            <Missing value={value} short />
            <Details name={name} onSelect={onSelect} />
          </div>
        );
      })}
    </div>
  );
}
