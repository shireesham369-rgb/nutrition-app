// How each nutrient is named on screen (Figma wording), with their units and bar tones.
// Calorie visibility is applied here once, so every screen hides calories the same way.
import { outcomeText, type NutrientRowProps, type NutrientTone } from '../components/index.ts';
import type { NutrientPart } from '../components/shared/nutrientText.ts';
import { displayValue, evaluateTarget, NUTRIENT_KEYS, type NutrientAmount, type Nutrition, type RecipeResult, type Target } from '../nutrition/index.ts';
import { V1_NUTRIENT_COUNT, type NutrientKey } from '../nutrition/foodRecord.ts';

export interface NutrientMeta {
  key: NutrientKey;
  /** As on the Figma screens: "Calories", "Carbs", "Total sugars". */
  name: string;
  /** Lower case, after a value: "25 g protein". Empty for calories ("412 kcal"). */
  short: string;
  unit: string;
  tone: NonNullable<NutrientRowProps['tone']>;
}

export const NUTRIENT_META: Readonly<Record<NutrientKey, NutrientMeta>> = {
  energy: { key: 'energy', name: 'Calories', short: '', unit: 'kcal', tone: 'calories' },
  protein: { key: 'protein', name: 'Protein', short: 'protein', unit: 'g', tone: 'protein' },
  carbs: { key: 'carbs', name: 'Carbs', short: 'carbs', unit: 'g', tone: 'carbs' },
  fat: { key: 'fat', name: 'Fat', short: 'fat', unit: 'g', tone: 'fat' },
  fiber: { key: 'fiber', name: 'Fiber', short: 'fiber', unit: 'g', tone: 'default' },
  sugar: { key: 'sugar', name: 'Total sugars', short: 'total sugars', unit: 'g', tone: 'default' },
  addedSugar: { key: 'addedSugar', name: 'Added sugars', short: 'added sugars', unit: 'g', tone: 'default' },
  sodium: { key: 'sodium', name: 'Sodium', short: 'sodium', unit: 'mg', tone: 'default' },
  saturatedFat: { key: 'saturatedFat', name: 'Saturated fat', short: 'saturated fat', unit: 'g', tone: 'default' },
  omega3: { key: 'omega3', name: 'Omega-3 (EPA + DHA)', short: 'omega-3 (EPA + DHA)', unit: 'g', tone: 'default' },
  vitaminA: { key: 'vitaminA', name: 'Vitamin A', short: 'vitamin A', unit: 'µg', tone: 'default' },
  vitaminC: { key: 'vitaminC', name: 'Vitamin C', short: 'vitamin C', unit: 'mg', tone: 'default' },
  vitaminD: { key: 'vitaminD', name: 'Vitamin D', short: 'vitamin D', unit: 'µg', tone: 'default' },
  vitaminE: { key: 'vitaminE', name: 'Vitamin E', short: 'vitamin E', unit: 'mg', tone: 'default' },
  vitaminK: { key: 'vitaminK', name: 'Vitamin K', short: 'vitamin K', unit: 'µg', tone: 'default' },
  thiamin: { key: 'thiamin', name: 'Thiamin (B1)', short: 'thiamin', unit: 'mg', tone: 'default' },
  riboflavin: { key: 'riboflavin', name: 'Riboflavin (B2)', short: 'riboflavin', unit: 'mg', tone: 'default' },
  niacin: { key: 'niacin', name: 'Niacin (B3)', short: 'niacin', unit: 'mg', tone: 'default' },
  vitaminB6: { key: 'vitaminB6', name: 'Vitamin B6', short: 'vitamin B6', unit: 'mg', tone: 'default' },
  folate: { key: 'folate', name: 'Folate', short: 'folate', unit: 'µg', tone: 'default' },
  vitaminB12: { key: 'vitaminB12', name: 'Vitamin B12', short: 'vitamin B12', unit: 'µg', tone: 'default' },
  calcium: { key: 'calcium', name: 'Calcium', short: 'calcium', unit: 'mg', tone: 'default' },
  iron: { key: 'iron', name: 'Iron', short: 'iron', unit: 'mg', tone: 'default' },
  magnesium: { key: 'magnesium', name: 'Magnesium', short: 'magnesium', unit: 'mg', tone: 'default' },
  phosphorus: { key: 'phosphorus', name: 'Phosphorus', short: 'phosphorus', unit: 'mg', tone: 'default' },
  potassium: { key: 'potassium', name: 'Potassium', short: 'potassium', unit: 'mg', tone: 'default' },
  zinc: { key: 'zinc', name: 'Zinc', short: 'zinc', unit: 'mg', tone: 'default' },
  copper: { key: 'copper', name: 'Copper', short: 'copper', unit: 'mg', tone: 'default' },
  selenium: { key: 'selenium', name: 'Selenium', short: 'selenium', unit: 'µg', tone: 'default' },
};

/**
 * The nutrients that can be followed: the eight V1 ones. The complete list (NUTRIENT_GROUPS) has the others, which
 * are already in the food data and saved with every entry, so nothing logged before then is lost.
 */
export const SHOWN_NUTRIENTS: readonly NutrientKey[] = NUTRIENT_KEYS.slice(0, V1_NUTRIENT_COUNT);

