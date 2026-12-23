// The nutrition snapshot an entry stores (spec rule 5). It holds the nutrients per gram or per serving
// at logging time, copied and frozen, so editing, archiving or deleting the source never changes it.
// Changing the entry's amount rescales the snapshot.
import { itemNutrition, type LoggableItem, type ResolvedAmount } from './amount.ts';
import { compactNutrition, expandNutrition, type CompactNutrition } from './compactNutrition.ts';
import { markNutritionEstimated, scaleNutrition, type Nutrition } from './nutrientValue.ts';
import { NutritionInputError } from './validate.ts';

/** Where the snapshot's values came from (technical plan, section 5). */
export interface SnapshotSource {
  readonly kind: LoggableItem['kind'];
  readonly id: string;
  readonly name: string;
  /** USDA dataset release for database foods, such as "2018-04". */
  readonly datasetRelease?: string;
  /** The My Menu item's version when it was logged. */
  readonly version?: number;
}

export interface NutritionSnapshot {
  readonly per: 'gram' | 'serving';
  /** Nutrients for 1 g or 1 serving, at full precision, in the compact stored form. Read with `snapshotNutrition`. */
  readonly nutrients: CompactNutrition;
  /** Grams of one serving when known (per-serving snapshots only). */
  readonly servingGrams: number | null;
  readonly source: SnapshotSource;
  /** Where the added-sugar value came from at logging time (a reviewed zero is never shown as USDA's). */
  readonly addedSugarProvenance: LoggableItem['addedSugarProvenance'];
  /** Recipe disclosures kept with the entry. */
  readonly missingIngredients?: readonly string[];
  readonly substitutions?: readonly { readonly name: string; readonly note: string }[];
}

/** A snapshot's nutrients for 1 g or 1 serving. A nutrient that was not recorded is unknown. */
export function snapshotNutrition(snapshot: Pick<NutritionSnapshot, 'nutrients'>): Nutrition {
  return expandNutrition(snapshot.nutrients);
}

/** Takes the snapshot for an entry of `item` logged with `amount`. */
export function createSnapshot(
  item: LoggableItem,
  amount: ResolvedAmount,
  source: Omit<SnapshotSource, 'kind' | 'id' | 'name'> = {},
  disclosures: Pick<NutritionSnapshot, 'missingIngredients' | 'substitutions'> = {},
): NutritionSnapshot {
  // Check that the amount works for this item before storing anything.
  itemNutrition(item, amount);
  const perServing = amount.basis === 'serving';
  const base = perServing ? item.perServing! : item.perGram!;
  return Object.freeze({
    per: perServing ? 'serving' : 'gram',
    nutrients: compactNutrition(base),
    servingGrams: perServing ? (item.serving?.grams ?? null) : null,
    source: Object.freeze({ ...source, kind: item.kind, id: item.id, name: item.name }),
    addedSugarProvenance: item.addedSugarProvenance,
    ...(disclosures.missingIngredients ? { missingIngredients: Object.freeze([...disclosures.missingIngredients]) } : {}),
    ...(disclosures.substitutions
      ? { substitutions: Object.freeze(disclosures.substitutions.map((s) => Object.freeze({ ...s }))) }
      : {}),
  });
}

/** An entry's nutrients: its snapshot scaled to its amount. The amount's own Estimated marker carries over. */
export function entryNutrition(snapshot: NutritionSnapshot, amount: ResolvedAmount): Nutrition {
  let factor: number;
  if (snapshot.per === 'gram') {
    if (amount.grams === null) throw new NutritionInputError('amount', 'this entry is recorded per gram and needs a gram amount');
    factor = amount.grams;
  } else if (amount.servings !== null) {
    factor = amount.servings;
  } else if (amount.grams !== null && snapshot.servingGrams !== null) {
    factor = amount.grams / snapshot.servingGrams;
  } else {
    throw new NutritionInputError('amount', 'this entry is recorded per serving and needs servings, or grams with a serving weight');
  }
  const result = scaleNutrition(snapshotNutrition(snapshot), factor);
  return amount.estimated ? markNutritionEstimated(result) : result;
}
