// Saved meal review (flow C): each item with its amount, adjust or remove, then Add. Changes apply to
// this log only, and the meal can be logged under any meal whatever its tags. Each item becomes its
// own entry, from its current version.
import { useMemo, useState } from 'react';
import { ActionBar, BottomSheet, IconButton, PortionStepper, SelectPill } from '../../components/index.ts';
import { resolveAmount, type ResolvedAmount } from '../../nutrition/amount.ts';
import { entriesForMeal, resolveMeal, type Catalog, type MealSlot, type MenuItemRecord } from '../../storage/index.ts';
import { useAppData } from '../../app/AppData.tsx';
import { pillDate } from '../../app/dates.ts';
import { amountText } from '../../app/entries.ts';
import { entryItem, type ResolvedOk } from '../../app/logging.ts';
import { mealForTime, mealName } from '../../app/meals.ts';
import { useLiveQuery } from '../../app/useLiveQuery.ts';
import { useLogAction } from '../../app/useLogAction.ts';
import shared from '../screens.module.css';
import styles from './sheets.module.css';
import { DatePickerSheet, MealPickerSheet } from './Pickers.tsx';

type Session = { meal: MealSlot; date: string; id?: string | null };

export function SavedMealReviewSheet({ meal, catalog, session, onClose }: { meal: MenuItemRecord | null; catalog: Catalog; session?: Session; onClose: () => void }) {
  return meal ? <Review key={`${meal.id}:${meal.version}`} meal={meal} catalog={catalog} session={session} onClose={onClose} /> : null;
}

interface Line {
  ref: string;
  resolved: ResolvedOk;
  quantity: number;
  unit: ResolvedAmount['unit'];
}

function Review({ meal, catalog, session, onClose }: { meal: MenuItemRecord; catalog: Catalog; session?: Session; onClose: () => void }) {
  const { db, settings, today, now } = useAppData();
  const { log, isPending } = useLogAction();
  const initial = useMemo(() => resolveMeal(meal, catalog), [meal, catalog]);
  const [lines, setLines] = useState<Line[]>(() =>
    initial.flatMap((it) => (it.resolved.ok ? [{ ref: it.ref, resolved: it.resolved, quantity: it.amount.quantity, unit: it.amount.unit }] : [])),
  );
  const unavailable = initial.filter((it) => !it.resolved.ok);
  const [slot, setSlot] = useState<MealSlot>(session?.meal ?? mealForTime(settings, now()));
  const [date, setDate] = useState(session?.date ?? today);
  const [picker, setPicker] = useState<'meal' | 'date' | null>(null);
  const [removed, setRemoved] = useState<string[]>([]);

  const amounts = lines.map((l) => {
    try {
      return resolveAmount(l.resolved.item, { quantity: l.quantity, unit: l.unit });
    } catch {
      return null;
    }
  });

  // Foods already in the destination meal: when it holds every food of this meal, the action reads Add again.
  const destination = useLiveQuery(() => entriesForMeal(db, date, slot), [db, date, slot]);
  const logged = new Set(destination.status === 'ready' ? destination.value.map((e) => e.foodKey) : []);
  const already = lines.length > 0 && lines.every((l) => logged.has(l.ref));
  const valid = lines.flatMap((l, i) => (amounts[i] ? [{ line: l, amount: amounts[i]! }] : []));
  const invalid = lines.filter((_, i) => !amounts[i]);
  const key = `saved-meal:${meal.id}`;

  const add = async () => {
    if (valid.length === 0) return;
    const items = valid.map((v) => entryItem(v.line.resolved, v.amount, { kind: 'saved-meal', id: meal.id, name: meal.name }));
    // Each item becomes its own entry, in the saved meal's order (M6-1).
    const result = await log({
      key,
      meal: slot,
      date,
      items,
      message: `Added ${meal.name} to ${mealName(settings, slot)} · ${items.length} ${items.length === 1 ? 'food' : 'foods'}`,
      undoneMessage: `Removed ${meal.name} (${items.length} ${items.length === 1 ? 'food' : 'foods'})`,
      sessionId: session?.id,
      closesAfter: true,
    });
    if (result) onClose();
  };

  const excluded = [
    ...unavailable.map((u) => `${catalog.foods.get(u.ref)?.name ?? catalog.menu.get(u.ref)?.name ?? 'A saved food'} (${u.resolved.ok ? '' : u.resolved.reason.replace(/\.$/, '').toLowerCase()})`),
    ...invalid.map((l) => `${l.resolved.item.name} (this amount no longer applies)`),
  ];
  const summary = [
    already ? `Already logged in ${mealName(settings, slot)}.` : null,
    excluded.length ? `Not included: ${excluded.join('; ')}.` : null,
    removed.length ? `Removed from this log: ${removed.join(', ')}.` : null,
    valid.length === 0 ? 'Nothing to add: no food in this meal can be logged.' : null,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <BottomSheet
      open
      onClose={onClose}
      title={meal.name}
      footer={
        <ActionBar
          summary={summary || 'Changes apply to this log only. The saved meal stays as it is.'}
          action={{ label: already ? `Add again to ${mealName(settings, slot)}` : `Add to ${mealName(settings, slot)}`, onClick: () => void add(), busy: isPending(key), disabled: valid.length === 0 }}
        />
      }
    >
      <div className={shared.stack}>
        <div className={shared.row}>
          <div className={shared.pillField}>
            <p className={shared.fieldLabel}>Meal</p>
            <SelectPill name="Meal" label={mealName(settings, slot)} open={picker === 'meal'} onClick={() => setPicker('meal')} />
          </div>
          <div className={shared.pillField}>
            <p className={shared.fieldLabel}>Date</p>
            <SelectPill name="Date" icon="calendar" label={pillDate(date, today)} open={picker === 'date'} onClick={() => setPicker('date')} />
          </div>
        </div>
        <ul className={shared.list} aria-label="Foods in this meal">
          {lines.map((l, i) => (
            <li key={`${l.ref}-${i}`} className={styles.line}>
              <div className={styles.lineText}>
                <p className={styles.lineName}>{l.resolved.item.name}</p>
                <p className={shared.caption}>{amounts[i] ? amountText(amounts[i]!) : 'This amount no longer applies'}</p>
              </div>
              <PortionStepper value={l.quantity} onChange={(q) => setLines(lines.map((x, j) => (j === i ? { ...x, quantity: q } : x)))} label={`amount of ${l.resolved.item.name}`} step={l.unit.kind === 'grams' ? 10 : 1} min={l.unit.kind === 'grams' ? 1 : 0.25} />
              <IconButton icon="x" label={`Remove ${l.resolved.item.name} from this log`} surface="none" tone="default" onClick={() => {
                  setLines(lines.filter((_, j) => j !== i));
                  setRemoved([...removed, l.resolved.item.name]);
                }}
              />
            </li>
          ))}
        </ul>
      </div>
      <MealPickerSheet open={picker === 'meal'} value={slot} onChoose={setSlot} onClose={() => setPicker(null)} />
      {picker === 'date' && <DatePickerSheet open value={date} onChoose={setDate} onClose={() => setPicker(null)} />}
    </BottomSheet>
  );
}
