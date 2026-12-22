// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { nutrientIndex } from './nutrientMap.ts';
import { applyAliases, applyWithheld, buildFoods, consistencyChecks, validate, type BuildInput, type Row } from './buildFoods.ts';
import { NUTRIENTS, type FoodRecord } from '../../../src/nutrition/foodRecord.ts';

const n = (fdc: string, id: string, amount: string): Row => ({ fdc_id: fdc, nutrient_id: id, amount });
const at = (f: FoodRecord, key: Parameters<typeof nutrientIndex>[0]) => f.nutrients[nutrientIndex(key)];

function input(): BuildInput {
  return {
    sr: {
      category: [
        { id: '1', description: 'Dairy and Egg Products' },
        { id: '3', description: 'Baby Foods' },
        { id: '21', description: 'Fast Foods' },
      ],
      food: [
        { fdc_id: '100', description: 'Milk, whole', food_category_id: '1' },
        { fdc_id: '101', description: 'Babyfood, cereal', food_category_id: '3' },
        { fdc_id: '102', description: 'Fast foods, hamburger', food_category_id: '21' },
      ],
      foodNutrient: [
        n('100', '1008', '61'), n('100', '1003', '3.15'), n('100', '1005', '4.8'), n('100', '1004', '3.25'),
        n('100', '1079', '0'), n('100', '2000', '5.05'), n('100', '1093', '43'),
        n('102', '1008', '250'), n('102', '1003', '12'), n('102', '1093', ''), // empty amount: unknown
        n('102', '1170', '1'), // unmapped nutrient (pantothenic acid): ignored
        n('100', '1278', '0.1'), n('100', '1272', '0.2'), // EPA and DHA: omega-3 is their sum
        n('102', '1278', '0.1'), // EPA alone: omega-3 stays unknown
        n('100', '1178', '0.45'), n('102', '1162', '0'),
      ],
      foodPortion: [
        { fdc_id: '100', seq_num: '2', amount: '1.0', modifier: 'fl oz', portion_description: '', gram_weight: '30.5' },
        { fdc_id: '100', seq_num: '1', amount: '1.0', modifier: 'cup', portion_description: '', gram_weight: '244' },
        { fdc_id: '100', seq_num: '3', amount: '1.0', modifier: 'cup', portion_description: '', gram_weight: '244' },
      ],
    },
    fndds: {
      wweiaCategory: [
        { wweia_food_category: '7302', wweia_food_category_description: 'Tea' },
        { wweia_food_category: '9004', wweia_food_category_description: 'Baby food: cereals' },
      ],
      food: [
        { fdc_id: '200', description: 'Tea, hot, with milk' },
        { fdc_id: '201', description: 'Baby food, cereal' },
        { fdc_id: '202', description: 'Tea, sweetened' },
        { fdc_id: '203', description: 'Tea, no FPED row' },
      ],
      surveyFood: [
        { fdc_id: '200', food_code: '92306800', wweia_category_number: '7302' },
        { fdc_id: '201', food_code: '67100100', wweia_category_number: '9004' },
        { fdc_id: '202', food_code: '92305010', wweia_category_number: '7302' },
        { fdc_id: '203', food_code: '92305020', wweia_category_number: '7302' },
      ],
      foodNutrient: [
        n('200', '208', '28'), n('200', '205', '9'), n('200', '269', '8.7'),
        n('202', '208', '30'), n('202', '205', '8'), n('202', '269', '7'),
      ],
      foodPortion: [
        { fdc_id: '200', seq_num: '1', portion_description: '1 cup', gram_weight: '240' },
        { fdc_id: '200', seq_num: '2', portion_description: 'Quantity not specified', gram_weight: '240' },
      ],
    },
    fped: new Map([['92306800', 1.5], ['92305010', 2], ['67100100', 0]]),
    pairings: [],
    foundation: null,
    aliases: [],
  };
}

