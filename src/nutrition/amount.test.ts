// @vitest-environment node
// Spec rule 2 and the practical portions table: grams = quantity × grams per unit, nothing invented.
import { describe, expect, it } from 'vitest';
import { availableUnits, isLargeAmount, itemNutrition, resolveAmount, withQuantity } from './amount.ts';
import { customFood, databaseFood } from './food.ts';
import { calculateRecipe, recipeItem, type RecipeInput } from './recipe.ts';
import { expectAmount, expectClose, food, testFood, values } from './testing/fixtures.ts';

const roti = databaseFood(food('fndds:51300175')); // 299 kcal per 100 g; medium roti 40 g
const medium = { kind: 'measure', label: '1 medium chappatti or roti (7")', grams: 40 } as const;

describe('grams = quantity × grams per unit', () => {
  it('converts a database measure: 2 medium rotis = 80 g = 239.2 kcal (Database measure)', () => {
    const a = resolveAmount(roti, { quantity: 2, unit: medium });
    expect(a.grams).toBe(80);
    expect(a.basis).toBe('database-measure');
    expect(a.estimated).toBe(false);
    expectAmount(itemNutrition(roti, a).energy, { value: 239.2, status: 'complete', estimated: false });
  });

  it('carries FPED added sugar as Estimated: 1 cup of tea with milk (240 g) = 15.12 g', () => {
    const tea = databaseFood(food('fndds:92306800'));
    const n = itemNutrition(tea, resolveAmount(tea, { quantity: 1, unit: { kind: 'measure', label: '1 cup', grams: 240 } }));
    expectAmount(n.addedSugar, { value: 15.12, status: 'complete', estimated: true });
    expectAmount(n.energy, { value: 122.4, status: 'complete', estimated: false });
  });

  it('supports fractional quantities: 1.5 medium rotis = 60 g', () => {
    const a = resolveAmount(roti, { quantity: 1.5, unit: medium });
    expect(a.grams).toBe(60);
    expectClose(itemNutrition(roti, a).energy.value, 179.4);
  });

  it('defaults grams to Estimated, and records Weighed when chosen', () => {
    const est = resolveAmount(roti, { quantity: 50, unit: { kind: 'grams' } });
    expect(est.basis).toBe('estimated');
    expect(est.estimated).toBe(true);
    expect(itemNutrition(roti, est).energy.estimated).toBe(true); // Estimated marker carries to the values
    const w = resolveAmount(roti, { quantity: 50, unit: { kind: 'grams', measured: 'weighed' } });
    expect(w.basis).toBe('weighed');
    expect(itemNutrition(roti, w).energy.estimated).toBe(false);
  });

  it('rejects a measure the food does not have, including a known label with a different weight', () => {
    expect(() => resolveAmount(roti, { quantity: 1, unit: { kind: 'measure', label: '1 cup', grams: 240 } })).toThrow(/no measure/);
    expect(() => resolveAmount(roti, { quantity: 1, unit: { ...medium, grams: 41 } })).toThrow(/no measure/);
  });

  it('never invents a conversion: no serving or personal unit unless defined', () => {
    expect(() => resolveAmount(roti, { quantity: 1, unit: { kind: 'serving' } })).toThrow(/no serving/);
    expect(() => resolveAmount(roti, { quantity: 1, unit: { kind: 'personal', label: 'bowl' } })).toThrow(/no unit/);
  });

  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY, 1e9, '2' as unknown as number])('rejects quantity %s', (q) => {
    expect(() => resolveAmount(roti, { quantity: q, unit: { kind: 'grams' } })).toThrow(/quantity/);
  });

  it('lists only the units the item defines', () => {
    const kinds = availableUnits(roti).map((u) => (u.kind === 'measure' ? u.label : u.kind));
    expect(kinds).toEqual(['grams', 'grams', '1 small chappatti or roti (6")', '1 medium chappatti or roti (7")', '1 large chappatti or roti (8")']);
  });

  it('offers a personal unit ("Your measure") with its own gram weight', () => {
    const rice = databaseFood(testFood('sr:1', values({ energy: 130 })), [{ label: 'my steel bowl', grams: 180 }]);
    const a = resolveAmount(rice, { quantity: 1, unit: { kind: 'personal', label: 'my steel bowl' } });
    expect(a.basis).toBe('your-measure');
    expectAmount(itemNutrition(rice, a).energy, { value: 234, status: 'complete' });
  });

  it('rescales with a new quantity in the same unit, without the item', () => {
    const a = resolveAmount(roti, { quantity: 2, unit: medium });
    const b = withQuantity(a, 3);
    expect(b.grams).toBe(120);
    expect(withQuantity(b, 2)).toEqual(a);
    expect(() => withQuantity(a, 0)).toThrow();
  });
});

