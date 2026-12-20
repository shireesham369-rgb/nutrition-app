// @vitest-environment node
// Invariants over every bundled food and reference recipe, and missing-data propagation end to end:
// ingredient → recipe → snapshot → meal → day → average.
import { describe, expect, it } from 'vitest';
import { itemNutrition, resolveAmount } from './amount.ts';
import { databaseFood } from './food.ts';
import { NUTRIENTS, type NutrientKey } from './foodRecord.ts';
import { NUTRIENT_KEYS, type Nutrition } from './nutrientValue.ts';
import { averageLoggedIntake } from './progress.ts';
import { calculateRecipe, recipeItem, referenceRecipeInput } from './recipe.ts';
import { displayValue } from './rounding.ts';
import { createSnapshot, entryNutrition } from './snapshot.ts';
import { evaluateTarget } from './targets.ts';
import { dayTotal, dayTotals, mealTotal } from './totals.ts';
import { expectAmount, expectClose, food, foods, foodsFile, recipesFile } from './testing/fixtures.ts';

function checkNutrition(n: Nutrition) {
  for (const k of NUTRIENT_KEYS) {
    const a = n[k];
    if (a.value === null) {
      expect(a.status).toBe('unknown');
      expect(displayValue(k, a).value).toBeNull(); // unknown never displays as a number
    } else {
      expect(Number.isFinite(a.value) && a.value >= 0).toBe(true);
      expect(a.status === 'partial' ? a.missing > 0 : a.missing === 0).toBe(true);
    }
  }
}

describe('every bundled food', () => {
  it(`scales all ${foodsFile.foods.length} foods exactly, keeping null as unknown and 0 as zero`, () => {
    for (const f of foodsFile.foods) {
      const item = databaseFood(f);
      const n = itemNutrition(item, resolveAmount(item, { quantity: 100, unit: { kind: 'grams', measured: 'weighed' } }));
      checkNutrition(n);
      NUTRIENTS.forEach(({ key }, i) => {
        const stored = f.nutrients[i];
        if (stored === null) expect(n[key].value).toBeNull();
        else expectClose(n[key].value, stored);
        expect(n[key].estimated).toBe(stored !== null && (f.estimated ?? []).includes(key));
      });
      for (const p of f.portions) {
        const a = resolveAmount(item, { quantity: 1, unit: { kind: 'measure', label: p.label, grams: p.grams } });
        expect(a.grams).toBe(p.grams);
      }
    }
    // Checks all 12,728 foods: about 2 s on a quiet machine, more on a busy shared CI runner.
  }, 60_000);

  it('never reads withheld audit values', () => {
    const withheld = foodsFile.foods.filter((f) => f.audit);
    expect(withheld.length).toBeGreaterThan(0);
    for (const f of withheld) {
      const item = databaseFood(f);
      const n = itemNutrition(item, resolveAmount(item, { quantity: 100, unit: { kind: 'grams' } }));
      for (const key of Object.keys(f.audit!) as NutrientKey[]) expect(n[key].value).toBeNull();
    }
  });
});

describe('every reference recipe', () => {
  it.each(recipesFile.recipes.map((r) => [r.id, r] as const))('%s: per serving × servings = total; statuses follow the ingredients', (_id, r) => {
    const result = calculateRecipe(referenceRecipeInput(r, foods));
    checkNutrition(result.total);
    checkNutrition(result.perServing);
    for (const k of NUTRIENT_KEYS) {
      const total = result.total[k];
      const per = result.perServing[k];
      expect(per.status).toBe(total.status);
      expect(per.missing).toBe(total.missing);
      if (total.value !== null) expectClose(per.value! * r.servings, total.value);
      // Missing count = ingredients without data for this nutrient.
      const missing = r.ingredients.filter((i) => {
        if (i.foodId === null) return true;
        const idx = NUTRIENT_KEYS.indexOf(k);
        const source = i.countsAsAddedSugar && k === 'addedSugar' ? NUTRIENT_KEYS.indexOf('sugar') : idx;
        return food(i.foodId).nutrients[source] === null;
      }).length;
      expect(total.missing).toBe(missing);
      if (total.value !== null) expect(total.estimated).toBe(true); // every reference recipe is Estimated
    }
  });
});

