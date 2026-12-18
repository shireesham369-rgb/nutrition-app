// Database foods (per 100 g) and custom foods (per serving), as loggable items (spec rule 1).
import type { AddedSugarProvenance, Measure, LoggableItem, PersonalUnit } from './amount.ts';
import { NUTRIENTS, type FoodRecord, type NutrientKey } from './foodRecord.ts';
import { nutritionFromValues, scaleNutrition } from './nutrientValue.ts';
import { LIMITS, NutritionInputError, requireNutrientValue, requirePositive, requireText } from './validate.ts';

/** A food the person entered from a label or package. Its nutrients are per serving. */
export interface CustomFood {
  readonly id: string;
  readonly name: string;
  /** The serving as the label defines it. `grams` only when the label gives a weight. */
  readonly serving: { readonly label: string; readonly grams: number | null };
  /** Per serving, in NUTRIENTS order. null means not on the label (unknown), never 0. */
  readonly nutrients: readonly (number | null)[];
  /** Nutrients the person marked as estimated. */
  readonly estimated?: readonly NutrientKey[];
  /** Piece or slice weights from the label. Usable only when the serving has a gram weight. */
  readonly labelMeasures?: readonly { readonly label: string; readonly grams: number }[];
  readonly personalUnits?: readonly PersonalUnit[];
}

function checkUnits(field: string, units: readonly { label: string; grams: number }[]): void {
  const labels = new Set<string>();
  units.forEach((u, i) => {
    requireText(`${field}[${i}].label`, u.label);
    requirePositive(`${field}[${i}].grams`, u.grams, LIMITS.grams);
    if (labels.has(u.label)) throw new NutritionInputError(`${field}[${i}].label`, `"${u.label}" is listed twice`);
    labels.add(u.label);
  });
}

function checkNutrients(field: string, values: readonly (number | null)[]): void {
  if (!Array.isArray(values) || values.length !== NUTRIENTS.length) {
    throw new NutritionInputError(field, `needs ${NUTRIENTS.length} values in NUTRIENTS order`);
  }
  values.forEach((v, i) => requireNutrientValue(`${field}.${NUTRIENTS[i].key}`, v));
}

const ADDED_SUGAR = NUTRIENTS.findIndex((n) => n.key === 'addedSugar');

/**
 * Where a database food's added sugar comes from. A reviewed value is tagged `review` in the data and
 * is never reported as USDA's. An unknown or withheld value is `unavailable` (the limited-data note).
 */
export function addedSugarProvenance(food: FoodRecord): AddedSugarProvenance {
  if (food.nutrients[ADDED_SUGAR] === null) return 'unavailable';
  const source = food.sources?.addedSugar;
  if (source === 'review') {
    const status = food.reviews?.addedSugar?.status;
    if (status === 'none') return 'reviewed-no-added-sugar';
    if (status === 'sweetener') return 'reviewed-sweetener';
    throw new NutritionInputError(`${food.id}.reviews.addedSugar`, 'a reviewed value needs its review record');
  }
  if (source === 'fped') return 'usda-fped';
  throw new NutritionInputError(`${food.id}.sources.addedSugar`, 'an added-sugar value needs a known source');
}

/**
 * A bundled database food. Values are per 100 g; the item holds them per gram. Withheld values are
 * already null in `nutrients` and the `audit` field is never read, so they stay unknown.
 */
export function databaseFood(food: FoodRecord, personalUnits: readonly PersonalUnit[] = []): LoggableItem {
  checkNutrients(`${food.id}.nutrients`, food.nutrients);
  checkUnits(`${food.id}.personalUnits`, personalUnits);
  const measures: Measure[] = food.portions.map((p, i) => {
    requirePositive(`${food.id}.portions[${i}].grams`, p.grams, LIMITS.grams);
    return Object.freeze({ label: p.label, grams: p.grams, basis: 'database-measure' as const });
  });
  return Object.freeze({
    kind: 'database-food',
    id: food.id,
    name: food.alias?.displayName ?? food.name,
    perGram: scaleNutrition(nutritionFromValues(food.nutrients, food.estimated ?? []), 1 / 100),
    perServing: null,
    serving: null,
    measures: Object.freeze(measures),
    personalUnits: Object.freeze([...personalUnits]),
    addedSugarProvenance: addedSugarProvenance(food),
  });
}

/**
 * A custom food. It logs by servings; grams, label measures and personal units are offered only when
 * the serving has a gram weight ("logs by servings only until a gram weight is added").
 */
export function customFood(food: CustomFood): LoggableItem {
  requireText('name', food.name);
  requireText('serving.label', food.serving?.label);
  const grams = food.serving.grams === null ? null : requirePositive('serving.grams', food.serving.grams, LIMITS.grams);
  checkNutrients('nutrients', food.nutrients);
  const labelMeasures = food.labelMeasures ?? [];
  const personalUnits = food.personalUnits ?? [];
  checkUnits('labelMeasures', labelMeasures);
  checkUnits('personalUnits', personalUnits);
  if (grams === null && (labelMeasures.length > 0 || personalUnits.length > 0)) {
    throw new NutritionInputError('serving.grams', 'label measures and personal units need the serving’s gram weight');
  }
  const perServing = nutritionFromValues(food.nutrients, food.estimated ?? []);
  return Object.freeze({
    kind: 'custom-food',
    id: food.id,
    name: food.name,
    perGram: grams === null ? null : scaleNutrition(perServing, 1 / grams),
    perServing,
    serving: Object.freeze({ label: food.serving.label, grams }),
    measures: Object.freeze(labelMeasures.map((m) => Object.freeze({ label: m.label, grams: m.grams, basis: 'label-measure' as const }))),
    personalUnits: Object.freeze([...personalUnits]),
    addedSugarProvenance: food.nutrients[ADDED_SUGAR] === null ? 'unavailable' : 'label',
  });
}
