// How a target, a limit or a range is worded in the day's summary, and what remains until it.
import type { DisplayValue, TargetOutcome } from '../../nutrition/index.ts';
import type { NutrientGoal } from '../NutrientRow/NutrientRow.tsx';

const NUMBER = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });

/** "1,420", "7.5": a target number as the person entered it. */
export function goalNumber(n: number): string {
  return NUMBER.format(n);
}

/** "2,000", or "250–320" for a range. */
export const goalNumbers = (goal: NutrientGoal) => (goal.type === 'range' ? `${goalNumber(goal.min)}–${goalNumber(goal.max)}` : goalNumber(goal.value));

export const GOAL_NAME = { target: 'Target', limit: 'Limit', range: 'Range' } as const;

/** The end of a bar: the target or limit, or a range's upper bound. */
export const upperOf = (goal: NutrientGoal) => (goal.type === 'range' ? goal.max : goal.value);

/** The outcome in words, only where the total settles it. "Not reached yet" is never said. */
export function outcomeText(outcome: TargetOutcome, goal: NutrientGoal | undefined): string | null {
  if (outcome === 'met') return 'Target reached';
  if (outcome === 'above') return goal?.type === 'range' ? 'Above range' : 'Above limit';
  if (outcome === 'within' && goal?.type === 'range') return 'In range';
  return null;
}

/** The amount a mark can show, or null when the value is unknown or nothing is logged. */
export const plotted = (value: DisplayValue | null) => (value && value.kind !== 'unknown' ? value.value : null);

export interface Remaining {
  label: string;
  /** "up to" or "at least" when some foods have unknown values. */
  prefix: '' | 'up to' | 'at least';
  number: string;
  unit: string;
}

/** What the calorie ring says in the middle. A partial total leaves at most this much. */
export function remaining(value: DisplayValue | null, goal: NutrientGoal): Remaining {
  if (value?.kind === 'unknown') return { label: 'Remaining', prefix: '', number: 'Unknown', unit: '' };
  const eaten = value?.value ?? 0;
  const partial = value?.kind === 'at-least';
  const upper = upperOf(goal);
  if (eaten > upper) return { label: `Above ${goal.type}`, prefix: partial ? 'at least' : '', number: goalNumber(eaten - upper), unit: 'kcal' };
  if (goal.type === 'target' && eaten === upper) return { label: 'Target reached', prefix: '', number: '0', unit: 'kcal left' };
  if (goal.type === 'range' && eaten >= goal.min && !partial) return { label: 'In range', prefix: '', number: goalNumber(goal.max - eaten), unit: 'kcal left' };
  // Below a range, what remains is the way to its start.
  if (goal.type === 'range' && eaten < goal.min) return { label: 'To reach range', prefix: partial ? 'up to' : '', number: goalNumber(goal.min - eaten), unit: 'kcal' };
  return { label: 'Remaining', prefix: partial ? 'up to' : '', number: goalNumber(upper - eaten), unit: 'kcal' };
}
