import type { DisplayValue } from '../../nutrition/index.ts';
import { cx } from '../shared/cx.ts';
import { isIncompleteZero, missingText, valueWords } from '../shared/nutrientText.ts';
import styles from './NutrientRow.module.css';

/** Figma property Goal. Target is the spec's minimum, Limit its maximum. */
export type NutrientGoal =
  | { type: 'target'; value: number }
  | { type: 'range'; min: number; max: number }
  | { type: 'limit'; value: number };

export type NutrientTone = 'calories' | 'protein' | 'carbs' | 'fat' | 'default';

export interface NutrientRowProps {
  /** Figma property Nutrient, e.g. "Protein". */
  name: string;
  /** Figma property Goal (text), e.g. "Target 140 g". Omit when the person set no target. */
  goalText?: string;
  /** The goal behind the ruler. Without one, no ruler is drawn. */
  goal?: NutrientGoal;
  /** The engine's display value; null when nothing is logged (no total: shows "—"). */
  value: DisplayValue | null;
  /** Figma property Unit, e.g. "g" or "kcal". */
  unit: string;
  /** Bar colour: the nutrient's progress token. */
  tone?: NutrientTone;
  /** What the missing-data count counts, e.g. "food" → "Unknown for 2 foods". */
  missingNoun?: string;
  /** Figma properties Show status and Status. Off by default, as on the approved screens. */
  status?: string;
  /** Figma property Show value marker. */
  showValueMarker?: boolean;
  /**
   * Decision 4 comparison only: the original Figma ruler, or the proposed treatment, which keeps the
   * soft fills and adds visible bound labels under the ruler. Defaults to the Figma ruler.
   */
  treatment?: 'figma' | 'labelled';
  /** Opens this nutrient's details. The whole row is then one 44 px target. */
  onSelect?: () => void;
}

// Ruler geometry from Figma (a 96 × 16 scale): the goal (or a range's upper bound) sits at x = 77.
const W = 96;
const GOAL_X = 77;
const MARKER_R = 6;

function scaleX(v: number, upper: number) {
  return Math.max(0, Math.min(W - MARKER_R, (v / upper) * GOAL_X));
}

function Ruler({ goal, value, tone, hollow, showMarker }: { goal: NutrientGoal; value: number | null; tone: NutrientTone; hollow: boolean; showMarker: boolean }) {
  const upper = goal.type === 'range' ? goal.max : goal.value;
  const x = value === null ? null : scaleX(value, upper);
  const lowerX = goal.type === 'range' ? scaleX(goal.min, upper) : null;
  return (
    <svg className={styles.ruler} viewBox={`0 0 ${W} 16`} aria-hidden="true" focusable="false" data-goal={goal.type}>
      <rect className={styles.track} x={0} y={7} width={W} height={2} />
      {goal.type === 'limit' && (
        <path className={styles.limitZone} d={`M${GOAL_X} 0H${W - 4}a4 4 0 0 1 4 4v8a4 4 0 0 1-4 4H${GOAL_X}z`} />
      )}
      {lowerX !== null && <rect className={styles.range} x={lowerX + 1} y={0} width={GOAL_X - lowerX - 2} height={16} />}
      {lowerX !== null && <rect className={styles.goalMark} x={lowerX - 1} y={-2} width={2} height={20} rx={1} />}
      <rect className={styles.goalMark} x={GOAL_X - 1} y={-2} width={2} height={20} rx={1} />
      {x !== null && (
        <g className={styles[`tone-${tone}`]} data-testid="ruler-progress">
          <rect className={styles.bar} x={0} y={6} width={x} height={4} rx={2} />
          {showMarker && (
            <>
              <circle className={hollow ? styles.markerStroke : styles.markerRing} cx={x} cy={8} r={MARKER_R} />
              <circle className={hollow ? styles.markerRing : styles.markerStroke} cx={x} cy={8} r={MARKER_R - 2} />
            </>
          )}
        </g>
      )}
    </svg>
  );
}

/** Figma component "Nutrient Row" (Goal: Target, Range, Limit × Data: Complete, Incomplete). */
export function NutrientRow({
  name,
  goalText,
  goal,
  value,
  unit,
  tone = 'default',
  missingNoun = 'food',
  status,
  showValueMarker = true,
  treatment = 'figma',
  onSelect,
}: NutrientRowProps) {
  const words = valueWords(value);
  const data = value?.kind === 'at-least' ? 'incomplete' : value?.kind === 'unknown' ? 'unknown' : value ? 'complete' : 'none';
  const plotted = value && value.kind !== 'unknown' ? value.value : null;
  return (
    <div className={cx(styles.row, onSelect && styles.selectable)} data-data={data}>
      <div className={styles.info}>
        <span className={styles.name}>{name}</span>
        {goalText && <span className={styles.goal}>{goalText}</span>}
      </div>
      {goal && (
        <div className={styles.scale}>
          <Ruler goal={goal} value={plotted} tone={tone} hollow={data === 'incomplete'} showMarker={showValueMarker} />
          {treatment === 'labelled' && <BoundLabels goal={goal} />}
        </div>
      )}
      <div className={styles.value}>
        <span className={styles.amount} aria-hidden="true">
          {words.prefix && words.prefix !== '≈' && <span className={styles.prefix}>{words.prefix}</span>}
          <span className={cx(styles.number, (data === 'unknown' || isIncompleteZero(value)) && styles.unknownText)}>
            {words.prefix === '≈' ? '≈' : ''}
            {words.number}
          </span>
          {words.hasUnit && <span className={styles.unit}>{unit}</span>}
        </span>
        <span className={styles.spoken}>{words.spoken(unit, missingNoun)}</span>
        {value?.kind === 'at-least' && <span className={styles.missing} aria-hidden="true">{capitalise(missingText(value.missing, missingNoun))}</span>}
        {status && <span className={styles.status}>{status}</span>}
      </div>
      {onSelect && <button type="button" className={styles.select} aria-label={`${name} details`} onClick={onSelect} />}
    </div>
  );
}

function BoundLabels({ goal }: { goal: NutrientGoal }) {
  const text = goal.type === 'range' ? `${goal.min}–${goal.max}` : goal.type === 'limit' ? `≤ ${goal.value}` : `≥ ${goal.value}`;
  return (
    <span className={styles.boundLabel} aria-hidden="true">
      {text}
    </span>
  );
}

function capitalise(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
