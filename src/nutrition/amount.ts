// Units, gram conversion and amount source (spec rule 2 and the practical portions table).
// grams = quantity × grams per unit. A unit exists only when its gram weight is given; nothing is invented.
import {
  markNutritionEstimated,
  scaleNutrition,
  type Nutrition,
} from './nutrientValue.ts';
import { LIMITS, NutritionInputError, greaterThan, requirePositive } from './validate.ts';

/** How an amount was given, from the practical portions table. */
export type AmountBasis =
  | 'weighed' // grams the person weighed
  | 'estimated' // grams the person estimated (the default for grams)
  | 'database-measure' // a USDA household measure: cups, tbsp, tsp, pieces, slices
  | 'label-measure' // a piece or slice weight from a custom food's label
  | 'serving' // a serving as the food, recipe or custom food defines it
  | 'your-measure'; // a personal unit the person defined

/** A household measure with its gram weight. */
export interface Measure {
  readonly label: string;
  readonly grams: number;
  readonly basis: 'database-measure' | 'label-measure';
}

/** A person-defined unit for one item ("my steel tumbler"), with its gram weight. */
export interface PersonalUnit {
  readonly label: string;
  readonly grams: number;
}

/**
 * Anything that can be logged or used as a recipe ingredient, in a form the engine can scale.
 * Built by `databaseFood`, `customFood` (food.ts) or `recipeItem` (recipe.ts).
 */
export interface LoggableItem {
  readonly kind: 'database-food' | 'custom-food' | 'recipe';
  readonly id: string;
  readonly name: string;
  /** Nutrients per gram, or null when the item has no gram basis. */
  readonly perGram: Nutrition | null;
  /** Nutrients per serving, or null when the item defines no serving. */
  readonly perServing: Nutrition | null;
  /** The defined serving, with its gram weight only when known. It is the item's reference serving. */
  readonly serving: { readonly label: string; readonly grams: number | null } | null;
  readonly measures: readonly Measure[];
  readonly personalUnits: readonly PersonalUnit[];
  /** Where the added-sugar value comes from, so a reviewed zero is never presented as USDA data. */
  readonly addedSugarProvenance: AddedSugarProvenance;
}

/**
 * Where an item's added-sugar value comes from.
 * - `usda-fped`: USDA FPED value for an FNDDS food (Estimated).
 * - `reviewed-no-added-sugar`: the app's own review of a plain ingredient (0), not supplied by USDA.
 * - `reviewed-sweetener`: the app's own review: the food is itself an added sugar (its total sugar).
 * - `label`: entered by the person from a label (custom foods).
 * - `recipe`: calculated from the recipe's ingredients.
 * - `unavailable`: no value (including withheld USDA values); screens show the limited-data note.
 */
export type AddedSugarProvenance =
  | 'usda-fped'
  | 'reviewed-no-added-sugar'
  | 'reviewed-sweetener'
  | 'label'
  | 'recipe'
  | 'unavailable';

/** The unit a person picks. Grams default to Estimated, as the spec says. */
export type UnitChoice =
  | { readonly kind: 'grams'; readonly measured?: 'weighed' | 'estimated' }
  | { readonly kind: 'measure'; readonly label: string; readonly grams: number }
  | { readonly kind: 'serving' }
  | { readonly kind: 'personal'; readonly label: string };

export interface AmountInput {
  readonly quantity: number;
  readonly unit: UnitChoice;
}

/** An amount resolved against an item. It holds everything needed to rescale later without the item. */
export interface ResolvedAmount {
  readonly quantity: number;
  readonly unit: UnitChoice;
  /** The unit as shown: "g", "1 medium chappatti or roti (7\")", the serving label or the personal unit. */
  readonly unitLabel: string;
  readonly basis: AmountBasis;
  /** Grams per one unit, or null when the unit has no gram weight (a serving without one). */
  readonly gramsPerUnit: number | null;
  /** Total grams, or null when unknown. Never guessed. */
  readonly grams: number | null;
  /** Number of servings, for serving units only. */
  readonly servings: number | null;
  /** True for estimated grams. Such entries carry the "Estimated" marker. */
  readonly estimated: boolean;
}

/** The units an item offers. Grams only with a gram basis; a serving only when defined. */
export function availableUnits(item: LoggableItem): UnitChoice[] {
  const units: UnitChoice[] = [];
  if (item.perGram) units.push({ kind: 'grams', measured: 'estimated' }, { kind: 'grams', measured: 'weighed' });
  if (item.perGram) for (const m of item.measures) units.push({ kind: 'measure', label: m.label, grams: m.grams });
  if (item.perServing && item.serving) units.push({ kind: 'serving' });
  if (item.perGram) for (const u of item.personalUnits) units.push({ kind: 'personal', label: u.label });
  return units;
}