describe('buildFoods', () => {
  const result = buildFoods(input());
  const byId = new Map(result.foods.map((f) => [f.id, f]));

  it('adds EPA and DHA into omega-3 only when both are known, and keeps zero and unknown apart', () => {
    const [milk, burger] = [byId.get('sr:100')!, byId.get('sr:102')!];
    expect(milk.nutrients).toHaveLength(NUTRIENTS.length);
    expect(at(milk, 'omega3')).toBe(0.3); // not 0.30000000000000004
    expect(at(burger, 'omega3')).toBeNull();
    expect(at(milk, 'vitaminB12')).toBe(0.45);
    expect(at(milk, 'vitaminC')).toBeNull(); // no row
    expect(at(burger, 'vitaminC')).toBe(0); // measured zero
  });

  it('removes baby foods and keeps fast food', () => {
    expect([...byId.keys()]).toEqual(['fndds:92305010', 'fndds:92305020', 'fndds:92306800', 'sr:100', 'sr:102']);
    expect(result.removed).toEqual({ srBabyFoods: 1, fnddsBabyFoods: 1 });
  });

  it('keeps genuine zeros and stores missing or empty values as null, never zero', () => {
    const milk = byId.get('sr:100')!;
    expect(at(milk, 'fiber')).toBe(0);
    expect(at(milk, 'addedSugar')).toBeNull(); // SR has no added sugar
    const burger = byId.get('sr:102')!;
    expect(at(burger, 'sodium')).toBeNull();
    expect(at(burger, 'carbs')).toBeNull();
    expect(at(burger, 'protein')).toBe(12);
  });

  it('keeps full precision', () => {
    expect(at(byId.get('sr:100')!, 'protein')).toBe(3.15);
  });

  it('orders portions and drops duplicates and meaningless portions', () => {
    expect(byId.get('sr:100')!.portions).toEqual([
      { label: '1 cup', grams: 244 },
      { label: '1 fl oz', grams: 30.5 },
    ]);
    expect(byId.get('fndds:92306800')!.portions).toEqual([{ label: '1 cup', grams: 240 }]);
  });

  it('adds FPED added sugar in grams, tagged as estimated from FPED', () => {
    const tea = byId.get('fndds:92306800')!;
    expect(at(tea, 'addedSugar')).toBe(6.3);
    expect(tea.sources).toEqual({ addedSugar: 'fped' });
    expect(tea.estimated).toEqual(['addedSugar']);
  });

  it('withholds a conflicting FPED value, keeps it for audit and flags it', () => {
    const sweet = byId.get('fndds:92305010')!; // 2 tsp = 8.4 g added, 7 g total sugar
    expect(at(sweet, 'addedSugar')).toBeNull();
    expect(sweet.audit?.addedSugar?.value).toBe(8.4);
    expect(result.flags.find((f) => f.id === sweet.id)?.check).toBe('added-sugar-conflict');
  });

  it('flags an FNDDS food without an FPED row and leaves added sugar unknown', () => {
    expect(at(byId.get('fndds:92305020')!, 'addedSugar')).toBeNull();
    expect(result.flags.find((f) => f.id === 'fndds:92305020')?.check).toBe('fped-missing');
  });

  it('stops on a nutrient listed twice for one food', () => {
    const bad = input();
    bad.sr.foodNutrient.push(n('100', '1008', '62'));
    expect(() => buildFoods(bad)).toThrow(/listed twice/);
  });

  it('applies only reviewed Foundation pairings, never for energy or added sugar', () => {
    const base = input();
    const foundation = { food: [{ fdc_id: '900' }], foodNutrient: [n('900', '1079', '0.5'), n('900', '1008', '70')] };
    const pairing = { srFdcId: '100', foundationFdcId: '900', nutrients: ['fiber' as const], reviewedBy: 'Product owner', note: '' };
    const paired = buildFoods({ ...base, foundation, pairings: [pairing] });
    const milk = paired.foods.find((f) => f.id === 'sr:100')!;
    expect(at(milk, 'fiber')).toBe(0.5);
    expect(at(milk, 'energy')).toBe(61);
    expect(milk.sources).toEqual({ fiber: 'foundation' });
    expect(() => buildFoods({ ...input(), foundation, pairings: [{ ...pairing, reviewedBy: '' }] })).toThrow(/not reviewed/);
    expect(() => buildFoods({ ...input(), foundation, pairings: [{ ...pairing, nutrients: ['energy'] }] })).toThrow(/energy/);
    expect(() => buildFoods({ ...input(), foundation, pairings: [{ ...pairing, nutrients: ['addedSugar'] }] })).toThrow(/added sugar/);
  });

  it('applies reviewed added-sugar decisions to SR foods only, by exact USDA name', () => {
    const none = { foodId: 'sr:100', status: 'none' as const, usdaName: 'Milk, whole', reason: 'Plain milk' };
    const built = buildFoods({ ...input(), addedSugarReviews: [none] });
    const milk = built.foods.find((f) => f.id === 'sr:100')!;
    expect(at(milk, 'addedSugar')).toBe(0); // a genuine, reviewed zero
    expect(milk.sources).toEqual({ addedSugar: 'review' });
    expect(milk.reviews).toEqual({ addedSugar: { status: 'none', reason: 'Plain milk' } });
    expect(milk.estimated).toBeUndefined();
    expect(at(built.foods.find((f) => f.id === 'sr:102')!, 'addedSugar')).toBeNull(); // not reviewed: unknown
    expect(built.flags.find((f) => f.id === 'sr:100')?.check).toBe('reviewed-added-sugar');
    // A sweetener's added sugar equals its total sugar, never invented.
    const sweet = buildFoods({ ...input(), addedSugarReviews: [{ ...none, status: 'sweetener' }] });
    expect(at(sweet.foods.find((f) => f.id === 'sr:100')!, 'addedSugar')).toBe(5.05);
    const fails = (r: object) => expect(() => buildFoods({ ...input(), addedSugarReviews: [{ ...none, ...r }] })).toThrow();
    fails({ usdaName: 'Milk, skim' }); // name drift
    fails({ foodId: 'fndds:92306800', usdaName: 'Tea, hot, with milk' }); // FNDDS already has FPED
    fails({ foodId: 'fndds:92305010', usdaName: 'Tea, sweetened' }); // withheld FPED stays unknown
    fails({ foodId: 'sr:102', usdaName: 'Fast foods, hamburger', status: 'sweetener' }); // no total sugar
    fails({ reason: ' ' });
    // A food whose name suggests sweetening, flavoring or mixing is never given a reviewed zero.
    const sweetened = input();
    sweetened.sr.food.push({ fdc_id: '103', description: 'Yogurt, fruit, low fat, sweetened', food_category_id: '1' });
    expect(() => buildFoods({ ...sweetened, addedSugarReviews: [{ ...none, foodId: 'sr:103', usdaName: 'Yogurt, fruit, low fat, sweetened' }] })).toThrow(/no zero is inferred/);
    fails({ status: 'maybe' });
    expect(() => buildFoods({ ...input(), addedSugarReviews: [none, none] })).toThrow(/twice/);
  });
});