describe('missing data propagates end to end', () => {
  // Gongura pachadi (energy at least 41.32625 kcal per serving, 2 ingredients missing),
  // 2 medium rotis (239.2 kcal, complete) and 100 g paneer (energy withheld: unknown).
  const gInput = referenceRecipeInput(recipesFile.recipes.find((r) => r.id === 'recipe:gongura-pachadi')!, foods);
  const gongura = recipeItem(gInput, calculateRecipe(gInput));
  const roti = databaseFood(food('fndds:51300175'));
  const paneer = databaseFood(food('fndds:14110050'));
  const log = (item: typeof roti, amount: Parameters<typeof resolveAmount>[1], date: string, meal: string) => {
    const a = resolveAmount(item, amount);
    return { date, meal, nutrition: entryNutrition(createSnapshot(item, a), a) };
  };
  const entries = [
    log(gongura, { quantity: 1, unit: { kind: 'serving' } }, '2026-12-17', 'lunch'),
    log(roti, { quantity: 2, unit: { kind: 'measure', label: '1 medium chappatti or roti (7")', grams: 40 } }, '2026-12-17', 'lunch'),
    log(paneer, { quantity: 100, unit: { kind: 'grams' } }, '2026-12-17', 'dinner'),
    log(roti, { quantity: 1, unit: { kind: 'measure', label: '1 medium chappatti or roti (7")', grams: 40 } }, '2026-12-18', 'breakfast'),
    log(paneer, { quantity: 50, unit: { kind: 'grams' } }, '2026-12-16', 'dinner'),
  ];

  it('recipe → meal: the partial recipe counts as one entry missing data', () => {
    expectAmount(mealTotal(entries, '2026-12-17', 'lunch').nutrition!.energy, { value: 280.52625, status: 'partial', missing: 1, estimated: true });
  });

  it('meal → day: the unknown paneer entry adds no value and one more missing entry', () => {
    expectAmount(dayTotal(entries, '2026-12-17').nutrition!.energy, { value: 280.52625, status: 'partial', missing: 2 });
    expectAmount(dayTotal(entries, '2026-12-16').nutrition!.energy, { value: null, status: 'unknown', missing: 1 });
    expectAmount(dayTotal(entries, '2026-12-18').nutrition!.energy, { value: 119.6, status: 'complete', missing: 0 });
  });

  it('day → average: all logged days in the denominator, days missing data counted', () => {
    const avg = averageLoggedIntake(dayTotals(entries, ['2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18']))!;
    expect(avg.loggedDays).toBe(3);
    expectAmount(avg.nutrients.energy, { value: (280.52625 + 119.6) / 3, status: 'partial', missing: 2 });
  });

  it('day → target: a partial day can meet a minimum but cannot be judged within a maximum', () => {
    const energy = dayTotal(entries, '2026-12-17').nutrition!.energy;
    expect(evaluateTarget(energy, { type: 'minimum', min: 250 }).outcome).toBe('met');
    expect(evaluateTarget(energy, { type: 'maximum', max: 2000 }).outcome).toBe('undetermined');
    expect(evaluateTarget(energy, { type: 'maximum', max: 200 }).outcome).toBe('above');
  });

  it('displays "at least" rounded down, and unknown with no number', () => {
    expect(displayValue('energy', dayTotal(entries, '2026-12-17').nutrition!.energy)).toMatchObject({ kind: 'at-least', value: 280, missing: 2 });
    expect(displayValue('energy', dayTotal(entries, '2026-12-16').nutrition!.energy)).toMatchObject({ kind: 'unknown', value: null });
  });
});
