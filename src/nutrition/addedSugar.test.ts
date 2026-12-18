// @vitest-environment node
// Added sugar across logged foods and recipe ingredients (decision 2 and the 18 Dec review follow-up):
// provenance, table sugar, no double counting, and partial zero lower bounds.
import { describe, expect, it } from 'vitest';
import { itemNutrition, resolveAmount } from './amount.ts';
import { addedSugarProvenance, databaseFood } from './food.ts';
import { NUTRIENTS } from './foodRecord.ts';
import { calculateRecipe, referenceRecipeInput, type RecipeInput } from './recipe.ts';
import { displayValue } from './rounding.ts';
import { createSnapshot, entryNutrition } from './snapshot.ts';
import { expectAmount, food, foods, foodsFile, recipe } from './testing/fixtures.ts';

const ADDED = NUTRIENTS.findIndex((n) => n.key === 'addedSugar');
const grams = (quantity: number) => ({ quantity, unit: { kind: 'grams' as const, measured: 'weighed' as const } });

describe('added-sugar provenance', () => {
  it('tells USDA values, reviewed values and unavailable values apart', () => {
    expect(addedSugarProvenance(food('fndds:92306800'))).toBe('usda-fped'); // tea with milk
    expect(addedSugarProvenance(food('sr:171265'))).toBe('reviewed-no-added-sugar'); // whole milk
    expect(addedSugarProvenance(food('sr:169655'))).toBe('reviewed-sweetener'); // granulated sugar
    expect(addedSugarProvenance(food('sr:170720'))).toBe('unavailable'); // unreviewed SR food: limited-data note
  });

  it('never reports a reviewed value as USDA data, and keeps every unknown or withheld value unavailable', () => {
    for (const f of foodsFile.foods) {
      const p = addedSugarProvenance(f);
      const value = f.nutrients[ADDED];
      if (value === null) expect(p).toBe('unavailable'); // includes the 22 withheld FPED conflicts
      else if (f.sources?.addedSugar === 'review') expect(p).toMatch(/^reviewed-/);
      else expect(p).toBe('usda-fped');
      if (f.audit?.addedSugar) expect(p).toBe('unavailable');
    }
  });

  it('carries provenance into items and snapshots', () => {
    const milk = databaseFood(food('sr:171265'));
    expect(milk.addedSugarProvenance).toBe('reviewed-no-added-sugar');
    const a = resolveAmount(milk, grams(200));
    expect(createSnapshot(milk, a).addedSugarProvenance).toBe('reviewed-no-added-sugar');
    expect(databaseFood(food('sr:170720')).addedSugarProvenance).toBe('unavailable');
  });

  it('records each recipe ingredient’s added-sugar source', () => {
    const r = calculateRecipe(referenceRecipeInput(recipe('recipe:masala-chai'), foods));
    expect(Object.fromEntries(r.ingredients.map((i) => [i.name, i.addedSugarRule]))).toEqual({
      'Black tea, brewed': 'reviewed-no-added-sugar',
      'Whole milk': 'reviewed-no-added-sugar',
      Sugar: 'counts-as-added-sugar',
      'Ginger, fresh': 'reviewed-no-added-sugar',
      Cardamom: 'reviewed-no-added-sugar',
    });
  });
});

describe('table sugar (sr:169655, 99.8 g sugar per 100 g)', () => {
  const sugar = databaseFood(food('sr:169655'));
  const milk = databaseFood(food('sr:171265'));
  const recipeOf = (ingredients: RecipeInput['ingredients']) =>
    calculateRecipe({ id: 'r', name: 'Sweet milk', servings: 1, servingLabel: '1 glass', cookedWeightGrams: null, estimated: false, ingredients }).total.addedSugar;

  it('logged on its own: all of its sugar is added sugar', () => {
    const a = resolveAmount(sugar, grams(8));
    const n = itemNutrition(sugar, a);
    expectAmount(n.addedSugar, { value: 7.984, status: 'complete', estimated: false });
    expectAmount(n.sugar, { value: 7.984, status: 'complete' });
    expectAmount(entryNutrition(createSnapshot(sugar, a), a).addedSugar, { value: 7.984, status: 'complete' });
  });

  it('as a recipe ingredient: counted once, flagged or not', () => {
    const flagged = recipeOf([{ name: 'Milk', item: milk, amount: grams(200) }, { name: 'Sugar', item: sugar, amount: grams(8), countsAsAddedSugar: true }]);
    const unflagged = recipeOf([{ name: 'Milk', item: milk, amount: grams(200) }, { name: 'Sugar', item: sugar, amount: grams(8) }]);
    expectAmount(flagged, { value: 7.984, status: 'complete' });
    expectAmount(unflagged, { value: 7.984, status: 'complete' });
  });

  it('two sugar lines add up, each counted once', () => {
    const both = recipeOf([
      { name: 'Sugar', item: sugar, amount: grams(8), countsAsAddedSugar: true },
      { name: 'Sugar to finish', item: sugar, amount: grams(2) },
    ]);
    expectAmount(both, { value: 9.98, status: 'complete' });
  });

  it('milk’s naturally occurring sugar never becomes added sugar', () => {
    const r = calculateRecipe({ id: 'r', name: 'Milk', servings: 1, servingLabel: '1 glass', cookedWeightGrams: null, ingredients: [{ name: 'Milk', item: milk, amount: grams(250) }] });
    expectAmount(r.total.sugar, { value: 12.625, status: 'complete' });
    expectAmount(r.total.addedSugar, { value: 0, status: 'complete' });
  });
});

describe('partial zero lower bounds', () => {
  it('keeps a lower bound of 0 internally as partial, with its missing count', () => {
    // Gongura pachadi: every ingredient with data has no added sugar, two ingredients have no data.
    const r = calculateRecipe(referenceRecipeInput(recipe('recipe:gongura-pachadi'), foods));
    expectAmount(r.perServing.addedSugar, { value: 0, status: 'partial', missing: 2 });
    // The display layer returns the lower bound and the count; the UI may word a zero lower bound as
    // "Incomplete data" instead of "at least 0 g" (README, clarification 12). No UI is built here.
    expect(displayValue('addedSugar', r.perServing.addedSugar)).toMatchObject({ kind: 'at-least', value: 0, missing: 2 });
  });
});
