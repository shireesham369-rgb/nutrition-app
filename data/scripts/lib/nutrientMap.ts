// How each nutrient maps to USDA data. Documented in data/NUTRIENT_MAPPING.md.
// The build checks every mapping against the nutrient.csv shipped in each dataset,
// so a renamed nutrient or changed unit stops the build.
import { NUTRIENTS, type NutrientKey } from '../../../src/nutrition/foodRecord.ts';

export interface UsdaNutrient {
  /** The app nutrient, or a part that only feeds a calculated one (see OMEGA3_PARTS). */
  key: Exclude<NutrientKey, 'addedSugar' | 'omega3'> | 'epa' | 'dha';
  /** FoodData Central nutrient id, used by SR Legacy food_nutrient.csv. */
  fdcId: string;
  /** Legacy nutrient number, used by the FNDDS 2024-10-31 food_nutrient.csv. */
  nutrientNbr: string;
  /** Unit name as USDA writes it in nutrient.csv. */
  usdaUnit: 'KCAL' | 'G' | 'MG' | 'UG';
}

/**
 * Omega-3 has no single USDA row. It is EPA + DHA, the two long-chain omega-3 fats both datasets report, and
 * only when both are known: one of them alone would understate it. It never includes ALA, which USDA reports
 * for too few foods, so the app names it "Omega-3 (EPA + DHA)".
 */
export const OMEGA3_PARTS = ['epa', 'dha'] as const;

/** Added sugar has no USDA nutrient row; it comes from FPED (see fped.ts). */
export const USDA_NUTRIENTS: UsdaNutrient[] = [
  { key: 'energy', fdcId: '1008', nutrientNbr: '208', usdaUnit: 'KCAL' },
  { key: 'protein', fdcId: '1003', nutrientNbr: '203', usdaUnit: 'G' },
  { key: 'carbs', fdcId: '1005', nutrientNbr: '205', usdaUnit: 'G' },
  { key: 'fat', fdcId: '1004', nutrientNbr: '204', usdaUnit: 'G' },
  { key: 'fiber', fdcId: '1079', nutrientNbr: '291', usdaUnit: 'G' },
  { key: 'sugar', fdcId: '2000', nutrientNbr: '269', usdaUnit: 'G' },
  { key: 'sodium', fdcId: '1093', nutrientNbr: '307', usdaUnit: 'MG' },
  { key: 'saturatedFat', fdcId: '1258', nutrientNbr: '606', usdaUnit: 'G' },
  { key: 'epa', fdcId: '1278', nutrientNbr: '629', usdaUnit: 'G' },
  { key: 'dha', fdcId: '1272', nutrientNbr: '621', usdaUnit: 'G' },
  { key: 'vitaminA', fdcId: '1106', nutrientNbr: '320', usdaUnit: 'UG' },
  { key: 'vitaminC', fdcId: '1162', nutrientNbr: '401', usdaUnit: 'MG' },
  { key: 'vitaminD', fdcId: '1114', nutrientNbr: '328', usdaUnit: 'UG' },
  { key: 'vitaminE', fdcId: '1109', nutrientNbr: '323', usdaUnit: 'MG' },
  { key: 'vitaminK', fdcId: '1185', nutrientNbr: '430', usdaUnit: 'UG' },
  { key: 'thiamin', fdcId: '1165', nutrientNbr: '404', usdaUnit: 'MG' },
  { key: 'riboflavin', fdcId: '1166', nutrientNbr: '405', usdaUnit: 'MG' },
  { key: 'niacin', fdcId: '1167', nutrientNbr: '406', usdaUnit: 'MG' },
  { key: 'vitaminB6', fdcId: '1175', nutrientNbr: '415', usdaUnit: 'MG' },
  { key: 'folate', fdcId: '1190', nutrientNbr: '435', usdaUnit: 'UG' },
  { key: 'vitaminB12', fdcId: '1178', nutrientNbr: '418', usdaUnit: 'UG' },
  { key: 'calcium', fdcId: '1087', nutrientNbr: '301', usdaUnit: 'MG' },
  { key: 'iron', fdcId: '1089', nutrientNbr: '303', usdaUnit: 'MG' },
  { key: 'magnesium', fdcId: '1090', nutrientNbr: '304', usdaUnit: 'MG' },
  { key: 'phosphorus', fdcId: '1091', nutrientNbr: '305', usdaUnit: 'MG' },
  { key: 'potassium', fdcId: '1092', nutrientNbr: '306', usdaUnit: 'MG' },
  { key: 'zinc', fdcId: '1095', nutrientNbr: '309', usdaUnit: 'MG' },
  { key: 'copper', fdcId: '1098', nutrientNbr: '312', usdaUnit: 'MG' },
  { key: 'selenium', fdcId: '1103', nutrientNbr: '317', usdaUnit: 'UG' },
];

/** Expected USDA nutrient names (prefix match, since USDA wording varies slightly by dataset). */
const EXPECTED_NAMES: Record<UsdaNutrient['key'], string> = {
  energy: 'Energy',
  protein: 'Protein',
  carbs: 'Carbohydrate, by difference',
  fat: 'Total lipid (fat)',
  fiber: 'Fiber, total dietary',
  sugar: 'Total Sugars|Sugars, Total',
  sodium: 'Sodium, Na',
  saturatedFat: 'Fatty acids, total saturated',
  epa: 'PUFA 20:5 n-3 (EPA)',
  dha: 'PUFA 22:6 n-3 (DHA)',
  vitaminA: 'Vitamin A, RAE',
  vitaminC: 'Vitamin C, total ascorbic acid',
  vitaminD: 'Vitamin D (D2 + D3)',
  vitaminE: 'Vitamin E (alpha-tocopherol)',
  vitaminK: 'Vitamin K (phylloquinone)',
  thiamin: 'Thiamin',
  riboflavin: 'Riboflavin',
  niacin: 'Niacin',
  vitaminB6: 'Vitamin B-6',
  folate: 'Folate, DFE',
  vitaminB12: 'Vitamin B-12',
  calcium: 'Calcium, Ca',
  iron: 'Iron, Fe',
  magnesium: 'Magnesium, Mg',
  phosphorus: 'Phosphorus, P',
  potassium: 'Potassium, K',
  zinc: 'Zinc, Zn',
  copper: 'Copper, Cu',
  selenium: 'Selenium, Se',
};

const APP_UNITS: Record<UsdaNutrient['usdaUnit'], string> = { KCAL: 'kcal', G: 'g', MG: 'mg', UG: 'µg' };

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
    const appUnit = NUTRIENTS[nutrientIndex(m.key === 'epa' || m.key === 'dha' ? 'omega3' : m.key)].unit;
    if (appUnit !== APP_UNITS[m.usdaUnit]) throw new Error(`${m.key}: app unit ${appUnit} differs from USDA ${m.usdaUnit}`);
  }
}
