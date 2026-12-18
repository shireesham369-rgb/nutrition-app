// Validates data/curated/recipes.json against the built foods. Nutrition is not calculated here:
// that is the nutrition engine's job in Milestone 2, using these definitions as they are.
import type { FoodRecord, Recipe, RecipesFile } from '../../../src/nutrition/foodRecord.ts';

export function readRecipes(text: string, foods: FoodRecord[]): RecipesFile {
  const file = JSON.parse(text) as RecipesFile;
  if (file.format !== 1) throw new Error('recipes.json: format must be 1');
  const foodIds = new Set(foods.map((f) => f.id));
  const ids = new Set<string>();
  for (const r of file.recipes) validateRecipe(r, foodIds, ids);
  return file;
}

function validateRecipe(r: Recipe, foodIds: Set<string>, ids: Set<string>): void {
  const where = `recipe ${r.id}`;
  if (!/^recipe:[a-z0-9-]+$/.test(r.id)) throw new Error(`${where}: id must look like recipe:name`);
  if (ids.has(r.id)) throw new Error(`${where}: duplicate id`);
  ids.add(r.id);
  if (!r.name.trim() || !r.region.trim()) throw new Error(`${where}: name and region are required`);
  if (!r.servingDescription?.trim()) throw new Error(`${where}: servingDescription is required`);
  if (!/app-authored estimate/i.test(r.provenance ?? '')) throw new Error(`${where}: provenance must identify the recipe as an app-authored estimate`);
  if (!Array.isArray(r.assumptions) || r.assumptions.length === 0) throw new Error(`${where}: assumptions are required`);
  if (/\b\d+(\.\d+)?\s*(g|grams?)\b/i.test(r.servingDescription)) throw new Error(`${where}: servingDescription must not state a weight`);
  if (!Number.isInteger(r.servings) || r.servings < 1) throw new Error(`${where}: servings must be a whole number of at least 1`);
  if (r.estimated !== true) throw new Error(`${where}: reference recipes are always estimated`);
  for (const w of ['cookedWeightGrams', 'servingWeightGrams'] as const) {
    if (r[w] !== null && !(typeof r[w] === 'number' && r[w]! > 0)) throw new Error(`${where}: ${w} must be null or a measured positive weight`);
  }
  if (r.ingredients.length === 0) throw new Error(`${where}: no ingredients`);
  for (const ing of r.ingredients) {
    const at = `${where}, ingredient "${ing.name}"`;
    if (!(ing.grams > 0)) throw new Error(`${at}: grams must be positive`);
    if (ing.foodId === null) {
      if (!ing.missingData?.trim()) throw new Error(`${at}: an ingredient without data must say why (missingData)`);
    } else {
      if (!foodIds.has(ing.foodId)) throw new Error(`${at}: unknown food ${ing.foodId}`);
      if (ing.missingData) throw new Error(`${at}: has both a food and missingData`);
    }
    if (ing.countsAsAddedSugar !== undefined && (ing.countsAsAddedSugar !== true || ing.foodId === null)) {
      throw new Error(`${at}: countsAsAddedSugar must be true and needs a food with data`);
    }
    if (ing.substitution !== undefined && !ing.substitution.trim()) throw new Error(`${at}: empty substitution note`);
  }
}
