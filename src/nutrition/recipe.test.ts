// @vitest-environment node
// Spec rule 3 (recipes) and approved decision 2 (added sugar), with real reference recipes.
import { describe, expect, it } from 'vitest';
import { itemNutrition, resolveAmount } from './amount.ts';
import { customFood, databaseFood } from './food.ts';
import { V1_NUTRIENT_COUNT } from './foodRecord.ts';
import { NUTRIENT_KEYS } from './nutrientValue.ts';
import { calculateRecipe, recipeItem, referenceRecipeInput, type RecipeInput } from './recipe.ts';
import { expectAmount, expectClose, foods, recipe, testFood, values } from './testing/fixtures.ts';

const ref = (id: string) => calculateRecipe(referenceRecipeInput(recipe(id), foods));

describe('reference recipes, real data (hand-worked in README.md)', () => {
  it('masala chai: 1 serving = 64.993 kcal, Estimated, shown as 65', () => {
    // tea 100 g × 1 + milk 50 g × 61 + sugar 8 g × 387 + ginger 2 g × 80 + cardamom 0.3 g × 311, per 100 g
    // = 1 + 30.5 + 30.96 + 1.6 + 0.933 = 64.993 kcal, and the recipe makes 1 serving.
    const r = ref('recipe:masala-chai');
    expectAmount(r.perServing.energy, { value: 64.993, status: 'complete', missing: 0, estimated: true });
    expectAmount(r.perServing.sodium, { value: 24.894, status: 'complete' });
  });

  it('masala chai: added sugar comes only from the flagged table sugar, counted once (7.984 g)', () => {
    const r = ref('recipe:masala-chai');
    // Table sugar 8 g × 99.8 g per 100 g. Its reviewed added-sugar value (also 99.8) is replaced by the
    // flag, not added to it, so the result is not 15.968 g. Milk lactose and ginger sugar are never added sugar.
    expectAmount(r.perServing.addedSugar, { value: 7.984, status: 'complete', missing: 0, estimated: true });
    expect(r.ingredients.find((i) => i.name === 'Sugar')!.addedSugarRule).toBe('counts-as-added-sugar');
    // Total sugar is partial: cardamom has no sugar value. 2.525 + 7.984 + 0.034 = 10.543, at least.
    expectAmount(r.perServing.sugar, { value: 10.543, status: 'partial', missing: 1 });
    expect(r.missingData.map((m) => ({ ...m, nutrients: m.nutrients.filter((k) => NUTRIENT_KEYS.indexOf(k) < V1_NUTRIENT_COUNT) })).filter((m) => m.nutrients.length)).toEqual([{ name: 'Cardamom', nutrients: ['sugar'] }]);
  });

  it('pesarattu: every ingredient has data, so energy is complete (252.9875 kcal per serving)', () => {
    // (694 + 91.25 + 8 + 2.4 + 7.5 + 32 + 0 + 176.8) ÷ 4 servings
    const r = ref('recipe:pesarattu');
    expectAmount(r.total.energy, { value: 1011.95, status: 'complete' });
    expectAmount(r.perServing.energy, { value: 252.9875, status: 'complete', missing: 0 });
    expectAmount(r.perServing.addedSugar, { value: 0, status: 'complete' }); // every ingredient reviewed: none
  });

  it('gongura pachadi: two ingredients without data make energy "at least" 41.326 kcal, 2 missing', () => {
    // (265.2 + 25.92 + 22.35 + 10.16 + 3.23 + 3.75 + 0) ÷ 8 servings = 41.32625
    const r = ref('recipe:gongura-pachadi');
    expectAmount(r.perServing.energy, { value: 41.32625, status: 'partial', missing: 2, estimated: true });
    expectAmount(r.perServing.addedSugar, { value: 0, status: 'partial', missing: 2 });
    expect(r.missingData.filter((m) => m.reason).map((m) => m.name)).toEqual([
      'Gongura (roselle) leaves, fresh',
      'Asafoetida (hing), ground',
    ]);
    expect(r.substitutions.map((s) => s.name)).toEqual(['Mustard seeds']);
  });

  it('reference recipes have no cooked weight, so no per 100 g and no grams', () => {
    const r = ref('recipe:pesarattu');
    expect(r.per100g).toBeNull();
    expect(r.servingGrams).toBeNull();
    const item = recipeItem(referenceRecipeInput(recipe('recipe:pesarattu'), foods), r);
    expect(item.perGram).toBeNull();
    expect(() => resolveAmount(item, { quantity: 100, unit: { kind: 'grams' } })).toThrow(/no gram basis/);
    const two = resolveAmount(item, { quantity: 2, unit: { kind: 'serving' } });
    expectAmount(itemNutrition(item, two).energy, { value: 505.975, status: 'complete' });
  });
});

