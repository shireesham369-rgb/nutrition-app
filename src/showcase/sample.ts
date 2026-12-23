// Sample display values for the showcase. Made-up demo data only (no user data); the numbers match
// the Figma reference frames so the frame checks can be compared with them.
import { NUTRIENT_META } from '../app/nutrients.ts';
import type { DisplayValue } from '../nutrition/index.ts';
import type { NutrientKey } from '../nutrition/foodRecord.ts';
import type { NutrientPart } from '../components/index.ts';

export const v = (value: number, estimated = false, decimals: 0 | 1 = 0): DisplayValue => ({
  kind: 'value',
  value,
  decimals,
  missing: 0,
  estimated,
});

export const atLeast = (value: number, missing: number, estimated = false): DisplayValue => ({
  kind: 'at-least',
  value,
  decimals: 0,
  missing,
  estimated,
});

export const unknownValue = (missing = 1): DisplayValue => ({ kind: 'unknown', value: null, decimals: 0, missing, estimated: false });

/** A summary part for one nutrient, as the screens will build it from the person's choices. */
export function part(nutrient: NutrientKey, value: DisplayValue | null): NutrientPart {
  return { nutrient, label: NUTRIENT_META[nutrient].short, unit: NUTRIENT_META[nutrient].unit, value };
}

export const noop = () => {};