/** Resolves a quantity and unit to grams or servings. A unit the item does not define is rejected. */
export function resolveAmount(item: LoggableItem, input: AmountInput): ResolvedAmount {
  const quantity = requirePositive('quantity', input.quantity, LIMITS.quantity);
  const unit = input.unit;
  const needGrams = (what: string) => {
    if (!item.perGram) throw new NutritionInputError('unit', `${item.name} has no gram basis, so ${what} cannot be used`);
  };
  switch (unit?.kind) {
    case 'grams': {
      needGrams('grams');
      const basis = unit.measured ?? 'estimated';
      if (basis !== 'weighed' && basis !== 'estimated') throw new NutritionInputError('unit', 'grams are weighed or estimated');
      return grams(quantity, { kind: 'grams', measured: basis }, 'g', basis, 1);
    }
    case 'measure': {
      needGrams('a household measure');
      const m = item.measures.find((x) => x.label === unit.label && x.grams === unit.grams);
      if (!m) throw new NutritionInputError('unit', `${item.name} has no measure "${unit.label}" of ${unit.grams} g`);
      return grams(quantity, unit, m.label, m.basis, m.grams);
    }
    case 'personal': {
      needGrams('a personal unit');
      const u = item.personalUnits.find((x) => x.label === unit.label);
      if (!u) throw new NutritionInputError('unit', `${item.name} has no unit "${unit.label}"`);
      return grams(quantity, unit, u.label, 'your-measure', u.grams);
    }
    case 'serving': {
      if (!item.perServing || !item.serving) throw new NutritionInputError('unit', `${item.name} defines no serving`);
      const per = item.serving.grams;
      return freeze({
        quantity,
        unit,
        unitLabel: item.serving.label,
        basis: 'serving',
        gramsPerUnit: per,
        grams: per === null ? null : quantity * per,
        servings: quantity,
        estimated: false,
      });
    }
    default:
      throw new NutritionInputError('unit', 'unknown unit');
  }
}

function grams(quantity: number, unit: UnitChoice, unitLabel: string, basis: AmountBasis, gramsPerUnit: number): ResolvedAmount {
  return freeze({
    quantity,
    unit,
    unitLabel,
    basis,
    gramsPerUnit,
    grams: requirePositive('grams', quantity * gramsPerUnit, LIMITS.quantity * LIMITS.grams),
    servings: null,
    estimated: basis === 'estimated',
  });
}

const freeze = <T extends object>(x: T): T => Object.freeze(x);

/** The same unit with a new quantity: rescales an amount without the item (spec rule 5). */
export function withQuantity(amount: ResolvedAmount, quantity: number): ResolvedAmount {
  const q = requirePositive('quantity', quantity, LIMITS.quantity);
  return freeze({
    ...amount,
    quantity: q,
    grams: amount.gramsPerUnit === null ? null : q * amount.gramsPerUnit,
    servings: amount.servings === null ? null : q,
  });
}

/** Nutrients for an amount of an item. Serving units scale per serving; every other unit per gram. */
export function itemNutrition(item: LoggableItem, amount: ResolvedAmount): Nutrition {
  let result: Nutrition;
  if (amount.basis === 'serving') {
    if (!item.perServing || amount.servings === null) throw new NutritionInputError('unit', `${item.name} defines no serving`);
    result = scaleNutrition(item.perServing, amount.servings);
  } else {
    if (!item.perGram || amount.grams === null) throw new NutritionInputError('unit', `${item.name} has no gram basis`);
    result = scaleNutrition(item.perGram, amount.grams);
  }
  return amount.estimated ? markNutritionEstimated(result) : result;
}

/**
 * The informational large-amount warning: more than 5× the item's reference serving. Only an
 * explicitly defined serving counts, so database foods (no defined serving) never warn, and recipe
 * ingredient quantities are never warned. It never blocks logging.
 */
export function isLargeAmount(item: LoggableItem, amount: ResolvedAmount, context: 'consumption' | 'ingredient'): boolean {
  if (context !== 'consumption' || !item.serving) return false;
  if (amount.servings !== null) return greaterThan(amount.servings, 5);
  if (amount.grams !== null && item.serving.grams !== null) return greaterThan(amount.grams, 5 * item.serving.grams);
  return false;
}
