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
];

describe('USDA nutrient mapping', () => {
  it('maps the seven USDA nutrients by FDC id and legacy number, with matching units', () => {
    expect(USDA_NUTRIENTS.map((m) => [m.key, m.fdcId, m.nutrientNbr, m.usdaUnit])).toEqual([
      ['energy', '1008', '208', 'KCAL'],
      ['protein', '1003', '203', 'G'],
      ['carbs', '1005', '205', 'G'],
      ['fat', '1004', '204', 'G'],
      ['fiber', '1079', '291', 'G'],
      ['sugar', '2000', '269', 'G'],
      ['sodium', '1093', '307', 'MG'],
    ]);
    expect(NUTRIENTS.find((n) => n.key === 'sodium')?.unit).toBe('mg');
    expect(() => verifyNutrientTable(table(), 'test')).not.toThrow();
  });

  it('stops the build if a source changes a nutrient number, unit or meaning', () => {
    const wrongUnit = table().map((r) => (r.id === '1093' ? { ...r, unit_name: 'G' } : r));
    expect(() => verifyNutrientTable(wrongUnit, 'test')).toThrow(/unit/);
    const wrongNbr = table().map((r) => (r.id === '1003' ? { ...r, nutrient_nbr: '999' } : r));
    expect(() => verifyNutrientTable(wrongNbr, 'test')).toThrow(/number/);
    const wrongName = table().map((r) => (r.id === '1005' ? { ...r, name: 'Carbohydrate, by summation' } : r));
    expect(() => verifyNutrientTable(wrongName, 'test')).toThrow(/expected/);
    expect(() => verifyNutrientTable(table().slice(1), 'test')).toThrow(/missing/);
  });
});
