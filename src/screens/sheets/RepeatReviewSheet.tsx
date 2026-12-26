// Repeat a previous meal (flow L, no Figma frame: the saved meal review rows in a Bottom Sheet). Each
// source food with its previous portion; adjust or remove, then Repeat. Copies are new entries from the
// items' current versions under one action id; the source entries never change.
import { useMemo, useState } from 'react';
import { ActionBar, BottomSheet, Button, IconButton, PortionStepper } from '../../components/index.ts';
import { resolveAmount } from '../../nutrition/amount.ts';
import { entriesForMeal, listMenuItems, type EntryRecord, type MealSlot } from '../../storage/index.ts';
import { useAppData } from '../../app/AppData.tsx';
import { pillDate } from '../../app/dates.ts';
import { amountText } from '../../app/entries.ts';
import { catalogOf, useFoodData } from '../../app/FoodData.tsx';
import { mealName } from '../../app/meals.ts';
import { changedSince, lineName, repeatItem, repeatLines, withLineQuantity, type RepeatLine } from '../../app/repeat.ts';
import { choiceFor, unitOptions } from '../../app/units.ts';
import { useLiveQuery } from '../../app/useLiveQuery.ts';
import { useLogAction } from '../../app/useLogAction.ts';
import shared from '../screens.module.css';
import styles from './sheets.module.css';
import { UnitPickerSheet } from './Pickers.tsx';

/** "Repeat Lunch from Wed, 16 Dec" (or "from Yesterday, 17 Dec"). */
export function repeatTitle(mealLabel: string, sourceDate: string, today: string): string {
  return `Repeat ${mealLabel} from ${pillDate(sourceDate, today)}`;
}

export interface RepeatReviewProps {
  meal: MealSlot;
  date: string;
  source: { date: string; entries: EntryRecord[] };
  sessionId?: string | null;
  onClose: () => void;
}

