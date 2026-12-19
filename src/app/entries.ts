// Entries as screens show them: their nutrition (from their own snapshot), their amount in words and
// grouping by meal. Totals always come from the nutrition engine.
import { entryNutrition, mealTotal, dayTotal, type Nutrition } from '../nutrition/index.ts';
import type { ResolvedAmount } from '../nutrition/amount.ts';
import { MEAL_SLOTS, type EntryRecord, type MealSlot } from '../storage/index.ts';

export function nutritionOf(entry: EntryRecord): Nutrition {
  return entryNutrition(entry.snapshot, entry.amount);
}

export const asEntryNutrition = (e: EntryRecord) => ({ date: e.date, meal: e.meal, nutrition: nutritionOf(e) });

const QTY = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const GRAMS = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

/** Removes a leading "1 " from a USDA measure label ("1 cup, chopped" → "cup, chopped"). */
export function unitWord(label: string): string {
  return label.replace(/^1\s+/, '');
}

/**
 * An amount in words, as on the Figma rows: "150 g", "1 cup (195 g)", "2 servings", "1 bowl".
 * Grams are shown in brackets only when the unit is not grams and the weight is known.
 */
export function amountText(amount: ResolvedAmount): string {
  const q = QTY.format(amount.quantity);
  if (amount.unit.kind === 'grams') return `${q} g`;
  const label = amount.unitLabel || 'serving';
  // USDA measures such as "3 oz" or "0.5 cup" already hold their own number.
  const numbered = /^\d/.test(label) && !/^1\s/.test(label);
  const head = numbered ? (amount.quantity === 1 ? label : `${q} × ${label}`) : `${q} ${unitWord(label)}`;
  return amount.grams === null ? head : `${head} (${GRAMS.format(amount.grams)} g)`;
}

/** The amount text with the estimated marker words, for rows ("1 bowl · estimated portion"). */
export function isEstimated(entry: EntryRecord): boolean {
  return entry.amount.estimated;
}

export function byMeal(entries: readonly EntryRecord[]): Record<MealSlot, EntryRecord[]> {
  const out = Object.fromEntries(MEAL_SLOTS.map((m) => [m, [] as EntryRecord[]])) as Record<MealSlot, EntryRecord[]>;
  for (const e of entries) out[e.meal].push(e);
  return out;
}

export function mealNutrition(entries: readonly EntryRecord[], date: string, meal: MealSlot) {
  return mealTotal(entries.map(asEntryNutrition), date, meal);
}

export function dayNutrition(entries: readonly EntryRecord[], date: string) {
  return dayTotal(entries.map(asEntryNutrition), date);
}

/** Initial for a food without an image (spec: foods without images use initials). */
export function initialOf(name: string): string {
  return (name.trim()[0] ?? '?').toUpperCase();
}
