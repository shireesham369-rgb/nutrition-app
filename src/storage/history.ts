// History read from entries (nothing stored twice): last portion, Recent in [Meal], Recent, and the
// Repeat source (spec "History-based ordering" and "Repeat a previous meal").
import Dexie from 'dexie';
import { addDays } from '../nutrition/dates.ts';
import type { NutritionDb } from './db.ts';
import { entryOrder } from './entries.ts';
import type { EntryRecord, MealSlot } from './records.ts';

/** The most recent entry of a food: quick add logs at its portion. undefined = no previous portion. */
export async function lastEntryOf(db: NutritionDb, foodKey: string): Promise<EntryRecord | undefined> {
  return db.entries.where('[foodKey+createdAt]').between([foodKey, Dexie.minKey], [foodKey, Dexie.maxKey]).last();
}

export interface RecentFood {
  foodKey: string;
  count: number;
  lastUsedAt: string;
  latest: EntryRecord;
}

function summarise(entries: EntryRecord[]): RecentFood[] {
  const byFood = new Map<string, RecentFood>();
  for (const e of entries) {
    const r = byFood.get(e.foodKey);
    if (!r) byFood.set(e.foodKey, { foodKey: e.foodKey, count: 1, lastUsedAt: e.createdAt, latest: e });
    else {
      r.count++;
      if (e.createdAt > r.lastUsedAt) Object.assign(r, { lastUsedAt: e.createdAt, latest: e });
    }
  }
  return [...byFood.values()];
}

/** "Recent in [Meal]": foods logged in that meal in the 30 days ending `today`, by count, then latest use. */
export async function recentInMeal(db: NutritionDb, meal: MealSlot, today: string): Promise<RecentFood[]> {
  const entries = await db.entries.where('[meal+date]').between([meal, addDays(today, -29)], [meal, today], true, true).toArray();
  return summarise(entries).sort((a, b) => b.count - a.count || (a.lastUsedAt < b.lastUsedAt ? 1 : -1));
}

/** "Recent": other foods from the last 30 days, by latest use. */
export async function recentFoods(db: NutritionDb, today: string, exclude: ReadonlySet<string> = new Set()): Promise<RecentFood[]> {
  const entries = await db.entries.where('date').between(addDays(today, -29), today, true, true).toArray();
  return summarise(entries).filter((r) => !exclude.has(r.foodKey)).sort((a, b) => (a.lastUsedAt < b.lastUsedAt ? 1 : -1));
}

/**
 * The Repeat source: the most recent earlier meal in the same slot, strictly before `date`, so the
 * destination meal is never its own source. Returns its date and entries, or undefined.
 */
export async function repeatSource(db: NutritionDb, meal: MealSlot, date: string): Promise<{ date: string; entries: EntryRecord[] } | undefined> {
  const last = await db.entries.where('[meal+date]').between([meal, Dexie.minKey], [meal, date], true, false).last();
  if (!last) return undefined;
  const entries = await db.entries.where('[date+meal]').equals([last.date, meal]).toArray();
  return { date: last.date, entries: entries.sort(entryOrder) };
}