/** The core nutrients of Today's nutrition: always shown, whatever the person follows (addition A4). */
export const CORE_NUTRIENTS = ['energy', 'protein', 'carbs', 'fat'] as const satisfies readonly NutrientKey[];

/** The starting selection of Additional nutrients on Today (addition A8). */
export const DEFAULT_ADDITIONAL = ['fiber', 'vitaminC', 'vitaminD', 'calcium', 'iron', 'magnesium', 'potassium'] as const satisfies readonly NutrientKey[];

/** Every nutrient, grouped as the complete list shows them. */
export const NUTRIENT_GROUPS: readonly { name: string; keys: readonly NutrientKey[] }[] = [
  { name: 'Energy and macros', keys: ['energy', 'protein', 'carbs', 'fat', 'fiber'] },
  { name: 'Fats and sugars', keys: ['sugar', 'addedSugar', 'saturatedFat', 'omega3'] },
  { name: 'Vitamins', keys: ['vitaminA', 'vitaminC', 'vitaminD', 'vitaminE', 'vitaminK', 'thiamin', 'riboflavin', 'niacin', 'vitaminB6', 'folate', 'vitaminB12'] },
  { name: 'Minerals', keys: ['calcium', 'iron', 'magnesium', 'phosphorus', 'potassium', 'sodium', 'zinc', 'copper', 'selenium'] },
];

/** The ingredients of a recipe that lack data for a nutrient the screens list, by name. */
export function ingredientsMissingData(recipe: Pick<RecipeResult, 'missingData'>): string[] {
  return recipe.missingData.filter((m) => m.nutrients.some((k) => SHOWN_NUTRIENTS.includes(k))).map((m) => m.name);
}


/** Explains why added sugar is often unknown (spec: limited-data explanation). */
export const ADDED_SUGAR_NOTE =
  'USDA gives added sugar for prepared foods, not for most basic ingredients, so it is often unknown. Total sugar is never used in its place.';

/** Foods whose USDA values were reviewed and withheld (data/curated/withheld-values.csv): why, in plain words. */
export const WITHHELD_NOTES: Readonly<Record<string, string>> = {
  'fndds:14110050':
    'USDA has no measured values for paneer. Its figures are calculated from whole milk and count milk sugar that drains away when paneer is made, so they show as unknown. If your pack has a label, you can add it as a custom food.',
};

/** The nutrients a person sees, in their order, without calories when calorie visibility is off. */
export function visiblePriorities(nutrients: readonly NutrientKey[], showCalories: boolean): NutrientKey[] {
  return nutrients.filter((k) => showCalories || k !== 'energy');
}

/** A compact value part for rows and cards, e.g. "25 g protein". */
export function nutrientPart(key: NutrientKey, amount: NutrientAmount | null): NutrientPart {
  const m = NUTRIENT_META[key];
  return { nutrient: key, label: m.short, unit: m.unit, value: amount ? displayValue(key, amount) : null };
}

/** The top two priority parts for compact rows (spec "Display"). None when no priorities are chosen. */
export function rowParts(nutrition: Nutrition | null, priorities: readonly NutrientKey[], showCalories: boolean): NutrientPart[] {
  return visiblePriorities(priorities, showCalories)
    .slice(0, 2)
    .map((k) => nutrientPart(k, nutrition ? nutrition[k] : null));
}

const NUMBER = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });

/** "1,420", "7.5": a target value as the person entered it. */
export function formatTargetNumber(n: number): string {
  return NUMBER.format(n);
}

/** The Nutrient Row goal and its label: "Target 140 g", "Range 250–320 g", "Limit 80 g". */
export function goalFor(key: NutrientKey, target: Target | undefined): Pick<NutrientRowProps, 'goal' | 'goalText'> {
  const unit = NUTRIENT_META[key].unit;
  if (!target || target.type === 'none') return {};
  switch (target.type) {
    case 'minimum':
      return { goal: { type: 'target', value: target.min }, goalText: `Target ${formatTargetNumber(target.min)} ${unit}` };
    case 'maximum':
      return { goal: { type: 'limit', value: target.max }, goalText: `Limit ${formatTargetNumber(target.max)} ${unit}` };
    case 'range':
      return {
        goal: { type: 'range', min: target.min, max: target.max },
        goalText: `Range ${formatTargetNumber(target.min)}–${formatTargetNumber(target.max)} ${unit}`,
      };
  }
}

/** The bar tokens for a day against its targets, as on Today: olive for every nutrient, so a colour never reads as a warning. */
export const dayTone = (key: NutrientKey): NutrientTone => (key === 'energy' ? 'calories' : 'default');

/** A Nutrient Row for a total (null = nothing logged). Its status is said only once the total settles it. */
export function statusRow(key: NutrientKey, total: Nutrition | null, target: Target | undefined): NutrientRowProps {
  const row = nutrientRow(key, total, target);
  const status = outcomeText(evaluateTarget(total?.[key] ?? null, target ?? { type: 'none' }).outcome, row.goal);
  return status ? { ...row, status } : row;
}

/** The same without a status, for a layout that words the outcome itself. */
export function nutrientRow(key: NutrientKey, total: Nutrition | null, target: Target | undefined): NutrientRowProps {
  const m = NUTRIENT_META[key];
  return {
    name: m.name,
    unit: m.unit,
    tone: dayTone(key),
    value: total ? displayValue(key, total[key]) : null,
    ...goalFor(key, target),
  };
}
