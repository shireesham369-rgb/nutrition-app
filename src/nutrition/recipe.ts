// Recipe totals, per serving and per 100 g (spec rule 3), substitutions, missing ingredients and the
// added-sugar rules (approved decision 2).
import {
  itemNutrition,
  resolveAmount,
  type AddedSugarProvenance,
  type AmountInput,
  type LoggableItem,
  type PersonalUnit,
  type ResolvedAmount,
} from './amount.ts';
import { databaseFood } from './food.ts';
import type { FoodRecord, NutrientKey, Recipe } from './foodRecord.ts';
import {
  markNutritionEstimated,
  NUTRIENT_KEYS,
  nutritionFrom,
  scaleNutrition,
  sumNutrition,
  unknown,
  type Nutrition,
} from './nutrientValue.ts';
import { LIMITS, NutritionInputError, RELATIVE_TOLERANCE, requirePositive, requireText } from './validate.ts';

export interface RecipeIngredientInput {
  /** The ingredient as written on the recipe. */
  readonly name: string;
  /** A database food or a custom food, or null when no usable data exists. Recipes cannot be nested. */
  readonly item: LoggableItem | null;
  /** In any unit the item offers: grams, a measure, or servings of a custom food without a gram weight. */
  readonly amount: AmountInput | null;
  /**
   * The ingredient is itself an added sugar (table sugar, honey): its total sugar is its added sugar,
   * replacing the item's own added-sugar value so nothing is counted twice.
   */
  readonly countsAsAddedSugar?: boolean;
  /** Shown with the recipe when the item stands in for the ingredient named. */
  readonly substitution?: string;
  /** Why the ingredient has no data, when item is null. */
  readonly missingData?: string;
}

export interface RecipeInput {
  readonly id: string;
  readonly name: string;
  /** How many servings the recipe makes. Fractions are allowed. */
  readonly servings: number;
  /** What one serving is, in words. */
  readonly servingLabel: string;
  /** Measured finished weight. null when not measured: then there is no per 100 g and no gram amount. */
  readonly cookedWeightGrams: number | null;
  /** Recipes are labelled Estimated (approved technical plan). Defaults to true. */
  readonly estimated?: boolean;
  readonly ingredients: readonly RecipeIngredientInput[];
}

export interface IngredientResult {
  readonly name: string;
  readonly amount: ResolvedAmount | null;
  /** This ingredient's contribution, after the added-sugar rule. */
  readonly nutrition: Nutrition;
  /** Where this ingredient's added sugar comes from: the flag, the item's own provenance, or no data. */
  readonly addedSugarRule: 'counts-as-added-sugar' | 'no-data' | AddedSugarProvenance;
}

export interface RecipeResult {
  readonly total: Nutrition;
  readonly perServing: Nutrition;
  /** Only with a cooked weight. */
  readonly per100g: Nutrition | null;
  /** Grams of one serving, only with a cooked weight. */
  readonly servingGrams: number | null;
  readonly ingredients: readonly IngredientResult[];
  /** Ingredients lacking a nutrient, by name, so the screen can say which ingredient has no data. */
  readonly missingData: readonly { readonly name: string; readonly nutrients: readonly NutrientKey[]; readonly reason?: string }[];
  readonly substitutions: readonly { readonly name: string; readonly note: string }[];
}

function ingredientNutrition(ing: RecipeIngredientInput, index: number): IngredientResult {
  const field = `ingredients[${index}]`;
  requireText(`${field}.name`, ing.name);
  if (ing.item === null) {
    if (ing.countsAsAddedSugar) throw new NutritionInputError(`${field}.countsAsAddedSugar`, 'an ingredient without data cannot be flagged');
    return { name: ing.name, amount: null, nutrition: nutritionFrom(() => unknown()), addedSugarRule: 'no-data' };
  }
  if (ing.item.kind === 'recipe') throw new NutritionInputError(`${field}.item`, 'recipes cannot contain recipes (out of V1)');
  if (!ing.amount) throw new NutritionInputError(`${field}.amount`, 'is required');
  const amount = resolveAmount(ing.item, ing.amount);
  // A substituted ingredient is an approximation, so its contribution is Estimated.
  const base = ing.substitution ? markNutritionEstimated(itemNutrition(ing.item, amount)) : itemNutrition(ing.item, amount);
  if (!ing.countsAsAddedSugar) return { name: ing.name, amount, nutrition: base, addedSugarRule: ing.item.addedSugarProvenance };
  // The FPED method: an ingredient that is itself an added sugar adds its total sugar as added sugar.
  // This replaces (never adds to) the item's own added-sugar value. Unknown sugar stays unknown.
  const nutrition = nutritionFrom((key) => (key === 'addedSugar' ? base.sugar : base[key]));
  return { name: ing.name, amount, nutrition, addedSugarRule: 'counts-as-added-sugar' };
}

