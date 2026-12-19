// Sample display values for the showcase. Made-up demo data only (no user data); the numbers match
// the Figma reference frames so the frame checks can be compared with them.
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

const LABELS: Record<NutrientKey, { label: string; unit: string }> = {
  energy: { label: '', unit: 'kcal' },
  protein: { label: 'protein', unit: 'g' },
  carbs: { label: 'carbs', unit: 'g' },
  fat: { label: 'fat', unit: 'g' },
  fiber: { label: 'fiber', unit: 'g' },
  sugar: { label: 'total sugars', unit: 'g' },
  addedSugar: { label: 'added sugars', unit: 'g' },
  sodium: { label: 'sodium', unit: 'mg' },
};

/** A summary part for one nutrient, as the screens will build it from the person's choices. */
export function part(nutrient: NutrientKey, value: DisplayValue | null): NutrientPart {
  return { nutrient, ...LABELS[nutrient], value };
}

export const noop = () => {};
