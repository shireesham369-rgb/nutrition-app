// Local calendar dates (spec rule 7). An entry's date is the device's local date when logged, stored
// as a YYYY-MM-DD key. It is never re-derived from a timestamp, so it does not shift with time zones or
// daylight saving. The clock is always passed in.
import { NutritionInputError } from './validate.ts';

const KEY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** The device's local calendar date of a moment, as YYYY-MM-DD. */
export function localDateKey(moment: Date): string {
  if (!(moment instanceof Date) || Number.isNaN(moment.getTime())) throw new NutritionInputError('moment', 'must be a valid date');
  const y = moment.getFullYear();
  const m = moment.getMonth() + 1;
  const d = moment.getDate();
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** True for a real calendar date written as YYYY-MM-DD (so 2026-02-30 is false). */
export function isValidDateKey(key: unknown): key is string {
  if (typeof key !== 'string') return false;
  const m = KEY.exec(key);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const t = new Date(Date.UTC(2000, mo - 1, d));
  t.setUTCFullYear(y);
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d;
}

/** True when the date is after today's local date. */
export function isFutureDate(key: string, now: Date): boolean {
  if (!isValidDateKey(key)) throw new NutritionInputError('date', 'must be a calendar date as YYYY-MM-DD');
  return key > localDateKey(now);
}

/** Entries can be logged on or moved to today or any past date, never a future date. */
export function assertLoggableDate(key: string, now: Date): string {
  if (isFutureDate(key, now)) throw new NutritionInputError('date', 'cannot be in the future');
  return key;
}

/** The date `days` later (or earlier, if negative), by calendar day. Unaffected by daylight saving. */
export function addDays(key: string, days: number): string {
  if (!isValidDateKey(key)) throw new NutritionInputError('date', 'must be a calendar date as YYYY-MM-DD');
  if (!Number.isInteger(days)) throw new NutritionInputError('days', 'must be a whole number');
  const [y, m, d] = key.split('-').map(Number);
  const t = new Date(Date.UTC(2000, m - 1, d));
  t.setUTCFullYear(y);
  t.setUTCDate(t.getUTCDate() + days);
  return `${String(t.getUTCFullYear()).padStart(4, '0')}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`;
}
