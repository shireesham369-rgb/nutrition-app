// Test helpers for the nutrition engine (imported by tests only).
import { readFileSync } from 'node:fs';
import { expect } from 'vitest';
import type { FoodRecord, FoodsFile, RecipesFile } from '../foodRecord.ts';
import type { NutrientAmount } from '../nutrientValue.ts';

const read = (p: string) => readFileSync(new URL(`../../../${p}`, import.meta.url), 'utf8');

/** The committed Milestone 1 data, so a data change that breaks a calculation fails the tests. */
export const foodsFile = JSON.parse(read('public/data/foods.json')) as FoodsFile;
export const recipesFile = JSON.parse(read('public/data/recipes.json')) as RecipesFile;
export const foods: ReadonlyMap<string, FoodRecord> = new Map(foodsFile.foods.map((f) => [f.id, f]));
export const food = (id: string): FoodRecord => {
  const f = foods.get(id);
  if (!f) throw new Error(`no food ${id}`);
  return f;
};
export const recipe = (id: string) => {
  const r = recipesFile.recipes.find((x) => x.id === id);
  if (!r) throw new Error(`no recipe ${id}`);
  return r;
};

/** Equal within floating-point tolerance (relative 1e-9), never exact binary equality. */
export function expectClose(actual: number | null, expected: number, tolerance = 1e-9): void {
  expect(actual).not.toBeNull();
  const scale = Math.max(1, Math.abs(expected));
  expect(Math.abs((actual as number) - expected)).toBeLessThanOrEqual(tolerance * scale);
}

export function expectAmount(
  a: NutrientAmount,
  expected: { value: number | null; status: NutrientAmount['status']; missing?: number; estimated?: boolean },
): void {
  expect(a.status).toBe(expected.status);
  if (expected.value === null) expect(a.value).toBeNull();
  else expectClose(a.value, expected.value);
  if (expected.missing !== undefined) expect(a.missing).toBe(expected.missing);
  if (expected.estimated !== undefined) expect(a.estimated).toBe(expected.estimated);
}

/** A per-100 g nutrient array in NUTRIENTS order: energy, protein, carbs, fat, fiber, sugar, addedSugar, sodium. */
export function values(v: Partial<Record<'energy' | 'protein' | 'carbs' | 'fat' | 'fiber' | 'sugar' | 'addedSugar' | 'sodium', number | null>>) {
  return [v.energy, v.protein, v.carbs, v.fat, v.fiber, v.sugar, v.addedSugar, v.sodium].map((x) => (x === undefined ? null : x));
}

/**
 * A minimal database food record for unit tests, with added-sugar provenance as the build writes it:
 * FNDDS values come from FPED; a known SR value is a reviewed one (0 = no added sugar, else a sweetener).
 */
export function testFood(id: string, nutrients: (number | null)[], portions: { label: string; grams: number }[] = [], estimated?: FoodRecord['estimated']): FoodRecord {
  const fndds = id.startsWith('fndds');
  const added = nutrients[6];
  const provenance: Partial<FoodRecord> =
    added === null ? {}
    : fndds ? { sources: { addedSugar: 'fped' } }
    : { sources: { addedSugar: 'review' }, reviews: { addedSugar: { status: added === 0 ? 'none' : 'sweetener', reason: 'test' } } };
  return { id, name: id, category: 0, dataset: fndds ? 'fndds' : 'sr', nutrients, portions, ...(estimated ? { estimated } : {}), ...provenance };
}
