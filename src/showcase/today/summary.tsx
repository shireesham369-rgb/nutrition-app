// Options D1 and D2: other arrangements of the core nutrients, under review. Every progress mark uses the
// same olive tokens whatever the outcome, so a target that is not reached yet never looks like a warning.
import type { NutrientGoal, NutrientRowProps } from '../../components/index.ts';
import { isIncompleteZero, missingText, valueWords, VisuallyHidden } from '../../components/index.ts';
import { NUTRIENT_META } from '../../app/nutrients.ts';
import type { NutrientKey } from '../../nutrition/foodRecord.ts';
import { displayValue, type DisplayValue, type Nutrition, type TargetOutcome } from '../../nutrition/index.ts';
import styles from './summary.module.css';

type SummaryRow = NutrientRowProps & { outcome: TargetOutcome };

const upperOf = (goal: NutrientGoal) => (goal.type === 'range' ? goal.max : goal.value);

/** The outcome in words, only where the total settles it. "Not reached yet" is never said. */
function outcomeText(outcome: TargetOutcome, goal: NutrientGoal | undefined): string | null {
  if (outcome === 'met') return 'Target reached';
  if (outcome === 'above') return goal?.type === 'range' ? 'Above range' : 'Above limit';
  if (outcome === 'within' && goal?.type === 'range') return 'In range';
  return null;
}

function Amount({ value, unit, size }: { value: DisplayValue | null; unit: string; size: 'sizeLarge' | 'sizeRing' | 'sizeColumn' }) {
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
function Missing({ value, short }: { value: DisplayValue | null; short?: boolean }) {
  if (value?.kind !== 'at-least') return null;
  const text = short ? `${value.missing} ${value.missing === 1 ? 'food' : 'foods'} unknown` : missingText(value.missing, 'food');
  return (
    <span className={styles.note} aria-hidden="true">
      {text.charAt(0).toUpperCase() + text.slice(1)}
    </span>
  );
}

const plotted = (value: DisplayValue | null) => (value && value.kind !== 'unknown' ? value.value : null);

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

const Details = ({ name, onSelect }: { name: string; onSelect?: () => void }) =>
  onSelect ? <button type="button" className={styles.select} aria-label={`${name} details`} onClick={onSelect} /> : null;

// Ring geometry on a 128-unit square. A full ring is the target, the limit, or the top of the range.
const R = 58;
const LENGTH = 2 * Math.PI * R;

/** D1: calories as a ring. Without a target there is nothing to be a share of, so no ring is drawn. */
export function CalorieRing(props: SummaryRow) {
  const { name, goal, goalText, value, unit, outcome, onSelect } = props;
  if (!goal) return <CalorieBar {...props} />;
  const amount = plotted(value);
  const share = amount === null ? 0 : Math.min(1, amount / upperOf(goal));
  const angle = share * 2 * Math.PI - Math.PI / 2;
  const status = outcomeText(outcome, goal);
  return (
    <div className={styles.ringRow}>
      <div className={styles.ring}>
        <svg viewBox="0 0 128 128" aria-hidden="true" focusable="false">
          <g transform="rotate(-90 64 64)">
            <circle className={styles.ringTrack} cx={64} cy={64} r={R} />
            {goal.type === 'range' && (
              <circle className={styles.ringRange} cx={64} cy={64} r={R} strokeDasharray={`${(1 - goal.min / goal.max) * LENGTH} ${LENGTH}`} strokeDashoffset={(-goal.min / goal.max) * LENGTH} />
            )}
            {share > 0 && <circle className={styles.ringFill} cx={64} cy={64} r={R} strokeDasharray={`${share * LENGTH} ${LENGTH}`} />}
            {/* The bottom of the range, over the fill. Its top is where the ring closes. */}
            {goal.type === 'range' && <line className={styles.ringMark} x1={R - 6} x2={R + 6} transform={`translate(64 64) rotate(${(goal.min / goal.max) * 360})`} />}
          </g>
          {share > 0 && share < 1 && value?.kind === 'at-least' && <circle className={styles.ringHollow} cx={64 + R * Math.cos(angle)} cy={64 + R * Math.sin(angle)} r={4} />}
        </svg>
        <span className={styles.ringText}>
          <Amount value={value} unit={unit} size="sizeRing" />
        </span>
      </div>
      <div className={styles.info}>
        <span className={styles.name}>{name}</span>
        {goalText && <span className={styles.goal}>{goalText}</span>}
        {status && <span className={styles.note}>{status}</span>}
        <Missing value={value} />
      </div>
      <Details name={name} onSelect={onSelect} />
    </div>
  );
}

/** D2: calories as a large number over a full-width bar. */
export function CalorieBar({ name, goal, goalText, value, unit, outcome, onSelect }: SummaryRow) {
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

/** A meal's values in columns, in the same order on every card. With calories hidden, the values that remain always include fat. */
export function MealValues({ nutrition, last, showCalories }: { nutrition: Nutrition; last: 'fiber' | 'fat'; showCalories: boolean }) {
  const keys: readonly NutrientKey[] = showCalories ? ['energy', 'protein', 'carbs', last] : last === 'fat' ? ['protein', 'carbs', 'fat'] : ['protein', 'carbs', 'fat', 'fiber'];
  return (
    <span className={styles.mealValues}>
      {keys.map((k) => {
        const { short, unit } = NUTRIENT_META[k];
        const value = displayValue(k, nutrition[k]);
        const words = valueWords(value);
        return (
          <span key={k} className={styles.mealValue}>
            {words.prefix === 'at least' && (
              <span className={styles.small} aria-hidden="true">
                at least
              </span>
            )}
            <span className={words.hasUnit ? styles.mealNumber : styles.small} aria-hidden="true">
              {words.prefix === '≈' && '≈'}
              {words.number}
              {words.hasUnit && short && ` ${unit}`}
            </span>
            <span className={styles.small} aria-hidden="true">
              {short || unit}
            </span>
            <VisuallyHidden>
              {words.spoken(unit, 'food')} {short || 'calories'},{' '}
            </VisuallyHidden>
          </span>
        );
      })}
    </span>
  );
}
