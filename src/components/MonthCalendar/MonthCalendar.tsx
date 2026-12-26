// Month Calendar (code-only, from the design-system candidates): a Monday-first grid of Day Cells for
// the date picker and the Progress month view. Future days are disabled: nothing is logged ahead.
import type { KeyboardEvent } from "react";
import { cx } from "../shared/cx.ts";
import { DayCell } from "../DayCell/DayCell.tsx";
import styles from "./MonthCalendar.module.css";

export interface CalendarDay {
  /** YYYY-MM-DD */
  date: string;
  /** "16" */
  label: string;
  /** "Wednesday 16 December" */
  fullDate: string;
  logged: boolean;
  future: boolean;
}

export interface MonthCalendarProps {
  /** Accessible name of the grid, e.g. "December 2026". */
  label: string;
  /** The days of the month, in order. */
  days: readonly CalendarDay[];
  /** Monday = 0 … Sunday = 6, for the first day. */
  firstWeekday: number;
  selected?: string;
  /** Marks today's date (date picker). */
  today?: string;
  /** Makes each day a button (date picker). Without it the grid only shows Logged and No entries. */
  onSelect?: (date: string) => void;
}

const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"];
const WEEKDAY_NAMES = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

const STEPS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

/** Arrow keys move between the days of the month that can be chosen. Tab still reaches every day. */
function moveByArrows(e: KeyboardEvent<HTMLElement>) {
  const step = STEPS[e.key];
  if (!step) return;
  const days = [...e.currentTarget.querySelectorAll("button")];
  const at = days.indexOf(document.activeElement as HTMLButtonElement);
  if (at < 0) return;
  e.preventDefault();
  const to = days[at + step];
  if (to && !to.disabled) to.focus();
}

export function MonthCalendar({
  label,
  days,
  firstWeekday,
  selected,
  today,
  onSelect,
}: MonthCalendarProps) {
  return (
    <div className={styles.calendar} role="group" aria-label={label}>
      <div className={styles.weekdays} aria-hidden="true">
        {WEEKDAYS.map((d, i) => (
          <span key={i} className={styles.weekday} title={WEEKDAY_NAMES[i]}>
            {d}
          </span>
        ))}
      </div>
      <div className={cx(styles.grid, onSelect && styles.picker)} onKeyDown={onSelect ? moveByArrows : undefined}>
        {Array.from({ length: firstWeekday }, (_, i) => (
          <span key={`pad-${i}`} aria-hidden="true" />
        ))}
        {days.map((d) =>
          // Shown as a record (Progress), the month ends today: days still to come are left blank, since
          // they are neither Logged nor No entries. The date picker shows them, disabled.
          d.future && !onSelect ? (
            <span key={d.date} aria-hidden="true" />
          ) : (
            <DayCell
              key={d.date}
              day=""
              date={d.label}
              fullDate={d.fullDate}
              state={d.logged ? "logged" : "not-logged"}
              future={d.future}
              selected={selected === d.date}
              today={today === d.date}
              onSelect={onSelect ? () => onSelect(d.date) : undefined}
            />
          ),
        )}
      </div>
    </div>
  );
}
