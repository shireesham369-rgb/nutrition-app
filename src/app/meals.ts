// Meal categories with the person's own names, and the default meal by time of day (spec U2).
import type { IconName } from '../components/index.ts';
import { activeCategories, type EntryRecord, type MealSlot, type SettingsRecord } from '../storage/index.ts';

/** The built-in meals keep their icon when renamed. A meal the person added has a fork and knife. */
const ICONS: Readonly<Record<MealSlot, IconName | undefined>> = { breakfast: 'egg-fried', lunch: 'salad', dinner: 'soup', snacks: 'apple' };

export const mealIcon = (meal: MealSlot): IconName => ICONS[meal] ?? 'utensils';

type Categories = Pick<SettingsRecord, 'categories'>;

/** The person's name for a category ("Breakfast" unless they renamed it). */
export function mealName(settings: Categories, meal: MealSlot): string {
  return settings.categories.find((c) => c.id === meal)?.name ?? meal;
}

/** The categories food can be logged to, in the person's order. */
export function mealIds(settings: Categories): MealSlot[] {
  return activeCategories(settings.categories).map((c) => c.id);
}

/** The categories a day shows: the active ones, and any other that already holds entries that day. */
export function dayMealIds(settings: Categories, entries: readonly EntryRecord[]): MealSlot[] {
  const used = new Set(entries.map((e) => e.meal));
  return settings.categories.filter((c) => c.status === 'active' || used.has(c.id)).map((c) => c.id);
}

/**
 * Times used when the person has not set a time for a built-in category. These are only a starting point
 * for the meal picker; the person can change the meal before adding anything.
 */
const DEFAULT_TIMES: Readonly<Record<MealSlot, string | undefined>> = { breakfast: '05:00', lunch: '11:00', snacks: '15:00', dinner: '17:30' };
const LATE_SNACK_FROM = '21:30';
const EARLIEST = '05:00';

function minutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

/** The active category whose start time (the person's own, else the default) is the latest one not after now. */
export function mealForTime(settings: Categories, now: Date): MealSlot {
  const active = activeCategories(settings.categories);
  const t = now.getHours() * 60 + now.getMinutes();
  const usesDefaults = active.every((c) => c.time === null);
  if (usesDefaults && active.some((c) => c.id === 'snacks') && (t >= minutes(LATE_SNACK_FROM) || t < minutes(EARLIEST))) return 'snacks';
  // A category the person added has no start time until they set one, so it is never picked by time.
  const starts = active
    .flatMap((c) => {
      const time = c.time ?? DEFAULT_TIMES[c.id];
      return time ? [{ meal: c.id, at: minutes(time) }] : [];
    })
    .sort((a, b) => a.at - b.at);
  if (!starts.length) return active[0].id;
  let chosen = starts[starts.length - 1].meal; // before the first start: the last meal of the day before
  for (const s of starts) if (s.at <= t) chosen = s.meal;
  return chosen;
}
