// The compact form entries store (storage format 2). With 29 nutrients, spelling out
// { value, status, missing, estimated } for each would make five years of entries too large to back up.
// The states stay distinct, and nothing is ever filled in:
//   12.5                a complete, not estimated value; 0 is a genuine zero
//   null                unknown for one item
//   [12.5, 2, 1]        any other state: [known part or null, items missing data, estimated 0 or 1]
//   (key left out)      not recorded: the entry was logged before the app stored this nutrient
// Reading gives exactly the engine's NutrientAmount back; "not recorded" reads as unknown, never as 0.
import type { NutrientKey } from './foodRecord.ts';
import { NUTRIENT_KEYS, nutritionFrom, unknown, type NutrientAmount, type Nutrition } from './nutrientValue.ts';
import { NutritionInputError } from './validate.ts';

export type CompactAmount = number | null | readonly [value: number | null, missing: number, estimated: 0 | 1];
export type CompactNutrition = Readonly<Partial<Record<NutrientKey, CompactAmount>>>;

const isCount = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;
const isValue = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;

/**
 * Compacts one amount. It refuses an amount whose number and status disagree (such as an unknown stored
 * as 0) instead of choosing one of them, so a damaged value can never turn into a believable one.
 */
export function compactAmount(a: NutrientAmount, field = 'amount'): CompactAmount {
  const status = a.value === null ? 'unknown' : a.missing > 0 ? 'partial' : 'complete';
  if (a.status !== status) throw new NutritionInputError(field, `its value and its status (${String(a.status)}) disagree`);
  if (typeof a.estimated !== 'boolean') throw new NutritionInputError(field, 'must say whether it is estimated');
  if (!isCount(a.missing)) throw new NutritionInputError(field, 'needs a whole missing count');
  if (a.value === null) {
    if (a.missing < 1 || a.estimated) throw new NutritionInputError(field, 'an unknown value is missing data and is not an estimate');
    return a.missing === 1 ? null : Object.freeze([null, a.missing, 0] as const);
  }
  if (!isValue(a.value)) throw new NutritionInputError(field, 'must be null or a finite number of at least 0');
  return a.missing === 0 && !a.estimated ? a.value : Object.freeze([a.value, a.missing, a.estimated ? 1 : 0] as const);
}

/** What is wrong with a stored compact amount, or null. Each state has exactly one accepted form. */
export function compactAmountProblem(v: unknown): string | null {
  if (v === null || isValue(v)) return null;
  if (!Array.isArray(v)) return 'must be null, a finite number of at least 0, or [value, missing, estimated]';
  if (v.length !== 3) return 'needs its value, missing count and estimated marker';
  const [value, missing, estimated] = v as unknown[];
  if (!isCount(missing)) return 'needs a whole missing count of at least 0';
  if (estimated !== 0 && estimated !== 1) return 'the estimated marker must be 0 or 1';
  if (value === null) {
    if (estimated === 1) return 'an unknown value cannot be estimated';
    return missing > 1 ? null : 'an unknown value for one item is stored as null';
  }
  if (!isValue(value)) return 'must be null or a finite number of at least 0';
  return missing > 0 || estimated === 1 ? null : 'a complete value is stored as a plain number';
}

export function expandAmount(v: CompactAmount | undefined): NutrientAmount {
  if (v === undefined || v === null) return unknown();
  if (typeof v === 'number') return Object.freeze({ value: v, status: 'complete', missing: 0, estimated: false });
  const [value, missing, estimated] = v;
  return Object.freeze({ value, status: value === null ? 'unknown' : missing > 0 ? 'partial' : 'complete', missing, estimated: estimated === 1 });
}

export function compactNutrition(n: Nutrition): CompactNutrition {
  const out: Partial<Record<NutrientKey, CompactAmount>> = {};
  for (const k of NUTRIENT_KEYS) out[k] = compactAmount(n[k], k);
  return Object.freeze(out);
}

export function expandNutrition(c: CompactNutrition): Nutrition {
  return nutritionFrom((k) => expandAmount(c[k]));
}
