// Meal and day totals, summed from entries at full precision (rounded only for display).
import { sumNutrition, type Nutrition } from './nutrientValue.ts';
import { isValidDateKey } from './dates.ts';
import { NutritionInputError } from './validate.ts';

/** What a total needs from an entry: its local date, its meal and its nutrients (from its snapshot). */
export interface EntryNutrition {
  readonly date: string;
  readonly meal: string;
  readonly nutrition: Nutrition;
}

export interface Total {
  readonly entryCount: number;
  /** null when there are no entries: "No entries" is not a total of 0. */
  readonly nutrition: Nutrition | null;
}

export interface DayTotal extends Total {
  readonly date: string;
  /** Days are only "Logged" or "No entries"; completion is never inferred. */
  readonly state: 'logged' | 'no-entries';
}

/** Total of any group of entries. Each entry is one item in the missing-data count. */
export function totalOf(entries: readonly EntryNutrition[]): Total {
  return Object.freeze({
    entryCount: entries.length,
    nutrition: entries.length === 0 ? null : sumNutrition(entries.map((e) => e.nutrition)),
  });
}

/** The total of one meal on one date. */
export function mealTotal(entries: readonly EntryNutrition[], date: string, meal: string): Total {
  checkDate(date);
  return totalOf(entries.filter((e) => e.date === date && e.meal === meal));
}

/** The total of one date: every entry of that date, summed directly (not from rounded meal totals). */
export function dayTotal(entries: readonly EntryNutrition[], date: string): DayTotal {
  checkDate(date);
  const t = totalOf(entries.filter((e) => e.date === date));
  return Object.freeze({ ...t, date, state: t.entryCount > 0 ? 'logged' : 'no-entries' });
}

/** Day totals for each of the given dates, including days with no entries. */
export function dayTotals(entries: readonly EntryNutrition[], dates: readonly string[]): DayTotal[] {
  return dates.map((d) => dayTotal(entries, d));
}

function checkDate(date: string) {
  if (!isValidDateKey(date)) throw new NutritionInputError('date', 'must be a calendar date as YYYY-MM-DD');
}
