// The shape of the bundled food files in public/data/. Types and constants only:
// this file holds no calculations.

/**
 * Every supported nutrient, in the order used by every positional `nutrients` array. All values are per
 * 100 g. The order is append-only: the first eight are the V1 nutrients, so data saved by V1 keeps its
 * meaning. A key is a permanent id and is never reused for something else.
 */
export const NUTRIENTS = [
  { key: 'energy', label: 'Energy', unit: 'kcal' },
  { key: 'protein', label: 'Protein', unit: 'g' },
  { key: 'carbs', label: 'Carbohydrate', unit: 'g' },
  { key: 'fat', label: 'Fat', unit: 'g' },
  { key: 'fiber', label: 'Fiber', unit: 'g' },
  { key: 'sugar', label: 'Total sugar', unit: 'g' },
  { key: 'addedSugar', label: 'Added sugar', unit: 'g' },
  { key: 'sodium', label: 'Sodium', unit: 'mg' },
  // Added in V2 (data/NUTRIENT_MAPPING.md).
  { key: 'saturatedFat', label: 'Saturated fat', unit: 'g' },
  { key: 'omega3', label: 'Omega-3 (EPA + DHA)', unit: 'g' },
  { key: 'vitaminA', label: 'Vitamin A (RAE)', unit: 'µg' },
  { key: 'vitaminC', label: 'Vitamin C', unit: 'mg' },
  { key: 'vitaminD', label: 'Vitamin D', unit: 'µg' },
  { key: 'vitaminE', label: 'Vitamin E', unit: 'mg' },
  { key: 'vitaminK', label: 'Vitamin K', unit: 'µg' },
  { key: 'thiamin', label: 'Thiamin (B1)', unit: 'mg' },
  { key: 'riboflavin', label: 'Riboflavin (B2)', unit: 'mg' },
  { key: 'niacin', label: 'Niacin (B3)', unit: 'mg' },
  { key: 'vitaminB6', label: 'Vitamin B6', unit: 'mg' },
  { key: 'folate', label: 'Folate (DFE)', unit: 'µg' },
  { key: 'vitaminB12', label: 'Vitamin B12', unit: 'µg' },
  { key: 'calcium', label: 'Calcium', unit: 'mg' },
  { key: 'iron', label: 'Iron', unit: 'mg' },
  { key: 'magnesium', label: 'Magnesium', unit: 'mg' },
  { key: 'phosphorus', label: 'Phosphorus', unit: 'mg' },
  { key: 'potassium', label: 'Potassium', unit: 'mg' },
  { key: 'zinc', label: 'Zinc', unit: 'mg' },
  { key: 'copper', label: 'Copper', unit: 'mg' },
  { key: 'selenium', label: 'Selenium', unit: 'µg' },
] as const;

export type NutrientKey = (typeof NUTRIENTS)[number]['key'];

/** How many nutrients V1 stored: the first eight of NUTRIENTS. Fixed for good, for upgrading V1 data. */
export const V1_NUTRIENT_COUNT = 8;

/** Per 100 g, in NUTRIENTS order. `null` means unknown and is never treated as 0; 0 is a real zero. */
export type NutrientValues = (number | null)[];

/**
 * Where a nutrient value came from. `review`: a reviewed added-sugar value for a plain SR Legacy
 * ingredient (data/curated/added-sugar-reviews.csv), 0 for no added sugar or the total sugar of a sweetener.
 */
export type NutrientSource = 'sr' | 'fndds' | 'fped' | 'foundation' | 'review';

export interface Portion {
  /** The household measure exactly as USDA describes it, e.g. "1 cup, chopped". */
  label: string;
  /** USDA gram weight of that measure. */
  grams: number;
}

/** Curated familiar names for a food. */
export interface FoodAlias {
  /** Shown in place of the USDA name. It always names the actual food and its preparation state. */
  displayName: string;
  /** Exact names: other names for this same food in this same state (English, Hindi, Telugu). */
  terms: string[];
  /**
   * Approximate alternatives: names of a related food that USDA does not have, for which this
   * record is the closest match. The app must show `note` whenever a result is found through
   * these terms, and never present it as an exact match.
   */
  closest?: { terms: string[]; note: string };
}

export interface FoodRecord {
  /** `sr:<FDC ID>` or `fndds:<food code>`. */
  id: string;
  /** USDA description, kept as secondary text. */
  name: string;
  /** Index into FoodsFile.categories. */
  category: number;
  dataset: 'sr' | 'fndds';
  nutrients: NutrientValues;
  /** Per-nutrient source, only where it differs from the food's own dataset. */
  sources?: Partial<Record<NutrientKey, NutrientSource>>;
  /** Nutrients whose values are estimates (FPED added sugar is derived from recipes). */
  estimated?: NutrientKey[];
  /** Source values withheld from `nutrients` (shown as unavailable) because they failed a consistency check. */
  audit?: Partial<Record<NutrientKey, { value: number; reason: string }>>;
  /**
   * Reviewed decisions for values USDA does not supply (data/curated/added-sugar-reviews.csv). These values
   * are the app's own review, not USDA data: `sources` tags them `review` and this records why.
   * `none`: a plain single ingredient with no added sugar (stored as 0). `sweetener`: the food is itself
   * an added sugar (stored as its total sugar).
   */
  reviews?: { addedSugar?: { status: 'none' | 'sweetener'; reason: string } };
  portions: Portion[];
  alias?: FoodAlias;
}

export interface DatasetInfo {
  name: string;
  release: string;
  url: string;
}

export interface FoodsFile {
  /** 2 since V2 added nutrients to the `nutrients` arrays. */
  format: 2;
  nutrients: typeof NUTRIENTS;
  datasets: Record<'sr' | 'fndds' | 'fped' | 'foundation', DatasetInfo>;
  categories: string[];
  foods: FoodRecord[];
}

/** One line of a reference recipe. */
export interface RecipeIngredient {
  /** A food in foods.json, or null when no usable data exists. */
  foodId: string | null;
  /** The ingredient as written on the recipe, including its preparation state. */
  name: string;
  /** Amount in grams as added to the recipe, in the state of the food referenced. */
  grams: number;
  /** Set when the referenced food stands in for the ingredient named; shown on the recipe. */
  substitution?: string;
  /** Set when foodId is null: why the ingredient has no data. Totals then become "at least". */
  missingData?: string;
  /** Set when the ingredient is itself an added sugar (such as table sugar), the FPED method. */
  countsAsAddedSugar?: true;
}

/** A reference recipe definition. Its nutrition is calculated by the nutrition engine (Milestone 2), not stored. */
export interface Recipe {
  id: string;
  name: string;
  region: string;
  servings: number;
  /** What one serving is, in words: "1 masala dosa (the recipe makes 4)". Never an invented weight or volume. */
  servingDescription: string;
  /** Where the recipe comes from. Reference recipes are app-authored estimates. */
  provenance: string;
  /** Assumptions behind the ingredient list, shown with the recipe. */
  assumptions: string[];
  /** Measured finished weight of the whole recipe. null until measured: never estimated. */
  cookedWeightGrams: number | null;
  /** Weight of one serving, only when measured. null otherwise: never estimated. */
  servingWeightGrams: number | null;
  ingredients: RecipeIngredient[];
  aliases: string[];
  notes: string[];
  estimated: true;
}

export interface RecipesFile {
  format: 1;
  recipes: Recipe[];
}