export function RepeatReviewSheet(props: RepeatReviewProps) {
  const { db } = useAppData();
  const food = useFoodData();
  // Archived items still hold their data, so they repeat normally.
  const menu = useLiveQuery(() => Promise.all([listMenuItems(db, 'recipe'), listMenuItems(db, 'custom-food'), listMenuItems(db, 'recipe', 'archived'), listMenuItems(db, 'custom-food', 'archived')]).then((x) => x.flat()), [db]);
  // Worked out once, when the food data is ready; the person's edits then apply to these lines.
  const lines = useMemo(
    () => (food.status === 'ready' && menu.status === 'ready' ? repeatLines(props.source, catalogOf(food.data, menu.value)) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [food.status, menu.status === 'ready'],
  );
  // One sheet from loading to ready: a second sheet would take the first one's history step.
  return <Review {...props} lines={lines} failed={food.status === 'failed'} />;
}

function Review({ meal, date, source, sessionId, onClose, lines: initial, failed }: RepeatReviewProps & { lines: RepeatLine[] | null; failed: boolean }) {
  const { db, settings, today } = useAppData();
  const { log, isPending } = useLogAction();
  const [edited, setLines] = useState<RepeatLine[] | null>(null);
  const lines = edited ?? initial ?? [];
  const title = repeatTitle(mealName(settings, meal), source.date, today);
  const [removed, setRemoved] = useState<string[]>([]);
  const [choosing, setChoosing] = useState<number | null>(null);
  const label = mealName(settings, meal);
  const destination = useLiveQuery(() => entriesForMeal(db, date, meal), [db, date, meal]);
  const logged = useMemo(() => new Set(destination.status === 'ready' ? destination.value.map((e) => e.foodKey) : []), [destination]);
  const items = lines.map(repeatItem);
  const ready = items.filter((x) => x !== null);
  const waiting = lines.filter((l) => l.kind === 'needs-portion');
  const loading = initial === null;
  const already = lines.length > 0 && lines.every((l) => logged.has(l.entry.foodKey));
  const key = `repeat:${meal}:${date}`;

  const repeat = async () => {
    if (ready.length === 0) return;
    const result = await log({
      key,
      meal,
      date,
      items: ready,
      message: `Repeated ${label} · ${ready.length} ${ready.length === 1 ? 'food' : 'foods'}`,
      undoneMessage: `Removed ${ready.length} ${ready.length === 1 ? 'food' : 'foods'}`,
      sessionId,
      closesAfter: true,
    });
    if (result) onClose();
  };

  const note = (l: RepeatLine): string | null => {
    if (l.kind === 'snapshot') return `Values from ${pillDate(l.valuesFrom, today)}: this item was deleted`;
    if (l.kind === 'needs-portion') return 'Its previous unit no longer exists. Choose a portion to include it.';
    const parts = [l.updated ? `Updated since ${pillDate(source.date, today)}` : null, l.gramsFallback ? 'Same weight: its previous unit no longer exists' : null].filter(Boolean);
    return parts.length ? parts.join(' · ') : null;
  };

  const choosingLine = choosing !== null ? lines[choosing] : null;
  const summary = [
    already ? `Already logged in ${label}.` : null,
    waiting.length ? `Not included until a portion is chosen: ${waiting.map(lineName).join(', ')}.` : null,
    removed.length ? `Removed from this repeat: ${removed.join(', ')}.` : null,
    !loading && ready.length === 0 ? 'Nothing to repeat: every food was removed or needs a portion.' : null,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <BottomSheet
      open
      onClose={onClose}
      title={title}
      footer={
        <ActionBar
          summary={loading ? undefined : summary || `Adds ${ready.length} ${ready.length === 1 ? 'food' : 'foods'} to ${label}, ${pillDate(date, today)}. The earlier meal stays as it is.`}
          action={{ label: already ? 'Add again' : 'Repeat', onClick: () => void repeat(), busy: isPending(key), disabled: ready.length === 0 }}
        />
      }
    >
      {loading && (
        <p className={shared.loading} role="status">
          {failed ? 'The food database could not be loaded, so this meal cannot be repeated yet. Your log is safe.' : 'Loading…'}
        </p>
      )}
      <ul className={shared.list} aria-label="Foods to repeat">
        {lines.map((l, i) => {
          const name = lineName(l);
          const n = note(l);
          return (
            <li key={l.entry.id} className={styles.line}>
              <div className={styles.lineText}>
                <p className={styles.lineName}>{name}</p>
                {l.kind !== 'needs-portion' && <p className={shared.caption}>{amountText(l.amount)}</p>}
                {n && <p className={shared.caption}>{n}</p>}
              </div>
              {l.kind === 'needs-portion' ? (
                <Button styleVariant="tertiary" label="Choose a portion" onClick={() => setChoosing(i)} />
              ) : (
                <PortionStepper
                  value={l.amount.quantity}
                  onChange={(q) => {
                    const next = withLineQuantity(l, q);
                    if (next) setLines(lines.map((x, j) => (j === i ? next : x)));
                  }}
                  label={`amount of ${name}`}
                  step={l.amount.unit.kind === 'grams' ? 10 : 1}
                  min={l.amount.unit.kind === 'grams' ? 1 : 0.25}
                />
              )}
              <IconButton
                icon="x"
                label={`Remove ${name} from this repeat`}
                surface="none"
                tone="default"
                onClick={() => {
                  setLines(lines.filter((_, j) => j !== i));
                  setRemoved([...removed, name]);
                }}
              />
            </li>
          );
        })}
      </ul>
      {choosingLine && choosingLine.kind === 'needs-portion' && (
        <UnitPickerSheet
          open
          options={unitOptions(choosingLine.resolved.item)}
          value=""
          onChoose={(unitKey) => {
            const item = choosingLine.resolved.item;
            try {
              const amount = resolveAmount(item, { quantity: 1, unit: choiceFor(item, unitKey) });
              setLines(lines.map((x, j) => (j === choosing ? { kind: 'current', entry: x.entry, resolved: choosingLine.resolved, amount, updated: changedSince(x.entry, choosingLine.resolved), gramsFallback: false } : x)));
            } catch {
              // An option that does not apply leaves the food waiting for a portion.
            }
          }}
          onClose={() => setChoosing(null)}
        />
      )}
    </BottomSheet>
  );
}
