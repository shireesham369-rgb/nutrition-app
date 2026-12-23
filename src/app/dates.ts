// Date words as on the Figma screens: "Wed, 16 December", "Today, 16 Dec", "Thu 10 – Wed 16 December".
// Dates are YYYY-MM-DD keys (local calendar days); they are turned into words here only.
import { addDays, isValidDateKey } from '../nutrition/index.ts';

function toDate(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  const t = new Date(2000, m - 1, d, 12);
  t.setFullYear(y);
  return t;
}

const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', o);
const WEEKDAY = fmt({ weekday: 'short' });
const WEEKDAY_LONG = fmt({ weekday: 'long' });
const DAY_MONTH = fmt({ day: 'numeric', month: 'long' });
const DAY_MONTH_SHORT = fmt({ day: 'numeric', month: 'short' });
const MONTH_YEAR = fmt({ month: 'long', year: 'numeric' });
const MONTH = fmt({ month: 'long' });

export const weekday = (key: string) => WEEKDAY.format(toDate(key));

/** "Wed, 16 December" (Home and Log headers). */
export function longDate(key: string): string {
  return `${WEEKDAY.format(toDate(key))}, ${DAY_MONTH.format(toDate(key))}`;
}

/** "Wed, 16 December 2026": longDate with the year, where dates can span years (the restore confirmation). */
export function longDateWithYear(key: string): string {
  return `${longDate(key)} ${toDate(key).getFullYear()}`;
}

/** "Sat, 28 November 2026 to Tue, 1 December 2026", or the one date when both are the same day. */
export function dateSpan(from: string, to: string): string {
  return from === to ? longDateWithYear(from) : `${longDateWithYear(from)} to ${longDateWithYear(to)}`;
}

/** "Wednesday 16 December", for screen readers. */
export function spokenDate(key: string): string {
  return `${WEEKDAY_LONG.format(toDate(key))} ${DAY_MONTH.format(toDate(key))}`;
}

/** "Today, 16 Dec", "Yesterday, 15 Dec" or "Mon, 14 Dec" (date pills). */
export function pillDate(key: string, today: string): string {
  const short = DAY_MONTH_SHORT.format(toDate(key));
  if (key === today) return `Today, ${short}`;
  if (key === addDays(today, -1)) return `Yesterday, ${short}`;
  return `${WEEKDAY.format(toDate(key))}, ${short}`;
}

/** "Today" or "Wed, 16 Dec": the day words before "after adding". */
export function dayWords(key: string, today: string): string {
  return key === today ? 'Today' : `${WEEKDAY.format(toDate(key))}, ${DAY_MONTH_SHORT.format(toDate(key))}`;
}

/** "Thu 10 – Wed 16 December", or "Mon 28 December – Sun 3 January" across months. */
export function rangeLabel(from: string, to: string): string {
  const a = toDate(from);
  const b = toDate(to);
  const sameMonth = a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear();
  const left = `${WEEKDAY.format(a)} ${a.getDate()}${sameMonth ? '' : ` ${MONTH.format(a)}`}`;
  return `${left} – ${WEEKDAY.format(b)} ${b.getDate()} ${MONTH.format(b)}`;
}

/** "December 2026". */
export const monthLabel = (key: string) => MONTH_YEAR.format(toDate(key));

export function dayOfMonth(key: string): number {
  return Number(key.slice(8, 10));
}

/** Every date key from `from` to `to`, inclusive. */
export function datesBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

/** The first and last day of the month that holds `key`. */
export function monthBounds(key: string): { from: string; to: string } {
  const from = `${key.slice(0, 8)}01`;
  let to = from;
  while (isValidDateKey(addDays(to, 1)) && addDays(to, 1).slice(0, 7) === from.slice(0, 7)) to = addDays(to, 1);
  return { from, to };
}

/** Monday = 0 … Sunday = 6, for the month grid. */
export function weekdayIndex(key: string): number {
  return (toDate(key).getDay() + 6) % 7;
}

/** Shift a date by whole months, keeping the day within the target month. */
export function addMonths(key: string, months: number): string {
  const [y, m] = key.split('-').map(Number);
  const total = y * 12 + (m - 1) + months;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  const first = `${String(ny).padStart(4, '0')}-${String(nm).padStart(2, '0')}-01`;
  const { to } = monthBounds(first);
  const day = Math.min(Number(key.slice(8, 10)), dayOfMonth(to));
  return `${first.slice(0, 8)}${String(day).padStart(2, '0')}`;
}
