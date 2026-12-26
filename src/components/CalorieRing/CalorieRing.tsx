// The day's calories (V2 Today, layout C3): consumed, what remains inside three quarters of a ring, and the
// target. Without a target nothing remains and there is no share to draw, so the amount stands alone.
import type { DisplayValue, TargetOutcome } from '../../nutrition/index.ts';
import type { NutrientGoal } from '../NutrientRow/NutrientRow.tsx';
import { GOAL_NAME, goalNumbers, outcomeText, plotted, remaining, upperOf } from '../shared/goalText.ts';
import { valueWords } from '../shared/nutrientText.ts';
import { VisuallyHidden } from '../VisuallyHidden/VisuallyHidden.tsx';
import styles from './CalorieRing.module.css';

export interface CalorieRingProps {
  /** The day's total, or null when nothing is logged: then 0 is a real zero. */
  value: DisplayValue | null;
  goal?: NutrientGoal;
  outcome: TargetOutcome;
  /** Opens the calorie details. */
  onSelect: () => void;
}

// The ring's geometry on a 160 × 142 view: open at the bottom.
const R = 74;
const SWEEP = 270;
const LENGTH = (2 * Math.PI * R * SWEEP) / 360;

export function CalorieRing({ value, goal, outcome, onSelect }: CalorieRingProps) {
  const eaten = plotted(value);
  const words = valueWords(value);
  const number = value ? words.number : '0';
  const spoken = value ? words.spoken('kcal', 'food') : '0 kcal, nothing logged';
  const atLeast = value?.kind === 'at-least';
  const details = <button type="button" className={styles.select} aria-label="Calories details" onClick={onSelect} />;
  if (!goal) {
    return (
      <div className={styles.noTarget}>
        <span className={styles.small} aria-hidden="true">
          {atLeast ? 'Consumed, at least' : 'Consumed'}
        </span>
        <span className={styles.focal} aria-hidden="true">
          {number}
          {(!value || words.hasUnit) && <span className={styles.small}> kcal</span>}
        </span>
        <VisuallyHidden>{`Calories: ${spoken}. No target set.`}</VisuallyHidden>
        {details}
      </div>
    );
  }
  const share = eaten === null ? 0 : Math.min(1, eaten / upperOf(goal));
  const middle = remaining(value, goal);
  const end = ((135 + share * SWEEP) * Math.PI) / 180;
  const status = outcomeText(outcome, goal);
  return (
    <div className={styles.container}>
      <div className={styles.calories}>
        <div className={styles.side} aria-hidden="true">
          <span className={styles.small}>Consumed</span>
          {atLeast && <span className={styles.small}>at least</span>}
          <span className={styles.sideNumber}>{number}</span>
        </div>
        <div className={styles.ring} aria-hidden="true">
          <svg viewBox="0 0 160 142" focusable="false">
            <g transform="rotate(135 80 80)">
              <circle className={styles.track} cx={80} cy={80} r={R} strokeDasharray={`${LENGTH} 999`} />
              {share > 0 && <circle className={styles.fill} cx={80} cy={80} r={R} strokeDasharray={`${share * LENGTH} 999`} />}
              {goal.type === 'range' && <line className={styles.mark} x1={R - 8} x2={R + 6} transform={`translate(80 80) rotate(${(goal.min / goal.max) * SWEEP})`} />}
            </g>
            {atLeast && share > 0 && share < 1 && <circle className={styles.openEnd} cx={80 + R * Math.cos(end)} cy={80 + R * Math.sin(end)} r={5} />}
          </svg>
          <div className={styles.middle}>
            <span className={styles.small}>{[middle.label, middle.prefix].filter(Boolean).join(', ')}</span>
            <span className={middle.number === 'Unknown' ? styles.sideNumber : styles.focal}>{middle.number}</span>
            <span className={styles.small}>{middle.unit}</span>
          </div>
        </div>
        <div className={styles.side} aria-hidden="true">
          <span className={styles.small}>{GOAL_NAME[goal.type]}</span>
          <span className={styles.sideNumber}>{goalNumbers(goal)}</span>
        </div>
        <VisuallyHidden>
          {`Calories: consumed ${spoken}. ${GOAL_NAME[goal.type]} ${goalNumbers(goal)} kcal. ${middle.label}: ${[middle.prefix, middle.number, middle.unit].filter(Boolean).join(' ')}.${status && status !== middle.label ? ` ${status}.` : ''}`}
        </VisuallyHidden>
        {details}
      </div>
    </div>
  );
}
