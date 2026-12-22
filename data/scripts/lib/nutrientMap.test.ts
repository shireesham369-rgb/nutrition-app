// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { NUTRIENTS } from '../../../src/nutrition/foodRecord.ts';
import { USDA_NUTRIENTS, verifyNutrientTable } from './nutrientMap.ts';

const table = () => [
  { id: '1008', nutrient_nbr: '208', name: 'Energy', unit_name: 'KCAL' },
  { id: '1003', nutrient_nbr: '203', name: 'Protein', unit_name: 'G' },
  { id: '1005', nutrient_nbr: '205', name: 'Carbohydrate, by difference', unit_name: 'G' },
  { id: '1004', nutrient_nbr: '204', name: 'Total lipid (fat)', unit_name: 'G' },
  { id: '1079', nutrient_nbr: '291', name: 'Fiber, total dietary', unit_name: 'G' },
  { id: '2000', nutrient_nbr: '269', name: 'Total Sugars', unit_name: 'G' },
  { id: '1093', nutrient_nbr: '307', name: 'Sodium, Na', unit_name: 'MG' },
  { id: '1258', nutrient_nbr: '606', name: 'Fatty acids, total saturated', unit_name: 'G' },
  { id: '1278', nutrient_nbr: '629', name: 'PUFA 20:5 n-3 (EPA)', unit_name: 'G' },
  { id: '1272', nutrient_nbr: '621', name: 'PUFA 22:6 n-3 (DHA)', unit_name: 'G' },
  { id: '1106', nutrient_nbr: '320', name: 'Vitamin A, RAE', unit_name: 'UG' },
  { id: '1162', nutrient_nbr: '401', name: 'Vitamin C, total ascorbic acid', unit_name: 'MG' },
  { id: '1114', nutrient_nbr: '328', name: 'Vitamin D (D2 + D3)', unit_name: 'UG' },
  { id: '1109', nutrient_nbr: '323', name: 'Vitamin E (alpha-tocopherol)', unit_name: 'MG' },
  { id: '1185', nutrient_nbr: '430', name: 'Vitamin K (phylloquinone)', unit_name: 'UG' },
  { id: '1165', nutrient_nbr: '404', name: 'Thiamin', unit_name: 'MG' },
  { id: '1166', nutrient_nbr: '405', name: 'Riboflavin', unit_name: 'MG' },
  { id: '1167', nutrient_nbr: '406', name: 'Niacin', unit_name: 'MG' },
  { id: '1175', nutrient_nbr: '415', name: 'Vitamin B-6', unit_name: 'MG' },
  { id: '1190', nutrient_nbr: '435', name: 'Folate, DFE', unit_name: 'UG' },
  { id: '1178', nutrient_nbr: '418', name: 'Vitamin B-12', unit_name: 'UG' },
  { id: '1087', nutrient_nbr: '301', name: 'Calcium, Ca', unit_name: 'MG' },
  { id: '1089', nutrient_nbr: '303', name: 'Iron, Fe', unit_name: 'MG' },
  { id: '1090', nutrient_nbr: '304', name: 'Magnesium, Mg', unit_name: 'MG' },
  { id: '1091', nutrient_nbr: '305', name: 'Phosphorus, P', unit_name: 'MG' },
  { id: '1092', nutrient_nbr: '306', name: 'Potassium, K', unit_name: 'MG' },
  { id: '1095', nutrient_nbr: '309', name: 'Zinc, Zn', unit_name: 'MG' },
  { id: '1098', nutrient_nbr: '312', name: 'Copper, Cu', unit_name: 'MG' },
  { id: '1103', nutrient_nbr: '317', name: 'Selenium, Se', unit_name: 'UG' },
];

describe('USDA nutrient mapping', () => {
  it('maps every USDA nutrient by FDC id and legacy number, with matching units', () => {
    expect(USDA_NUTRIENTS.map((m) => [m.key, m.fdcId, m.nutrientNbr, m.usdaUnit])).toEqual([
      ['energy', '1008', '208', 'KCAL'],
      ['protein', '1003', '203', 'G'],
      ['carbs', '1005', '205', 'G'],
      ['fat', '1004', '204', 'G'],
      ['fiber', '1079', '291', 'G'],
      ['sugar', '2000', '269', 'G'],
      ['sodium', '1093', '307', 'MG'],
      ['saturatedFat', '1258', '606', 'G'],
      ['epa', '1278', '629', 'G'],
      ['dha', '1272', '621', 'G'],
      ['vitaminA', '1106', '320', 'UG'],
      ['vitaminC', '1162', '401', 'MG'],
      ['vitaminD', '1114', '328', 'UG'],
      ['vitaminE', '1109', '323', 'MG'],
      ['vitaminK', '1185', '430', 'UG'],
      ['thiamin', '1165', '404', 'MG'],
      ['riboflavin', '1166', '405', 'MG'],
      ['niacin', '1167', '406', 'MG'],
      ['vitaminB6', '1175', '415', 'MG'],
      ['folate', '1190', '435', 'UG'],
      ['vitaminB12', '1178', '418', 'UG'],
      ['calcium', '1087', '301', 'MG'],
      ['iron', '1089', '303', 'MG'],
      ['magnesium', '1090', '304', 'MG'],
      ['phosphorus', '1091', '305', 'MG'],
      ['potassium', '1092', '306', 'MG'],
      ['zinc', '1095', '309', 'MG'],
      ['copper', '1098', '312', 'MG'],
      ['selenium', '1103', '317', 'UG'],
    ]);
    expect(NUTRIENTS.find((n) => n.key === 'sodium')?.unit).toBe('mg');
    // Units are fixed ids, not wording: micrograms stay micrograms (a mg/µg mix-up would be 1,000 times off).
    expect(NUTRIENTS.filter((n) => n.unit === 'µg').map((n) => n.key)).toEqual(['vitaminA', 'vitaminD', 'vitaminK', 'folate', 'vitaminB12', 'selenium']);
    expect(() => verifyNutrientTable(table(), 'test')).not.toThrow();
  });

  it('stops the build if a source changes a nutrient number, unit or meaning', () => {
    const wrongUnit = table().map((r) => (r.id === '1093' ? { ...r, unit_name: 'G' } : r));
    expect(() => verifyNutrientTable(wrongUnit, 'test')).toThrow(/unit/);
    const microAsMilli = table().map((r) => (r.id === '1178' ? { ...r, unit_name: 'MG' } : r));
    expect(() => verifyNutrientTable(microAsMilli, 'test')).toThrow(/unit/);
    const internationalUnits = table().map((r) => (r.id === '1114' ? { ...r, unit_name: 'IU' } : r));
    expect(() => verifyNutrientTable(internationalUnits, 'test')).toThrow(/unit/);
    const wrongNbr = table().map((r) => (r.id === '1003' ? { ...r, nutrient_nbr: '999' } : r));
    expect(() => verifyNutrientTable(wrongNbr, 'test')).toThrow(/number/);
    const wrongName = table().map((r) => (r.id === '1005' ? { ...r, name: 'Carbohydrate, by summation' } : r));
    expect(() => verifyNutrientTable(wrongName, 'test')).toThrow(/expected/);
    expect(() => verifyNutrientTable(table().slice(1), 'test')).toThrow(/missing/);
  });
});
