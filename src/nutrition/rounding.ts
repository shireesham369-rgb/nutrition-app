// Display rounding (spec rule 6 and approved decision 1). The only place where numbers are rounded.
// Complete values round half up. Partial lower bounds round down, so "at least" never overstates the
// known amount. Unknown values have no number at all.
import type { NutrientKey } from './foodRecord.ts';
import type { NutrientAmount } from './nutrientValue.ts';
import { NutritionInputError } from './validate.ts';

/** Nutrients shown with one decimal under 10 and whole from 10. The rest are always whole numbers. */
const ONE_DECIMAL_UNDER_TEN: ReadonlySet<NutrientKey> = new Set([
  'fiber', 'sugar', 'addedSugar',
  'saturatedFat', 'vitaminD', 'vitaminE', 'niacin', 'vitaminB12', 'iron', 'zinc',
]);
/** Nutrients measured in very small amounts: two decimals under 1, one under 10 (V2, provisional until its screens). */
const TWO_DECIMALS_UNDER_ONE: ReadonlySet<NutrientKey> = new Set(['omega3', 'thiamin', 'riboflavin', 'vitaminB6', 'copper']);

type Decimals = 0 | 1 | 2;

/** Decimals for a value, chosen again after rounding (0.996 becomes 1.0, and 9.96 becomes 10). */
function decimalsFor(key: NutrientKey, value: number): Decimals {
  if (TWO_DECIMALS_UNDER_ONE.has(key) && value < 1) return 2;
  return (ONE_DECIMAL_UNDER_TEN.has(key) || TWO_DECIMALS_UNDER_ONE.has(key)) && value < 10 ? 1 : 0;
}

export interface DisplayValue {
  readonly kind: 'value' | 'at-least' | 'unknown';
  /** The rounded number to show, or null when unknown. */
  readonly value: number | null;
  /** Decimal places to show. */
  readonly decimals: Decimals;
  /** Items missing data, shown with "at least". */
  readonly missing: number;
  readonly estimated: boolean;
}

// Scaled values within this distance of a whole step are treated as on it (binary floating-point noise,
// as in 0.15 × 10 = 1.4999999999999998).
const NOISE = 1e-9;

function roundHalfUp(value: number, decimals: Decimals): number {
  const f = 10 ** decimals;
  const r = Math.floor(value * f + 0.5 + NOISE) / f;
  return r;
}

function roundDown(value: number, decimals: Decimals): number {
  const f = 10 ** decimals;
  return Math.floor(value * f + NOISE) / f;
}

/** Rounds a calculated nutrient value for display. */
export function displayValue(key: NutrientKey, amount: NutrientAmount): DisplayValue {
  const base = { missing: amount.missing, estimated: amount.estimated };
  if (amount.value === null) return Object.freeze({ ...base, kind: 'unknown', value: null, decimals: 0 });
  if (!Number.isFinite(amount.value) || amount.value < 0) throw new NutritionInputError(key, 'cannot display this value');
  const partial = amount.status === 'partial';
  const round = partial ? roundDown : roundHalfUp;
  let decimals = decimalsFor(key, amount.value);
  let value = round(amount.value, decimals);
  // 9.96 rounds up to 10.0, which is shown as a whole number (and 0.996 to 1.0).
  const after = decimalsFor(key, value);
  if (after !== decimals) {
    decimals = after;
    value = round(amount.value, decimals);
  }
  return Object.freeze({ ...base, kind: partial ? 'at-least' : 'value', value, decimals });
}

/** Plain text for reports and tests, such as "65 kcal", "at least 7.9 g (2 missing)" or "unknown". */
export function formatDisplay(key: NutrientKey, amount: NutrientAmount, unit: string): string {
  const d = displayValue(key, amount);
  if (d.kind === 'unknown') return 'unknown';
  const text = `${d.value!.toFixed(d.decimals)} ${unit}`;
  return d.kind === 'at-least' ? `at least ${text} (${d.missing} missing)` : text;
}