describe('applyAliases', () => {
  const foods = (): FoodRecord[] => buildFoods(input()).foods;

  it('attaches display names and keeps exact and closest names apart', () => {
    const list = foods();
    applyAliases(list, [
      { foodId: 'fndds:92306800', alias: { displayName: 'Tea with milk', terms: ['milk tea'], closest: { terms: ['chai'], note: 'Plain tea with milk; masala chai has spices.' } } },
    ]);
    const tea = list.find((f) => f.id === 'fndds:92306800')!;
    expect(tea.alias?.terms).toEqual(['milk tea']);
    expect(tea.alias?.closest?.terms).toEqual(['chai']);
  });

  it('rejects unknown foods, repeated display names and names that clash with another USDA name', () => {
    expect(() => applyAliases(foods(), [{ foodId: 'sr:999', alias: { displayName: 'X', terms: [] } }])).toThrow(/unknown food/);
    expect(() =>
      applyAliases(foods(), [
        { foodId: 'sr:100', alias: { displayName: 'Milk', terms: [] } },
        { foodId: 'sr:102', alias: { displayName: 'milk', terms: [] } },
      ]),
    ).toThrow(/used by both/);
    expect(() => applyAliases(foods(), [{ foodId: 'sr:100', alias: { displayName: 'Tea, hot, with milk', terms: [] } }])).toThrow(/collides/);
  });
});