describe('custom foods (per serving)', () => {
  const bar = customFood({
    id: 'custom:bar',
    name: 'Protein bar',
    serving: { label: '1 bar', grams: 60 },
    nutrients: values({ energy: 210, protein: 20, addedSugar: 3 }),
    labelMeasures: [{ label: '1 piece', grams: 15 }],
  });
  const laddu = customFood({ id: 'custom:laddu', name: 'Laddu', serving: { label: '1 laddu', grams: null }, nutrients: values({ energy: 180 }) });

  it('logs by serving, including fractions', () => {
    const a = resolveAmount(bar, { quantity: 0.5, unit: { kind: 'serving' } });
    expect(a.basis).toBe('serving');
    expect(a.servings).toBe(0.5);
    expect(a.grams).toBe(30);
    expectAmount(itemNutrition(bar, a).energy, { value: 105, status: 'complete' });
  });

  it('converts grams and label measures through the serving weight', () => {
    expectAmount(itemNutrition(bar, resolveAmount(bar, { quantity: 30, unit: { kind: 'grams', measured: 'weighed' } })).protein, { value: 10, status: 'complete' });
    const piece = resolveAmount(bar, { quantity: 2, unit: { kind: 'measure', label: '1 piece', grams: 15 } });
    expect(piece.basis).toBe('label-measure');
    expectAmount(itemNutrition(bar, piece).energy, { value: 105, status: 'complete' });
  });

  it('logs by servings only until a gram weight is added', () => {
    expect(availableUnits(laddu)).toEqual([{ kind: 'serving' }]);
    expect(() => resolveAmount(laddu, { quantity: 40, unit: { kind: 'grams' } })).toThrow(/no gram basis/);
    const a = resolveAmount(laddu, { quantity: 2, unit: { kind: 'serving' } });
    expect(a.grams).toBeNull();
    expectAmount(itemNutrition(laddu, a).energy, { value: 360, status: 'complete' });
  });

  it('keeps nutrients missing from the label unknown, never 0', () => {
    const n = itemNutrition(laddu, resolveAmount(laddu, { quantity: 1, unit: { kind: 'serving' } }));
    expect(n.protein.value).toBeNull();
    expect(n.protein.status).toBe('unknown');
  });

  it('validates every input', () => {
    const base = { id: 'c', name: 'X', serving: { label: '1', grams: 10 }, nutrients: values({}) };
    expect(() => customFood({ ...base, name: ' ' })).toThrow(/name/);
    expect(() => customFood({ ...base, serving: { label: '1', grams: 0 } })).toThrow(/serving.grams/);
    expect(() => customFood({ ...base, nutrients: [1, 2] })).toThrow(/29 values/);
    expect(() => customFood({ ...base, nutrients: values({ energy: -5 }) })).toThrow(/energy/);
    expect(() => customFood({ ...base, nutrients: values({ energy: Number.NaN }) })).toThrow(/energy/);
    expect(() => customFood({ ...base, serving: { label: '1', grams: null }, personalUnits: [{ label: 'cup', grams: 100 }] })).toThrow(/gram weight/);
    expect(() => customFood({ ...base, labelMeasures: [{ label: 'a', grams: 1 }, { label: 'a', grams: 2 }] })).toThrow(/twice/);
  });
});

describe('large-amount warning (decision 3)', () => {
  const bar = customFood({ id: 'c', name: 'Bar', serving: { label: '1 bar', grams: 60 }, nutrients: values({ energy: 200 }) });
  const laddu = customFood({ id: 'l', name: 'Laddu', serving: { label: '1 laddu', grams: null }, nutrients: values({ energy: 180 }) });
  const recipeIn: RecipeInput = {
    id: 'r', name: 'Dal', servings: 4, servingLabel: '1 bowl (the recipe makes 4)', cookedWeightGrams: null,
    ingredients: [{ name: 'Dal', item: roti, amount: { quantity: 100, unit: { kind: 'grams' } } }],
  };
  const dal = recipeItem(recipeIn, calculateRecipe(recipeIn));

  it('warns above 5× a defined serving, not at 5×', () => {
    expect(isLargeAmount(bar, resolveAmount(bar, { quantity: 5, unit: { kind: 'serving' } }), 'consumption')).toBe(false);
    expect(isLargeAmount(bar, resolveAmount(bar, { quantity: 5.5, unit: { kind: 'serving' } }), 'consumption')).toBe(true);
    expect(isLargeAmount(bar, resolveAmount(bar, { quantity: 301, unit: { kind: 'grams' } }), 'consumption')).toBe(true);
    expect(isLargeAmount(dal, resolveAmount(dal, { quantity: 6, unit: { kind: 'serving' } }), 'consumption')).toBe(true);
    expect(isLargeAmount(laddu, resolveAmount(laddu, { quantity: 6, unit: { kind: 'serving' } }), 'consumption')).toBe(true);
  });

  it('never warns for database foods, which have no defined reference serving', () => {
    expect(isLargeAmount(roti, resolveAmount(roti, { quantity: 50, unit: medium }), 'consumption')).toBe(false);
  });

  it('never warns for recipe ingredient quantities', () => {
    expect(isLargeAmount(bar, resolveAmount(bar, { quantity: 50, unit: { kind: 'serving' } }), 'ingredient')).toBe(false);
  });
});