/** Spec rule 3: total = sum of ingredients; per serving = total ÷ servings; per 100 g = total ÷ cooked weight × 100. */
export function calculateRecipe(recipe: RecipeInput): RecipeResult {
  requireText('name', recipe.name);
  requireText('servingLabel', recipe.servingLabel);
  const servings = requirePositive('servings', recipe.servings, LIMITS.servings);
  const cooked = recipe.cookedWeightGrams === null ? null : requirePositive('cookedWeightGrams', recipe.cookedWeightGrams, LIMITS.grams);
  if (!Array.isArray(recipe.ingredients) || recipe.ingredients.length === 0) {
    throw new NutritionInputError('ingredients', 'a recipe needs at least one ingredient');
  }
  const ingredients = recipe.ingredients.map(ingredientNutrition);
  let total = sumNutrition(ingredients.map((i) => i.nutrition));
  if (recipe.estimated ?? true) total = markNutritionEstimated(total);
  return Object.freeze({
    total,
    perServing: scaleNutrition(total, 1 / servings),
    per100g: cooked === null ? null : scaleNutrition(total, 100 / cooked),
    servingGrams: cooked === null ? null : cooked / servings,
    ingredients: Object.freeze(ingredients),
    missingData: Object.freeze(
      ingredients
        .map((ing, i) => ({
          name: ing.name,
          nutrients: NUTRIENT_KEYS.filter((k) => ing.nutrition[k].status !== 'complete'),
          ...(recipe.ingredients[i].missingData ? { reason: recipe.ingredients[i].missingData } : {}),
        }))
        .filter((m) => m.nutrients.length > 0),
    ),
    substitutions: Object.freeze(
      recipe.ingredients.filter((i) => i.substitution).map((i) => ({ name: i.name, note: i.substitution! })),
    ),
  });
}

/**
 * A calculated recipe as a loggable item: per serving always; per gram, grams and personal units only
 * with a cooked weight (spec rule 1 and the practical portions table).
 */
export function recipeItem(recipe: RecipeInput, result: RecipeResult, personalUnits: readonly PersonalUnit[] = []): LoggableItem {
  if (personalUnits.length > 0 && result.per100g === null) {
    throw new NutritionInputError('personalUnits', 'a recipe needs a cooked weight before it can have personal units');
  }
  personalUnits.forEach((u, i) => {
    requireText(`personalUnits[${i}].label`, u.label);
    requirePositive(`personalUnits[${i}].grams`, u.grams, LIMITS.grams);
  });
  return Object.freeze({
    kind: 'recipe',
    id: recipe.id,
    name: recipe.name,
    perGram: result.per100g === null ? null : scaleNutrition(result.per100g, 1 / 100),
    perServing: result.perServing,
    serving: Object.freeze({ label: recipe.servingLabel, grams: result.servingGrams }),
    measures: Object.freeze([]),
    personalUnits: Object.freeze([...personalUnits]),
    addedSugarProvenance: result.perServing.addedSugar.value === null ? 'unavailable' : 'recipe',
  });
}

/**
 * The input for a bundled reference recipe. Ingredient grams are the authored amounts; ingredients
 * without data stay unknown. A serving weight is used only if it agrees with the cooked weight.
 */
export function referenceRecipeInput(recipe: Recipe, foods: ReadonlyMap<string, FoodRecord>): RecipeInput {
  if (recipe.servingWeightGrams !== null) {
    const derived = recipe.cookedWeightGrams === null ? null : recipe.cookedWeightGrams / recipe.servings;
    if (derived === null || Math.abs(derived - recipe.servingWeightGrams) > RELATIVE_TOLERANCE * derived) {
      throw new NutritionInputError(`${recipe.id}.servingWeightGrams`, 'must equal the cooked weight ÷ servings');
    }
  }
  return {
    id: recipe.id,
    name: recipe.name,
    servings: recipe.servings,
    servingLabel: recipe.servingDescription,
    cookedWeightGrams: recipe.cookedWeightGrams,
    estimated: recipe.estimated,
    ingredients: recipe.ingredients.map((ing) => {
      const food = ing.foodId === null ? null : foods.get(ing.foodId);
      if (food === undefined) throw new NutritionInputError(`${recipe.id}.${ing.name}`, `unknown food ${ing.foodId}`);
      return {
        name: ing.name,
        item: food === null ? null : databaseFood(food),
        amount: food === null ? null : { quantity: ing.grams, unit: { kind: 'grams', measured: 'estimated' } },
        countsAsAddedSugar: ing.countsAsAddedSugar === true,
        ...(ing.substitution ? { substitution: ing.substitution } : {}),
        ...(ing.missingData ? { missingData: ing.missingData } : {}),
      };
    }),
  };
}