describe('recipe arithmetic (spec rule 3)', () => {
  const rice = databaseFood(testFood('sr:rice', values({ energy: 360, protein: 7, sugar: 0, addedSugar: 0 })));
  const dal = databaseFood(testFood('sr:dal', values({ energy: 340, protein: 22, sugar: 3, addedSugar: null })));
  const base: RecipeInput = {
    id: 'r1', name: 'Khichdi', servings: 4, servingLabel: '1 bowl (the recipe makes 4)', cookedWeightGrams: 1200,
    ingredients: [
      { name: 'Rice', item: rice, amount: { quantity: 200, unit: { kind: 'grams', measured: 'weighed' } } },
      { name: 'Dal', item: dal, amount: { quantity: 100, unit: { kind: 'grams', measured: 'weighed' } } },
    ],
  };

  it('total = sum of ingredients; per serving = total ÷ servings; per 100 g = total ÷ cooked weight × 100', () => {
    const r = calculateRecipe(base);
    expectAmount(r.total.energy, { value: 1060, status: 'complete' }); // 720 + 340
    expectAmount(r.perServing.energy, { value: 265, status: 'complete' });
    expectAmount(r.per100g!.energy, { value: 1060 / 12, status: 'complete' });
    expect(r.servingGrams).toBe(300);
  });

  it('a recipe with a cooked weight logs by grams and personal units too', () => {
    const r = calculateRecipe(base);
    const item = recipeItem(base, r, [{ label: 'my ladle', grams: 150 }]);
    expectAmount(itemNutrition(item, resolveAmount(item, { quantity: 300, unit: { kind: 'grams', measured: 'weighed' } })).energy, { value: 265, status: 'complete' });
    expectAmount(itemNutrition(item, resolveAmount(item, { quantity: 1, unit: { kind: 'personal', label: 'my ladle' } })).energy, { value: 132.5, status: 'complete' });
  });

  it('allows personal units on a recipe only with a cooked weight', () => {
    const noWeight = { ...base, cookedWeightGrams: null };
    expect(() => recipeItem(noWeight, calculateRecipe(noWeight), [{ label: 'ladle', grams: 150 }])).toThrow(/cooked weight/);
  });

  it('supports fractional servings: a recipe that makes 2.5 servings', () => {
    const r = calculateRecipe({ ...base, servings: 2.5 });
    expectAmount(r.perServing.energy, { value: 424, status: 'complete' });
  });

  it('uses a custom-food ingredient without a gram weight through its serving amount', () => {
    const ghee = customFood({ id: 'c:ghee', name: 'Ghee (brand)', serving: { label: '1 tbsp', grams: null }, nutrients: values({ energy: 120, addedSugar: 0 }) });
    const r = calculateRecipe({ ...base, ingredients: [...base.ingredients, { name: 'Ghee', item: ghee, amount: { quantity: 1.5, unit: { kind: 'serving' } } }] });
    expectAmount(r.total.energy, { value: 1240, status: 'complete' }); // 1060 + 180
  });

  it('rejects nested recipes, missing amounts and invalid yields', () => {
    const item = recipeItem(base, calculateRecipe(base));
    expect(() => calculateRecipe({ ...base, ingredients: [{ name: 'Sub-recipe', item, amount: { quantity: 1, unit: { kind: 'serving' } } }] })).toThrow(/out of V1/);
    expect(() => calculateRecipe({ ...base, ingredients: [{ name: 'Rice', item: rice, amount: null }] })).toThrow(/amount/);
    expect(() => calculateRecipe({ ...base, ingredients: [] })).toThrow(/at least one ingredient/);
    for (const servings of [0, -2, Number.NaN, Number.POSITIVE_INFINITY, 5000]) expect(() => calculateRecipe({ ...base, servings })).toThrow(/servings/);
    for (const w of [0, -1, Number.NaN, 1e9]) expect(() => calculateRecipe({ ...base, cookedWeightGrams: w })).toThrow(/cookedWeightGrams/);
  });

  it('a recipe whose ingredients all lack data has unknown totals, never 0', () => {
    const r = calculateRecipe({ ...base, ingredients: [{ name: 'Curry leaves', item: null, amount: null, missingData: 'No USDA data' }] });
    for (const k of ['energy', 'protein', 'sodium'] as const) {
      expect(r.perServing[k].value).toBeNull();
      expect(r.perServing[k].status).toBe('unknown');
    }
  });

  it('marks recipes Estimated by default, and substituted ingredients Estimated', () => {
    expect(calculateRecipe(base).total.energy.estimated).toBe(true);
    const exact = calculateRecipe({ ...base, estimated: false });
    expect(exact.total.energy.estimated).toBe(false);
    const estGrams = calculateRecipe({ ...base, estimated: false, ingredients: [{ ...base.ingredients[0], amount: { quantity: 200, unit: { kind: 'grams' } } }] });
    expect(estGrams.total.energy.estimated).toBe(true); // estimated grams carry the marker
    const sub = calculateRecipe({ ...base, estimated: false, ingredients: [{ ...base.ingredients[0], substitution: 'Brown rice stands in' }] });
    expect(sub.total.energy.estimated).toBe(true);
    expect(sub.substitutions).toEqual([{ name: 'Rice', note: 'Brown rice stands in' }]);
  });
});

