// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { FoodRecord, Recipe } from '../../../src/nutrition/foodRecord.ts';
import { readRecipes } from './recipes.ts';

const foods = [{ id: 'sr:1' }, { id: 'sr:2' }] as FoodRecord[];
const recipe = (over: Partial<Recipe> = {}): Recipe => ({
  id: 'recipe:test',
  name: 'Test dal',
  region: 'South Indian',
  servings: 4,
  servingDescription: 'One of 4 equal portions of the whole recipe',
  provenance: 'App-authored estimate.',
  assumptions: ['Weights are as added.'],
  cookedWeightGrams: null,
  servingWeightGrams: null,
  ingredients: [
    { foodId: 'sr:1', name: 'Toor dal, split, dry', grams: 150, substitution: 'Whole pigeon peas stand in for split toor dal.' },
    { foodId: null, name: 'Curry leaves', grams: 2, missingData: 'No public-domain data.' },
    { foodId: 'sr:2', name: 'Sugar', grams: 5, countsAsAddedSugar: true },
  ],
  aliases: [],
  notes: [],
  estimated: true,
  ...over,
});
const read = (...recipes: Recipe[]) => readRecipes(JSON.stringify({ format: 1, recipes }), foods);

describe('readRecipes', () => {
  it('keeps substitutions, missing ingredients, servings and unmeasured weights as given', () => {
    const r = read(recipe()).recipes[0];
    expect(r.ingredients[0].substitution).toMatch(/stand in/);
    expect(r.ingredients[1]).toEqual({ foodId: null, name: 'Curry leaves', grams: 2, missingData: 'No public-domain data.' });
    expect(r.servings).toBe(4);
    expect(r.cookedWeightGrams).toBeNull();
  });

  it('accepts a recipe whose ingredients all lack data, so its totals can be entirely unknown', () => {
    const r = read(recipe({ ingredients: [{ foodId: null, name: 'Curry leaves', grams: 2, missingData: 'No data.' }] })).recipes[0];
    expect(r.ingredients.every((i) => i.foodId === null)).toBe(true);
  });

  it('requires a reason for every ingredient without data', () => {
    expect(() => read(recipe({ ingredients: [{ foodId: null, name: 'Hing', grams: 1 }] }))).toThrow(/missingData/);
  });

  it('rejects unknown foods, invented or invalid weights and non-estimated recipes', () => {
    expect(() => read(recipe({ ingredients: [{ foodId: 'sr:9', name: 'X', grams: 1 }] }))).toThrow(/unknown food/);
    expect(() => read(recipe({ cookedWeightGrams: 0 }))).toThrow(/measured positive weight/);
    expect(() => read(recipe({ servings: 1.5 }))).toThrow(/servings/);
    expect(() => read(recipe({ estimated: false as true }))).toThrow(/estimated/);
    expect(() => read(recipe({ ingredients: [{ foodId: 'sr:1', name: 'X', grams: 0 }] }))).toThrow(/grams/);
    expect(() => read(recipe(), recipe())).toThrow(/duplicate/);
    expect(() => read(recipe({ id: 'Test' }))).toThrow(/id/);
  });

  it('requires app-authored provenance, assumptions and a serving description without an invented weight', () => {
    expect(() => read(recipe({ provenance: 'Traditional recipe' }))).toThrow(/app-authored/);
    expect(() => read(recipe({ assumptions: [] }))).toThrow(/assumptions/);
    expect(() => read(recipe({ servingDescription: '' }))).toThrow(/servingDescription/);
    expect(() => read(recipe({ servingDescription: '1 bowl, about 250 g' }))).toThrow(/weight/);
  });

  it('marks added sugar only on an ingredient with data', () => {
    expect(() =>
      read(recipe({ ingredients: [{ foodId: null, name: 'Jaggery', grams: 5, missingData: 'none', countsAsAddedSugar: true }] })),
    ).toThrow(/countsAsAddedSugar/);
  });
});
