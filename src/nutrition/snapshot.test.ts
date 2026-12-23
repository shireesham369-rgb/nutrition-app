// @vitest-environment node
// Spec rule 5: snapshots are stored per gram or per serving, rescale with the amount, and never change
// when the source is edited, archived or deleted.
import { describe, expect, it } from 'vitest';
import { resolveAmount, withQuantity } from './amount.ts';
import { customFood, databaseFood } from './food.ts';
import { calculateRecipe, recipeItem, referenceRecipeInput } from './recipe.ts';
import { createSnapshot, entryNutrition, snapshotNutrition } from './snapshot.ts';
import { expectAmount, expectClose, food, foods, recipe, values } from './testing/fixtures.ts';

describe('snapshots', () => {
  const roti = databaseFood(food('fndds:51300175'));
  const medium = { kind: 'measure', label: '1 medium chappatti or roti (7")', grams: 40 } as const;

  it('stores a database food per gram, with its source', () => {
    const amount = resolveAmount(roti, { quantity: 2, unit: medium });
    const s = createSnapshot(roti, amount, { datasetRelease: '2021-2023' });
    expect(s.per).toBe('gram');
    expectClose(snapshotNutrition(s).energy.value, 2.99);
    expect(s.source).toEqual({ kind: 'database-food', id: 'fndds:51300175', name: roti.name, datasetRelease: '2021-2023' });
    expectAmount(entryNutrition(s, amount).energy, { value: 239.2, status: 'complete' });
  });

  it('rescales when the amount changes, and changing it back returns the same result', () => {
    const a = resolveAmount(roti, { quantity: 2, unit: medium });
    const s = createSnapshot(roti, a);
    const three = entryNutrition(s, withQuantity(a, 3));
    expectAmount(three.energy, { value: 358.8, status: 'complete' });
    const back = entryNutrition(s, withQuantity(withQuantity(a, 3), 2));
    expect(back).toEqual(entryNutrition(s, a));
  });

  it('stores a recipe per serving, with its disclosures', () => {
    const input = referenceRecipeInput(recipe('recipe:gongura-pachadi'), foods);
    const result = calculateRecipe(input);
    const item = recipeItem(input, result);
    const a = resolveAmount(item, { quantity: 1, unit: { kind: 'serving' } });
    const s = createSnapshot(item, a, {}, { missingIngredients: result.missingData.filter((m) => m.reason).map((m) => m.name), substitutions: result.substitutions });
    expect(s.per).toBe('serving');
    expectAmount(entryNutrition(s, a).energy, { value: 41.32625, status: 'partial', missing: 2, estimated: true });
    expectAmount(entryNutrition(s, withQuantity(a, 0.5)).energy, { value: 20.663125, status: 'partial', missing: 2 });
    expect(s.missingIngredients).toHaveLength(2);
  });

  it('never changes when the source is edited later', () => {
    const nutrients = values({ energy: 200, protein: 10 });
    const def = { id: 'c', name: 'Bar', serving: { label: '1 bar', grams: 50 }, nutrients };
    const v1 = customFood(def);
    const a = resolveAmount(v1, { quantity: 1, unit: { kind: 'serving' } });
    const s = createSnapshot(v1, a, { version: 1 });
    nutrients[0] = 999; // the person edits the saved item; the definition object is changed in place
    const v2 = customFood({ ...def, nutrients });
    expectAmount(entryNutrition(s, a).energy, { value: 200, status: 'complete' });
    expectAmount(entryNutrition(createSnapshot(v2, a, { version: 2 }), a).energy, { value: 999, status: 'complete' });
    expect(Object.isFrozen(s) && Object.isFrozen(s.nutrients)).toBe(true);
    const estimated = createSnapshot(customFood({ ...def, estimated: ['energy'] }), a);
    expect(Object.isFrozen(estimated.nutrients.energy)).toBe(true);
  });

  it('rescales a per-serving snapshot by grams only when the serving weight is known', () => {
    const bar = customFood({ id: 'c', name: 'Bar', serving: { label: '1 bar', grams: 50 }, nutrients: values({ energy: 200 }) });
    const s = createSnapshot(bar, resolveAmount(bar, { quantity: 1, unit: { kind: 'serving' } }));
    expectAmount(entryNutrition(s, resolveAmount(bar, { quantity: 75, unit: { kind: 'grams', measured: 'weighed' } })).energy, { value: 300, status: 'complete' });
    const laddu = customFood({ id: 'l', name: 'Laddu', serving: { label: '1', grams: null }, nutrients: values({ energy: 180 }) });
    const ls = createSnapshot(laddu, resolveAmount(laddu, { quantity: 1, unit: { kind: 'serving' } }));
    expect(() => entryNutrition(ls, resolveAmount(bar, { quantity: 75, unit: { kind: 'grams' } }))).toThrow(/serving weight/);
  });

  it('keeps the Estimated marker of an estimated amount, separate from missing data', () => {
    const paneer = databaseFood(food('fndds:14110050'));
    const a = resolveAmount(paneer, { quantity: 100, unit: { kind: 'grams' } }); // estimated by default
    const n = entryNutrition(createSnapshot(paneer, a), a);
    expectAmount(n.fiber, { value: 0, status: 'complete', estimated: true });
    expect(n.energy.status).toBe('unknown'); // withheld
    expect(n.energy.estimated).toBe(false);
  });
});
