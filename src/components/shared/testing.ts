// Helpers for component tests: display values in the nutrition engine's shape.
import type { DisplayValue } from '../../nutrition/index.ts';
import type { NutrientKey } from '../../nutrition/foodRecord.ts';
import type { NutrientPart } from './nutrientText.ts';

export const value = (n: number, estimated = false): DisplayValue => ({ kind: 'value', value: n, decimals: 0, missing: 0, estimated });
export const atLeast = (n: number, missing: number, estimated = false): DisplayValue => ({ kind: 'at-least', value: n, decimals: 0, missing, estimated });
export const unknown = (missing = 1): DisplayValue => ({ kind: 'unknown', value: null, decimals: 0, missing, estimated: false });

const UNITS: Partial<Record<NutrientKey, [string, string]>> = {
  energy: ['', 'kcal'],
  protein: ['protein', 'g'],
  fiber: ['fiber', 'g'],
  sodium: ['sodium', 'mg'],
  carbs: ['carbs', 'g'],
};
export const part = (nutrient: NutrientKey, v: DisplayValue | null): NutrientPart => {
  const [label, unit] = UNITS[nutrient] ?? [nutrient, 'g'];
  return { nutrient, label, unit, value: v };
};
