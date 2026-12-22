// Picker sheets for meal, date and unit. Each opens over the current screen in a Bottom Sheet and
// applies the choice at once: no confirmation step.
import { useId, useState } from 'react';
import { BottomSheet, MonthCalendar, OptionRow, RangeNavigation, type CalendarDay } from '../../components/index.ts';
import { entriesInRange, type MealSlot } from '../../storage/index.ts';
import { useAppData } from '../../app/AppData.tsx';
import { addMonths, datesBetween, monthBounds, monthLabel, spokenDate, weekdayIndex } from '../../app/dates.ts';
import { mealIds, mealName } from '../../app/meals.ts';
import { useLiveQuery } from '../../app/useLiveQuery.ts';
import type { UnitOption } from '../../app/units.ts';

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

export function DatePickerSheet({ open, value, onChoose, onClose }: { open: boolean; value: string; onChoose: (d: string) => void; onClose: () => void }) {
  const { today } = useAppData();
  const [month, setMonth] = useState(value);
  const { days, firstWeekday } = useMonthDays(month);
  return (
    <BottomSheet open={open} onClose={onClose} title="Date">
      <RangeNavigation
        unit="month"
        label={monthLabel(month)}
        onPrevious={() => setMonth(addMonths(month, -1))}
        onNext={() => setMonth(addMonths(month, 1))}
        nextDisabled={month.slice(0, 7) >= today.slice(0, 7)}
      />
      <MonthCalendar
        label={monthLabel(month)}
        days={days}
        firstWeekday={firstWeekday}
        selected={value}
        onSelect={(d) => {
          onChoose(d);
          onClose();
        }}
      />
    </BottomSheet>
  );
}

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
