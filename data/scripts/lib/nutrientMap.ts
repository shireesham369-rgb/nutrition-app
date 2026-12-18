// How each V1 nutrient maps to USDA data. Documented in data/NUTRIENT_MAPPING.md.
// The build checks every mapping against the nutrient.csv shipped in each dataset,
// so a renamed nutrient or changed unit stops the build.
import { NUTRIENTS, type NutrientKey } from '../../../src/nutrition/foodRecord.ts';

export interface UsdaNutrient {
  key: NutrientKey;
  /** FoodData Central nutrient id, used by SR Legacy food_nutrient.csv. */
  fdcId: string;
  /** Legacy nutrient number, used by the FNDDS 2024-10-31 food_nutrient.csv. */
  nutrientNbr: string;
  /** Unit name as USDA writes it in nutrient.csv. */
  usdaUnit: 'KCAL' | 'G' | 'MG';
}

/** Added sugar has no USDA nutrient row; it comes from FPED (see fped.ts). */
export const USDA_NUTRIENTS: UsdaNutrient[] = [
  { key: 'energy', fdcId: '1008', nutrientNbr: '208', usdaUnit: 'KCAL' },
  { key: 'protein', fdcId: '1003', nutrientNbr: '203', usdaUnit: 'G' },
  { key: 'carbs', fdcId: '1005', nutrientNbr: '205', usdaUnit: 'G' },
  { key: 'fat', fdcId: '1004', nutrientNbr: '204', usdaUnit: 'G' },
  { key: 'fiber', fdcId: '1079', nutrientNbr: '291', usdaUnit: 'G' },
  { key: 'sugar', fdcId: '2000', nutrientNbr: '269', usdaUnit: 'G' },
  { key: 'sodium', fdcId: '1093', nutrientNbr: '307', usdaUnit: 'MG' },
];

/** Expected USDA nutrient names (prefix match, since USDA wording varies slightly by dataset). */
const EXPECTED_NAMES: Record<string, string> = {
  energy: 'Energy',
  protein: 'Protein',
  carbs: 'Carbohydrate, by difference',
  fat: 'Total lipid (fat)',
  fiber: 'Fiber, total dietary',
  sugar: 'Total Sugars|Sugars, Total',
  sodium: 'Sodium, Na',
};

const APP_UNITS: Record<UsdaNutrient['usdaUnit'], string> = { KCAL: 'kcal', G: 'g', MG: 'mg' };

export const nutrientIndex = (key: NutrientKey): number => NUTRIENTS.findIndex((n) => n.key === key);

/**
 * Checks the mapping against a dataset's nutrient.csv rows. Throws on any mismatch
 * of name or unit, and checks that the app's unit equals the USDA unit (no conversion).
 */
export function verifyNutrientTable(
  rows: Record<string, string>[],
  dataset: string,
): void {
  for (const m of USDA_NUTRIENTS) {
    const row = rows.find((r) => r.id === m.fdcId);
    if (!row) throw new Error(`${dataset}: nutrient ${m.fdcId} (${m.key}) missing from nutrient.csv`);
    if (row.nutrient_nbr.replace(/\.0$/, '') !== m.nutrientNbr) {
      throw new Error(`${dataset}: nutrient ${m.fdcId} has number ${row.nutrient_nbr}, expected ${m.nutrientNbr}`);
    }
    if (row.unit_name !== m.usdaUnit) {
      throw new Error(`${dataset}: ${m.key} unit is ${row.unit_name}, expected ${m.usdaUnit}`);
    }
    if (!EXPECTED_NAMES[m.key].split('|').some((n) => row.name.startsWith(n))) {
      throw new Error(`${dataset}: nutrient ${m.fdcId} is "${row.name}", expected ${EXPECTED_NAMES[m.key]}`);
    }
    const appUnit = NUTRIENTS[nutrientIndex(m.key)].unit;
    if (appUnit !== APP_UNITS[m.usdaUnit]) throw new Error(`${m.key}: app unit ${appUnit} differs from USDA ${m.usdaUnit}`);
  }
}
