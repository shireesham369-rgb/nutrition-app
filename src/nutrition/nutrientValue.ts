// The value of one nutrient in any calculated result, and the arithmetic on it (spec rule 4).
// A value is complete, partial ("at least") or unknown. Unknown is never 0, and no code path adds a default.
import { NUTRIENTS, type NutrientKey } from './foodRecord.ts';
import { assertFinite, NutritionInputError } from './validate.ts';

export type AmountStatus = 'complete' | 'partial' | 'unknown';

export interface NutrientAmount {
  /** The known amount at full precision: exact when complete, a lower bound when partial, null when unknown. */
  readonly value: number | null;
  readonly status: AmountStatus;
  /**
   * How many items of this sum lack data for the nutrient (unknown or themselves partial). An item is an
   * ingredient in a recipe, an entry in a meal or day total, or a day in an average. 0 when complete.
   */
  readonly missing: number;
  /**
   * True when any known part is estimated (estimated amount, FPED value, recipe). Kept apart from
   * `status`, so "Estimated" and "at least" are never confused.
   */
  readonly estimated: boolean;
}

/** Every supported nutrient. */
export type Nutrition = Readonly<Record<NutrientKey, NutrientAmount>>;

export const NUTRIENT_KEYS: readonly NutrientKey[] = NUTRIENTS.map((n) => n.key);

const UNKNOWN: NutrientAmount = Object.freeze({ value: null, status: 'unknown', missing: 1, estimated: false });

/** A single known value. 0 is a genuine zero. */
export function known(value: number, estimated = false): NutrientAmount {
  if (!Number.isFinite(value) || value < 0) throw new NutritionInputError('value', 'must be a finite number of at least 0');
  return Object.freeze({ value, status: 'complete', missing: 0, estimated });
}

/** A single unknown value. It counts as one item missing data. */
export function unknown(): NutrientAmount {
  return UNKNOWN;
}

/** Known or unknown from a stored value, where null means unknown. */
export function fromStored(value: number | null, estimated = false): NutrientAmount {
  return value === null ? UNKNOWN : known(value, estimated);
}

/**
 * Sum of items (spec rule 4). The known parts are added at full precision. Any unknown or partial item
 * makes the sum partial ("at least") and is counted in `missing`; if no item has a known part the sum
 * is unknown. An empty list has no total: callers report "No entries" instead of 0.
 */
export function sumAmounts(items: readonly NutrientAmount[]): NutrientAmount {
  if (items.length === 0) throw new NutritionInputError('items', 'a total needs at least one item');
  let sum = 0;
  let compensation = 0; // Neumaier summation keeps long sums (a year of entries) accurate.
  let knownParts = 0;
  let missing = 0;
  let estimated = false;
  for (const item of items) {
    if (item.status !== 'complete') missing++;
    if (item.value === null) continue;
    knownParts++;
    estimated ||= item.estimated;
    const t = sum + item.value;
    compensation += Math.abs(sum) >= Math.abs(item.value) ? sum - t + item.value : item.value - t + sum;
    sum = t;
  }
  if (knownParts === 0) return Object.freeze({ value: null, status: 'unknown', missing, estimated: false });
  const value = assertFinite('sum', sum + compensation);
  return Object.freeze({ value, status: missing > 0 ? 'partial' : 'complete', missing, estimated });
}

/** Scales a value by a finite factor of at least 0. Status and missing count are unchanged. */
export function scaleAmount(amount: NutrientAmount, factor: number): NutrientAmount {
  if (!Number.isFinite(factor) || factor < 0) throw new NutritionInputError('factor', 'must be a finite number of at least 0');
  if (amount.value === null) return amount;
  return Object.freeze({ ...amount, value: assertFinite('scaled value', amount.value * factor) });
}

/** Marks a known value as estimated. Unknown stays unknown (it has no value to estimate). */
export function markEstimated(amount: NutrientAmount): NutrientAmount {
  if (amount.value === null || amount.estimated) return amount;
  return Object.freeze({ ...amount, estimated: true });
}

/** Builds a Nutrition by calling `fn` for each nutrient. */
export function nutritionFrom(fn: (key: NutrientKey, index: number) => NutrientAmount): Nutrition {
  const out = {} as Record<NutrientKey, NutrientAmount>;
  NUTRIENT_KEYS.forEach((key, i) => (out[key] = fn(key, i)));
  return Object.freeze(out);
}

/** A positional array in NUTRIENTS order from named values; every nutrient left out is null (unknown). */
export function storedValues(known: Partial<Record<NutrientKey, number | null>>): (number | null)[] {
  return NUTRIENT_KEYS.map((k) => known[k] ?? null);
}

/** Nutrition from stored values in NUTRIENTS order, with the keys that are estimated. */
export function nutritionFromValues(values: readonly (number | null)[], estimated: readonly NutrientKey[] = []): Nutrition {
  if (values.length !== NUTRIENT_KEYS.length) throw new NutritionInputError('nutrients', `needs ${NUTRIENT_KEYS.length} values`);
  return nutritionFrom((key, i) => fromStored(values[i], estimated.includes(key)));
}

export function sumNutrition(items: readonly Nutrition[]): Nutrition {
  return nutritionFrom((key) => sumAmounts(items.map((n) => n[key])));
}

export function scaleNutrition(nutrition: Nutrition, factor: number): Nutrition {
  return nutritionFrom((key) => scaleAmount(nutrition[key], factor));
}

export function markNutritionEstimated(nutrition: Nutrition): Nutrition {
  return nutritionFrom((key) => markEstimated(nutrition[key]));
}
