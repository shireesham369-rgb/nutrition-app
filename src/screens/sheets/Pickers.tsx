// Picker sheets for meal, date and unit. Each opens over the current screen in a Bottom Sheet and
// applies the choice at once: no confirmation step.
import { useEffect, useId, useRef, useState, type RefObject } from 'react';
import { BottomSheet, Button, MonthCalendar, OptionRow, Popover, RangeNavigation, type CalendarDay } from '../../components/index.ts';
import { entriesInRange, type MealSlot } from '../../storage/index.ts';
import { useAppData } from '../../app/AppData.tsx';
import { addMonths, datesBetween, monthBounds, monthLabel, spokenDate, weekdayIndex } from '../../app/dates.ts';
import { mealIds, mealName } from '../../app/meals.ts';
import { useLiveQuery } from '../../app/useLiveQuery.ts';
import type { UnitOption } from '../../app/units.ts';
import styles from './sheets.module.css';

export function MealPickerSheet({ open, value, onChoose, onClose }: { open: boolean; value: MealSlot; onChoose: (m: MealSlot) => void; onClose: () => void }) {
  const { settings } = useAppData();
  const name = useId();
  return (
    <BottomSheet open={open} onClose={onClose} title="Meal">
      <div role="radiogroup" aria-label="Meal">
        {mealIds(settings).map((m) => (
          <OptionRow
            key={m}
            name={name}
            label={mealName(settings, m)}
            selected={m === value}
            onSelect={() => {
              onChoose(m);
              onClose();
            }}
          />
        ))}
      </div>
    </BottomSheet>
  );
}

/** Calendar days of a month with their Logged state; future days disabled. */
export function useMonthDays(month: string): { days: CalendarDay[]; firstWeekday: number } {
  const { db, today } = useAppData();
  const { from, to } = monthBounds(month);
  const entries = useLiveQuery(() => entriesInRange(db, from, to), [db, from, to]);
  const logged = new Set(entries.status === 'ready' ? entries.value.map((e) => e.date) : []);
  return {
    firstWeekday: weekdayIndex(from),
    days: datesBetween(from, to).map((d) => ({ date: d, label: String(Number(d.slice(8))), fullDate: spokenDate(d), logged: logged.has(d), future: d > today })),
  };
}

interface DatePickerProps {
  value: string;
  onChoose: (d: string) => void;
  onClose: () => void;
}

/** The month with its arrows. Choosing a day applies it at once. */
function DatePicker({ value, onChoose, onClose, month, setMonth, dayView }: DatePickerProps & { month: string; setMonth: (m: string) => void; dayView?: boolean }) {
  const { today } = useAppData();
  const { days, firstWeekday } = useMonthDays(month);
  const root = useRef<HTMLDivElement>(null);
  const choose = (d: string) => {
    onChoose(d);
    onClose();
  };
  const lastMonth = month.slice(0, 7) >= today.slice(0, 7);
  // "Next month" switches off at the current month. Keyboard focus moves on instead of getting lost.
  useEffect(() => {
    if (lastMonth && (document.activeElement === document.body || (document.activeElement as HTMLButtonElement | null)?.disabled)) root.current?.querySelector('button')?.focus({ preventScroll: true });
  }, [lastMonth]);
  return (
    <div ref={root} className={dayView ? styles.dayPicker : undefined}>
      <RangeNavigation unit="month" label={monthLabel(month)} onPrevious={() => setMonth(addMonths(month, -1))} onNext={() => setMonth(addMonths(month, 1))} nextDisabled={lastMonth} />
      <MonthCalendar label={monthLabel(month)} days={days} firstWeekday={firstWeekday} selected={value} today={dayView ? today : undefined} onSelect={choose} />
      {dayView && value !== today && <Button styleVariant="tertiary" label="Go to today" className={styles.goToToday} onClick={() => choose(today)} />}
    </div>
  );
}

export function DatePickerSheet({ open, value, onChoose, onClose, dayView }: DatePickerProps & { open: boolean; dayView?: boolean }) {
  const [month, setMonth] = useState(value);
  return (
    <BottomSheet open={open} onClose={onClose} title="Date">
      <DatePicker {...{ value, onChoose, onClose, month, setMonth, dayView }} />
    </BottomSheet>
  );
}

/**
 * Today's calendar (26 Dec 2026): right below the date, over the page, with today marked and a way back to it.
 * On small screens or with large text, where it does not fit well, it is a Bottom Sheet.
 */
export function DatePickerPopover({ anchor, ...picker }: DatePickerProps & { anchor: RefObject<HTMLElement | null> }) {
  const [month, setMonth] = useState(picker.value);
  const [sheet, setSheet] = useState(false);
  if (sheet) return <DatePickerSheet open dayView {...picker} />;
  const close = () => {
    anchor.current?.focus({ preventScroll: true });
    picker.onClose();
  };
  const { from, to } = monthBounds(month);
  const weeks = Math.ceil((weekdayIndex(from) + datesBetween(from, to).length) / 7);
  return (
    <Popover label="Choose a date" anchor={anchor} initialFocus="[aria-pressed='true']" onClose={picker.onClose} onNoRoom={() => setSheet(true)} growth={(6 - weeks) * WEEK_HEIGHT}>
      <DatePicker {...picker} onClose={close} month={month} setMonth={setMonth} dayView />
    </Popover>
  );
}

/** One row of 44 px days: a month can have up to six. */
const WEEK_HEIGHT = 44;

export function UnitPickerSheet({ open, options, value, onChoose, onClose }: { open: boolean; options: readonly UnitOption[]; value: string; onChoose: (key: string) => void; onClose: () => void }) {
  const name = useId();
  return (
    <BottomSheet open={open} onClose={onClose} title="Unit">
      <div role="radiogroup" aria-label="Unit">
        {options.map((o) => (
          <OptionRow
            key={o.key}
            name={name}
            label={o.label}
            detail={o.detail}
            selected={o.key === value}
            onSelect={() => {
              onChoose(o.key);
              onClose();
            }}
          />
        ))}
      </div>
    </BottomSheet>
  );
}
