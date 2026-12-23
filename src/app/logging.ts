// Logging: turn a chosen item and amount into a snapshot and write it as one action. Each tap makes one
// action id (spec "Duplicates"); a retry of the same tap reuses it. Items always resolve at their
// current version (spec snapshot rule).
import { createSnapshot } from '../nutrition/snapshot.ts';
import { itemNutrition, resolveAmount, type AmountInput, type LoggableItem, type ResolvedAmount } from '../nutrition/amount.ts';
import type { Nutrition } from '../nutrition/index.ts';
import { ingredientsMissingData } from './nutrients.ts';
import { addEntries, resolveFoodKey, type AddResult, type Catalog, type EntryOrigin, type EntryRecord, type MealSlot, type NewEntryItem, type NutritionDb, type Resolved, type WriteContext } from '../storage/index.ts';

export interface Tap {
  actionId: string;
  createdAt: string;
}

/** Made once when the person taps; passed unchanged to every retry of that tap. */
export function newTap(now: Date): Tap {
  return { actionId: crypto.randomUUID(), createdAt: now.toISOString() };
}

export type ResolvedOk = Extract<Resolved, { ok: true }>;

/** The snapshot an item takes for an amount, with its source details, recipe disclosures and saved meal. */
export function entryItem(resolved: ResolvedOk, amount: ResolvedAmount, origin?: EntryOrigin): NewEntryItem {
  const r = resolved.recipe;
  const missing = r ? ingredientsMissingData(r) : [];
  return {
    amount,
    snapshot: createSnapshot(
      resolved.item,
      amount,
      { ...(resolved.datasetRelease ? { datasetRelease: resolved.datasetRelease } : {}), ...(resolved.version ? { version: resolved.version } : {}) },
      r ? { ...(missing.length ? { missingIngredients: missing } : {}), ...(r.substitutions.length ? { substitutions: r.substitutions } : {}) } : {},
    ),
    ...(origin ? { origin } : {}),
  };
}

export async function logItems(db: NutritionDb, ctx: WriteContext, tap: Tap, meal: MealSlot, date: string, items: NewEntryItem[]): Promise<AddResult> {
  return addEntries(db, ctx, { ...tap, date, meal, items });
}

/**
 * Quick add: the food at its last logged portion, from the item's current version. Returns null when
 * that portion can no longer be used (the source was removed, or its unit no longer exists): then the
 * row has no +, and tapping it opens portion selection.
 */
export function quickAddPortion(last: EntryRecord, catalog: Catalog): { resolved: ResolvedOk; amount: ResolvedAmount } | null {
  const resolved = resolveFoodKey(last.foodKey, catalog);
  if (!resolved.ok) return null;
  try {
    const input: AmountInput = { quantity: last.amount.quantity, unit: last.amount.unit };
    return { resolved, amount: resolveAmount(resolved.item, input) };
  } catch {
    return null;
  }
}

/** Nutrition of an item for an amount, or null when the amount does not apply. */
export function portionNutrition(item: LoggableItem, amount: ResolvedAmount): Nutrition | null {
  try {
    return itemNutrition(item, amount);
  } catch {
    return null;
  }
}
