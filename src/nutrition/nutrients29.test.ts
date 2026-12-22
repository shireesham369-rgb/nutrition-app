// @vitest-environment node
// V2 milestone 1: every supported nutrient follows the same rules as the V1 ones. Unknown is never zero,
// a known zero is never unknown, and scaling, recipes and day totals work for each nutrient on its own.
import { describe, expect, it } from 'vitest';
import { resolveAmount, withQuantity } from './amount.ts';
import { customFood, databaseFood } from './food.ts';
import { NUTRIENTS, V1_NUTRIENT_COUNT, type NutrientKey } from './foodRecord.ts';
import { calculateRecipe, recipeItem } from './recipe.ts';
import { createSnapshot, entryNutrition } from './snapshot.ts';
import { expectAmount, foodsFile, testFood, values } from './testing/fixtures.ts';
import { dayTotal } from './totals.ts';

const KEYS = NUTRIENTS.map((n) => n.key);
const grams = (quantity: number) => ({ quantity, unit: { kind: 'grams', measured: 'weighed' } }) as const;
const only = (key: NutrientKey, v: number | null) => databaseFood(testFood('fndds:10000001', values({ addedSugar: 0, [key]: v })));

describe('the nutrient list', () => {
  it('keeps the V1 nutrients first and in their V1 order, so stored V1 values keep their meaning', () => {
    expect(V1_NUTRIENT_COUNT).toBe(8);
    expect(KEYS.slice(0, V1_NUTRIENT_COUNT)).toEqual(['energy', 'protein', 'carbs', 'fat', 'fiber', 'sugar', 'addedSugar', 'sodium']);
    expect(new Set(KEYS).size).toBe(29);
    expect(foodsFile.nutrients).toEqual(NUTRIENTS);
  });
});

describe.each(KEYS)('%s', (key) => {
  it('scales a known amount, keeps a genuine zero and leaves an unknown unknown', () => {
    const at = (v: number | null) => {
      const food = only(key, v);
      const amount = resolveAmount(food, grams(100));
      const snapshot = JSON.parse(JSON.stringify(createSnapshot(food, amount))) as ReturnType<typeof createSnapshot>;
      return { one: entryNutrition(snapshot, amount)[key], double: entryNutrition(snapshot, withQuantity(amount, 250))[key] };
    };
    expectAmount(at(40).one, { value: 40, status: 'complete' });
    expectAmount(at(40).double, { value: 100, status: 'complete' });
    expectAmount(at(0).double, { value: 0, status: 'complete', missing: 0 });
    expectAmount(at(null).double, { value: null, status: 'unknown', missing: 1 });
  });

  it('adds up in a recipe: known parts, "at least" with a missing ingredient, unknown when nothing is known', () => {
    const recipe = (...amounts: (number | null)[]) => {
      const input = {
        id: 'recipe:t', name: 'T', servings: 4, servingLabel: '1 bowl', cookedWeightGrams: 500,
        ingredients: amounts.map((v, i) => ({ name: `i${i}`, item: only(key, v), amount: grams(200) })),
      };
      const result = calculateRecipe(input);
      return { result, item: recipeItem(input, result) };
    };
    const full = recipe(40, 10);
    expectAmount(full.result.total[key], { value: 100, status: 'complete', estimated: true });
    expectAmount(full.result.perServing[key], { value: 25, status: 'complete' });
    expectAmount(full.result.per100g![key], { value: 20, status: 'complete' });
    const partial = recipe(40, null);
    expectAmount(partial.result.perServing[key], { value: 20, status: 'partial', missing: 1 });
    expectAmount(recipe(0, 0).result.total[key], { value: 0, status: 'complete' });
    expectAmount(recipe(null, null).result.total[key], { value: null, status: 'unknown', missing: 2 });

    // Logged and added to a day with an unknown food, the partial state and its count carry through storage.
    const amount = resolveAmount(partial.item, { quantity: 2, unit: { kind: 'serving' } });
    const logged = entryNutrition(JSON.parse(JSON.stringify(createSnapshot(partial.item, amount))) as ReturnType<typeof createSnapshot>, amount);
    expectAmount(logged[key], { value: 40, status: 'partial', missing: 1, estimated: true });
    const unknownFood = only(key, null);
    const other = entryNutrition(createSnapshot(unknownFood, resolveAmount(unknownFood, grams(100))), resolveAmount(unknownFood, grams(100)));
    const day = dayTotal([{ date: '2026-12-18', meal: 'lunch', nutrition: logged }, { date: '2026-12-18', meal: 'dinner', nutrition: other }], '2026-12-18');
    expectAmount(day.nutrition![key], { value: 40, status: 'partial', missing: 2, estimated: true });
  });

  it('is kept per serving for a custom food, blank as unknown and 0 as zero', () => {
    const bar = (v: number | null) => {
      const item = customFood({ id: 'menu:b', name: 'Bar', serving: { label: '1 bar', grams: 40 }, nutrients: values({ [key]: v }) });
      return entryNutrition(createSnapshot(item, resolveAmount(item, grams(20))), resolveAmount(item, grams(20)))[key];
    };
    expectAmount(bar(8), { value: 4, status: 'complete' });
    expectAmount(bar(0), { value: 0, status: 'complete' });
    expectAmount(bar(null), { value: null, status: 'unknown' });
  });
});
