// Target evaluation for a day's total (spec "Nutrients, goals and targets" and rule 4, with the approved
// refinement for partial totals). Targets are entered by the person; the engine never creates one.
// Comparisons use unrounded values.
import type { NutrientAmount } from './nutrientValue.ts';
import { atLeast, greaterThan, LIMITS, NutritionInputError, requirePositive } from './validate.ts';

export type Target =
  | { readonly type: 'none' }
  | { readonly type: 'minimum'; readonly min: number }
  | { readonly type: 'maximum'; readonly max: number }
  | { readonly type: 'range'; readonly min: number; readonly max: number };

export type TargetOutcome =
  | 'no-target'
  | 'no-entries' // nothing logged that day: no bar, never "0 achieved"
  | 'met' // minimum reached (a lower bound may reach it)
  | 'below' // complete total under the minimum, or under a range
  | 'within' // complete total inside a maximum or range
  | 'above' // over a maximum or range; with a partial total, the known amount alone is already over
  | 'undetermined'; // missing data means the outcome cannot be determined yet

export interface TargetResult {
  readonly outcome: TargetOutcome;
  /** True when the outcome was decided from a partial ("at least") total. */
  readonly fromLowerBound: boolean;
  /** Items missing data in the total, for the "not determined" explanation. */
  readonly missing: number;
}

/** Throws unless the target is valid: finite values above 0, and a range with min below max. */
export function validateTarget(target: Target): Target {
  switch (target?.type) {
    case 'none':
      return target;
    case 'minimum':
      requirePositive('min', target.min, LIMITS.target);
      return target;
    case 'maximum':
      requirePositive('max', target.max, LIMITS.target);
      return target;
    case 'range':
      requirePositive('min', target.min, LIMITS.target);
      requirePositive('max', target.max, LIMITS.target);
      if (!(target.min < target.max)) throw new NutritionInputError('range', 'the minimum must be below the maximum');
      return target;
    default:
      throw new NutritionInputError('type', 'must be none, minimum, maximum or range');
  }
}

/**
 * Compares a day's total with a target.
 * - Minimum: a complete or partial total that reaches it is met. A partial total below it is undetermined.
 * - Maximum and range: judged only on a complete total, except that a partial total whose known amount
 *   is already above the maximum is a confirmed "above". Anything else partial is undetermined.
 * - Unknown totals are undetermined. Days with no entries are "no-entries".
 * Values equal to a limit count as met or within (floating-point noise is ignored).
 */
export function evaluateTarget(total: NutrientAmount | null, target: Target): TargetResult {
  validateTarget(target);
  const result = (outcome: TargetOutcome, fromLowerBound = false): TargetResult =>
    Object.freeze({ outcome, fromLowerBound, missing: total?.missing ?? 0 });
  if (target.type === 'none') return result('no-target');
  if (total === null) return result('no-entries');
  if (total.value === null) return result('undetermined');
  const v = total.value;
  const partial = total.status === 'partial';
  switch (target.type) {
    case 'minimum':
      if (atLeast(v, target.min)) return result('met', partial);
      return result(partial ? 'undetermined' : 'below');
    case 'maximum':
      if (greaterThan(v, target.max)) return result('above', partial);
      return result(partial ? 'undetermined' : 'within');
    case 'range':
      if (greaterThan(v, target.max)) return result('above', partial);
      if (partial) return result('undetermined');
      return result(atLeast(v, target.min) ? 'within' : 'below');
  }
}

/** The known amount as a fraction of a limit, for drawing a bar. null when unknown. Not capped. */
export function fractionOf(total: NutrientAmount | null, limit: number): number | null {
  requirePositive('limit', limit, LIMITS.target);
  if (!total || total.value === null) return null;
  return total.value / limit;
}
