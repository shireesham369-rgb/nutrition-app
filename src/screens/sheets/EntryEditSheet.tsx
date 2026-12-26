// Entry edit sheet (flow H): the food's nutrition at this amount, then quantity, unit, Weighed or Estimated, meal and date (never a future day),
// or Delete with Undo. Changes rescale the entry's own snapshot; the source item is never needed.
import { useEffect, useId, useState } from 'react';
import { ActionBar, BottomSheet, Button, MealCardHeader, MealValues, NutritionValueRow, PortionStepper, SegmentedControl, SelectPill } from '../../components/index.ts';
import { resolveAmount, type ResolvedAmount } from '../../nutrition/amount.ts';
import { displayValue, entryNutrition } from '../../nutrition/index.ts';
import { deleteEntries, updateEntry, type EntryRecord, type MealSlot } from '../../storage/index.ts';
import { useAppData } from '../../app/AppData.tsx';
import { pillDate } from '../../app/dates.ts';
import { amountText } from '../../app/entries.ts';
import { mealName } from '../../app/meals.ts';
import { CORE_NUTRIENTS, NUTRIENT_GROUPS, NUTRIENT_META, nutrientPart } from '../../app/nutrients.ts';
import { useToasts } from '../../app/Toasts.tsx';
import { choiceFor, itemFromEntry, unitKey, unitOptions, unitPillLabel } from '../../app/units.ts';
import shared from '../screens.module.css';
import { DatePickerSheet, MealPickerSheet, UnitPickerSheet } from './Pickers.tsx';

export function EntryEditSheet({ entry, onClose }: { entry: EntryRecord | null; onClose: () => void }) {
  return entry ? <EntryEditor key={`${entry.id}:${entry.rev}`} entry={entry} onClose={onClose} /> : null;
}

function EntryEditor({ entry, onClose }: { entry: EntryRecord; onClose: () => void }) {
  const { db, settings, today, writeContext } = useAppData();
  const toasts = useToasts();
  const item = itemFromEntry(entry);
  const options = unitOptions(item);
  const [quantity, setQuantity] = useState(entry.amount.quantity);
  const [unit, setUnit] = useState(unitKey(entry.amount.unit));
  const [measured, setMeasured] = useState<'weighed' | 'estimated'>(entry.amount.unit.kind === 'grams' && entry.amount.unit.measured === 'weighed' ? 'weighed' : 'estimated');
  const [meal, setMeal] = useState<MealSlot>(entry.meal);
  const [date, setDate] = useState(entry.date);
  const [picker, setPicker] = useState<'meal' | 'date' | 'unit' | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(true);
  useEffect(() => setOpen(true), [entry.id]);

  const close = () => {
    setOpen(false);
    onClose();
  };

  let amount = entry.amount;
  try {
    amount = resolveAmount(item, { quantity, unit: choiceFor(item, unit, measured) });
  } catch {
    // Keeps the last valid amount; the stepper never allows 0 or less.
  }

  const save = async () => {
    setBusy(true);
    try {
      const unchangedUnit = unitKey(amount.unit) === unitKey(entry.amount.unit) && JSON.stringify(amount.unit) === JSON.stringify(entry.amount.unit);
      await updateEntry(db, writeContext(), entry.id, entry.rev, {
        ...(unchangedUnit ? (quantity !== entry.amount.quantity ? { quantity } : {}) : { amount }),
        meal,
        date,
      });
      toasts.show({ message: `Saved ${entry.snapshot.source.name} · ${amountText(amount)}` });
      close();
    } catch (e) {
      toasts.showError(e);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      const { undo: token } = await deleteEntries(db, writeContext(), [entry.id]);
      close();
      toasts.showUndo({ message: `Deleted ${entry.snapshot.source.name}`, token });
    } catch (e) {
      toasts.showError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet open={open} onClose={close} title="Edit entry" footer={<ActionBar action={{ label: 'Save', onClick: save, busy }} />}>
      <div className={shared.stack}>
        <div>
          <p className={shared.sectionHeading}>{entry.snapshot.source.name}</p>
          <p className={shared.cardMeta}>{amountText(amount)}</p>
        </div>
        <EntryNutrition entry={entry} amount={amount} />
        <div className={shared.stackTight}>
          <p className={shared.fieldLabel}>Portion</p>
          <div className={shared.row}>
            <PortionStepper value={quantity} onChange={setQuantity} step={unit === 'g' ? 10 : 1} min={unit === 'g' ? 1 : 0.25} />
            {options.length > 1 ? (
              <SelectPill name="Unit" label={unitPillLabel(options, unit)} open={picker === 'unit'} onClick={() => setPicker('unit')} />
            ) : (
              <p className={shared.cardMeta}>{unitPillLabel(options, unit)}</p>
            )}
          </div>
          {unit === 'g' && (
            <SegmentedControl
              label="Grams were"
              options={[
                { value: 'estimated', label: 'Estimated' },
                { value: 'weighed', label: 'Weighed' },
              ]}
              value={measured}
              onChange={setMeasured}
            />
          )}
        </div>
        <div className={shared.row}>
          <div className={shared.pillField}>
            <p className={shared.fieldLabel}>Meal</p>
            <SelectPill name="Meal" label={mealName(settings, meal)} open={picker === 'meal'} onClick={() => setPicker('meal')} />
          </div>
          <div className={shared.pillField}>
            <p className={shared.fieldLabel}>Date</p>
            <SelectPill name="Date" icon="calendar" label={pillDate(date, today)} open={picker === 'date'} onClick={() => setPicker('date')} />
          </div>
        </div>
        <div>
          <Button styleVariant="tertiary" label="Delete entry" onClick={remove} busy={busy} />
        </div>
      </div>
      <MealPickerSheet open={picker === 'meal'} value={meal} onChoose={setMeal} onClose={() => setPicker(null)} />
      {picker === 'date' && <DatePickerSheet open value={date} onChoose={setDate} onClose={() => setPicker(null)} />}
      <UnitPickerSheet open={picker === 'unit'} options={options} value={unit} onChoose={setUnit} onClose={() => setPicker(null)} />
    </BottomSheet>
  );
}

/** What this food gives at the amount shown, from its own snapshot. The complete list opens on request. */
function EntryNutrition({ entry, amount }: { entry: EntryRecord; amount: ResolvedAmount }) {
  const { showCalories } = useAppData();
  const [open, setOpen] = useState(false);
  const panel = useId();
  const nutrition = entryNutrition(entry.snapshot, amount);
  const core = CORE_NUTRIENTS.filter((k) => showCalories || k !== 'energy');
  return (
    <div>
      <MealValues values={core.map((k) => nutrientPart(k, nutrition[k]))} />
      <MealCardHeader title="All nutrients" headingLevel={3} toggle={{ expanded: open, controls: panel, onToggle: () => setOpen(!open) }} />
      <div id={panel} hidden={!open}>
        {NUTRIENT_GROUPS.flatMap((g) => g.keys).map((k) => (
          <NutritionValueRow key={k} nutrient={k} name={NUTRIENT_META[k].name} unit={NUTRIENT_META[k].unit} value={displayValue(k, nutrition[k])} showCalories={showCalories} />
        ))}
      </div>
    </div>
  );
}