describe('added sugar in recipes (decision 2)', () => {
  const plain = databaseFood(testFood('sr:plain', values({ energy: 40, sugar: 4, addedSugar: 0 }))); // reviewed: no added sugar
  const fped = databaseFood(testFood('fndds:ketchup', values({ energy: 100, sugar: 22, addedSugar: 18.9 }), [], ['addedSugar'])); // FPED value
  const unreviewed = databaseFood(testFood('sr:unreviewed', values({ energy: 50, sugar: 5, addedSugar: null }))); // unknown
  const sugar = databaseFood(testFood('sr:sugar', values({ energy: 387, sugar: 99.8, addedSugar: 99.8 }))); // reviewed sweetener
  const honey = databaseFood(testFood('sr:honey', values({ energy: 304, sugar: 82.12, addedSugar: null }))); // not reviewed
  const g = (quantity: number) => ({ quantity, unit: { kind: 'grams' as const, measured: 'weighed' as const } });
  const calc = (ingredients: RecipeInput['ingredients']) =>
    calculateRecipe({ id: 'r', name: 'R', servings: 1, servingLabel: '1', cookedWeightGrams: null, estimated: false, ingredients }).total.addedSugar;

  it('uses reliable existing values (FPED) and reviewed zeros', () => {
    expectAmount(calc([{ name: 'Tomato', item: plain, amount: g(100) }, { name: 'Ketchup', item: fped, amount: g(20) }]), { value: 3.78, status: 'complete', estimated: true });
  });

  it('never treats naturally occurring sugar as added sugar', () => {
    expectAmount(calc([{ name: 'Tomato', item: plain, amount: g(500) }]), { value: 0, status: 'complete' });
  });

  it('keeps an unreviewed ingredient unknown, so the total is "at least", not a silent 0', () => {
    expectAmount(calc([{ name: 'Tomato', item: plain, amount: g(100) }, { name: 'Other', item: unreviewed, amount: g(100) }]), { value: 0, status: 'partial', missing: 1 });
  });

  it('counts an ingredient used as an added sugar by its total sugar, once', () => {
    expectAmount(calc([{ name: 'Sugar', item: sugar, amount: g(10), countsAsAddedSugar: true }]), { value: 9.98, status: 'complete' });
    expectAmount(calc([{ name: 'Sugar', item: sugar, amount: g(10) }]), { value: 9.98, status: 'complete' }); // reviewed value, same result
    expectAmount(calc([{ name: 'Honey', item: honey, amount: g(21), countsAsAddedSugar: true }]), { value: 17.2452, status: 'complete' });
    expectAmount(calc([{ name: 'Honey', item: honey, amount: g(21) }]), { value: null, status: 'unknown' }); // unflagged, unreviewed
  });

  it('keeps added sugar unknown when a flagged ingredient’s total sugar is unknown, and never flags a missing ingredient', () => {
    const noSugar = databaseFood(testFood('sr:x', values({ energy: 300 })));
    expectAmount(calc([{ name: 'Jaggery', item: noSugar, amount: g(10), countsAsAddedSugar: true }]), { value: null, status: 'unknown' });
    expect(() => calc([{ name: 'Jaggery', item: null, amount: null, countsAsAddedSugar: true }])).toThrow(/cannot be flagged/);
  });

  it('keeps withheld values unknown (paneer energy is withheld in the data)', () => {
    const paneer = databaseFood(foods.get('fndds:14110050')!);
    const r = calculateRecipe({ id: 'r', name: 'Palak paneer', servings: 2, servingLabel: '1', cookedWeightGrams: null, ingredients: [
      { name: 'Paneer', item: paneer, amount: g(200) },
      { name: 'Tomato', item: plain, amount: g(100) },
    ] });
    expectAmount(r.total.energy, { value: 40, status: 'partial', missing: 1 });
    expectAmount(r.total.addedSugar, { value: 0, status: 'complete' }); // paneer’s FPED added sugar (0) is not withheld
    expectClose(r.total.fiber.value, 0);
  });
});