describe('consistency checks and validation', () => {
  /** The eight V1 values, then any V2 ones by key; the rest are unknown. */
  const food = (v1: (number | null)[], v2: Partial<Record<Parameters<typeof nutrientIndex>[0], number>> = {}): FoodRecord => ({
    id: 'sr:1', name: 'Test', category: 0, dataset: 'sr', nutrients: NUTRIENTS.map((x, i) => v2[x.key] ?? v1[i] ?? null), portions: [],
  });

  it('withholds a part of fat materially above total fat and keeps it for audit', () => {
    const f = food([100, 1, 1, 5, 0, 0, null, 0], { saturatedFat: 5.6, omega3: 5.5 });
    expect(consistencyChecks([f]).map((x) => x.check)).toEqual(['saturated-fat-above-fat']);
    expect(at(f, 'saturatedFat')).toBeNull();
    expect(f.audit?.saturatedFat?.value).toBe(5.6);
    expect(at(f, 'omega3')).toBe(5.5); // within the 0.5 g tolerance
  });

  it('withholds total sugar materially above carbohydrate and keeps it for audit', () => {
    const f = food([400, 20, 1, 30, 0, 3, null, 100]);
    const flags = consistencyChecks([f]);
    expect(at(f, 'sugar')).toBeNull();
    expect(f.audit?.sugar?.value).toBe(3);
    expect(flags.map((x) => x.check)).toEqual(['sugar-above-carbs']);
  });

  it('reports fiber above carbohydrate and macros above 100 g without changing values', () => {
    const f = food([800, 50, 30, 30, 31, 0, null, 0]);
    expect(consistencyChecks([f]).map((x) => x.check)).toEqual(['fiber-above-carbs', 'macros-above-100g']);
    expect(at(f, 'fiber')).toBe(31);
  });

  it('blocks impossible values', () => {
    expect(() => validate([food([100, -1, 0, 0, 0, 0, null, 0])])).toThrow(/protein/);
    expect(() => validate([food([903, 0, 0, 100, 0, 0, null, 0])])).toThrow(/impossible/);
    expect(() => validate([{ ...food([1, 0, 0, 0, 0, 0, null, 0]), id: 'x:1' }])).toThrow(/Bad food id/);
    expect(() => validate([{ ...food([]), nutrients: [1, 0, 0, 0, 0, 0, null, 0] }])).toThrow(/number of nutrients/);
    expect(() => validate([food([1, 0, 0, 0, 0, 0, null, 0], { iron: -1 })])).toThrow(/iron/);
  });
});

describe('applyWithheld', () => {
  it('moves reviewed values to audit, stores them as unknown, and never replaces them', () => {
    const foods = buildFoods(input()).foods;
    const flags = applyWithheld(foods, [{ foodId: 'sr:100', nutrients: ['carbs', 'energy'], reason: 'Model error' }]);
    const milk = foods.find((f) => f.id === 'sr:100')!;
    expect(at(milk, 'carbs')).toBeNull();
    expect(at(milk, 'energy')).toBeNull();
    expect(milk.audit?.carbs).toEqual({ value: 4.8, reason: 'Model error' });
    expect(at(milk, 'protein')).toBe(3.15);
    expect(flags[0].check).toBe('reviewed-withheld');
  });

  it('rejects unknown foods, missing reasons and values that are already unknown', () => {
    expect(() => applyWithheld(buildFoods(input()).foods, [{ foodId: 'sr:9', nutrients: ['fat'], reason: 'x' }])).toThrow(/unknown food/);
    expect(() => applyWithheld(buildFoods(input()).foods, [{ foodId: 'sr:100', nutrients: ['fat'], reason: ' ' }])).toThrow(/reason/);
    expect(() => applyWithheld(buildFoods(input()).foods, [{ foodId: 'sr:102', nutrients: ['sodium'], reason: 'x' }])).toThrow(/already unknown/);
  });
});
