// Meal slots with the person's own names, and the default meal by time of day (spec U2).
import { MEAL_SLOTS, type MealSlot, type SettingsRecord } from '../storage/index.ts';

export const isMealSlot = (v: unknown): v is MealSlot => typeof v === 'string' && (MEAL_SLOTS as readonly string[]).includes(v);

/** The person's name for a slot ("Breakfast" unless they renamed it). */
export function mealName(settings: Pick<SettingsRecord, 'mealSlots'>, slot: MealSlot): string {
  return settings.mealSlots.find((s) => s.id === slot)?.name ?? slot;
}

/**
 * Times used when the person has not set a time for a slot. These are only a starting point for the
 * meal picker; the person can change the meal before adding anything.
 */
const DEFAULT_TIMES: Record<MealSlot, string> = { breakfast: '05:00', lunch: '11:00', snacks: '15:00', dinner: '17:30' };
const LATE_SNACK_FROM = '21:30';

function minutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

/** The slot whose start time (the person's own, else the default) is the latest one not after now. */
export function mealForTime(settings: Pick<SettingsRecord, 'mealSlots'>, now: Date): MealSlot {
  const t = now.getHours() * 60 + now.getMinutes();
  const usesDefaults = settings.mealSlots.every((s) => s.time === null);
  if (usesDefaults && (t >= minutes(LATE_SNACK_FROM) || t < minutes(DEFAULT_TIMES.breakfast))) return 'snacks';
  const starts = MEAL_SLOTS.map((slot) => ({ slot, at: minutes(settings.mealSlots.find((s) => s.id === slot)?.time ?? DEFAULT_TIMES[slot]) })).sort(
    (a, b) => a.at - b.at,
  );
  let chosen = starts[starts.length - 1].slot; // before the first start: the last meal of the day before
  for (const s of starts) if (s.at <= t) chosen = s.slot;
  return chosen;
}
