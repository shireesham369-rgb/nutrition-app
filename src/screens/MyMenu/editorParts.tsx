// Pieces shared by the meal and recipe editors: food lines with steppers, loading My Menu with the
// food data, and the archive action with Undo.
import { useMemo } from 'react';
import { IconButton, PortionStepper, SelectPill } from '../../components/index.ts';
import { resolveAmount, type AmountInput, type ResolvedAmount } from '../../nutrition/amount.ts';
import { itemNutrition } from '../../nutrition/amount.ts';
import { nutritionFrom, sumNutrition, unknown, type Nutrition } from '../../nutrition/index.ts';
import { listMenuItems, resolveFoodKey, setMenuItemStatus, type Catalog, type MenuItemRecord } from '../../storage/index.ts';
import { useAppData } from '../../app/AppData.tsx';
import { amountText } from '../../app/entries.ts';
import { catalogOf, useFoodData } from '../../app/FoodData.tsx';
import { rowParts } from '../../app/nutrients.ts';
import { useToasts } from '../../app/Toasts.tsx';
import { choiceFor, defaultUnitKey, unitKey, unitOptions, unitPillLabel } from '../../app/units.ts';
import { useLiveQuery } from '../../app/useLiveQuery.ts';
import { joinParts } from '../../components/shared/nutrientText.ts';
import shared from '../screens.module.css';
import sheets from '../sheets/sheets.module.css';

export interface Line {
  ref: string;
  quantity: number;
  unit: string;
  measured: 'weighed' | 'estimated';
}

const UNKNOWN: Nutrition = nutritionFrom(() => unknown());

/** Food data plus every My Menu item (active and archived), for resolving references. */
export function useEditorCatalog() {
  const { db } = useAppData();
  const food = useFoodData();
  const menu = useLiveQuery(
    () => Promise.all((['meal', 'recipe', 'custom-food'] as const).flatMap((k) => [listMenuItems(db, k), listMenuItems(db, k, 'archived')])).then((x) => x.flat()),
    [db],
  );
  const catalog = useMemo<Catalog | null>(() => (food.status === 'ready' && menu.status === 'ready' ? catalogOf(food.data, menu.value) : null), [food, menu]);
  return { food, menu: menu.status === 'ready' ? menu.value : [], catalog };
}

export function newLine(ref: string, catalog: Catalog): Line | null {
  const r = resolveFoodKey(ref, catalog);
  if (!r.ok) return null;
  const unit = defaultUnitKey(r.item);
  return { ref, quantity: unit === 'g' ? 100 : 1, unit, measured: 'estimated' };
}

export function lineFromInput(ref: string, amount: AmountInput): Line {
  return { ref, quantity: amount.quantity, unit: unitKey(amount.unit), measured: amount.unit.kind === 'grams' && amount.unit.measured === 'weighed' ? 'weighed' : 'estimated' };
}

export interface ResolvedLine {
  line: Line;
  name: string;
  amount: ResolvedAmount | null;
  input: AmountInput | null;
  nutrition: Nutrition;
  options: ReturnType<typeof unitOptions>;
}

export function resolveLines(lines: readonly Line[], catalog: Catalog): ResolvedLine[] {
  return lines.map((line) => {
    const r = resolveFoodKey(line.ref, catalog);
    if (!r.ok) return { line, name: 'Unavailable food', amount: null, input: null, nutrition: UNKNOWN, options: [] };
    try {
      const input: AmountInput = { quantity: line.quantity, unit: choiceFor(r.item, line.unit, line.measured) };
      const amount = resolveAmount(r.item, input);
      return { line, name: r.item.name, amount, input, nutrition: itemNutrition(r.item, amount), options: unitOptions(r.item) };
    } catch {
      return { line, name: r.item.name, amount: null, input: null, nutrition: UNKNOWN, options: unitOptions(r.item) };
    }
  });
}

export const totalOfLines = (lines: readonly ResolvedLine[]): Nutrition | null => (lines.length ? sumNutrition(lines.map((l) => l.nutrition)) : null);

/** One line as in the Create meal frame: name, portion and first priority value, stepper, unit and remove. */
export function LineRow({ r, onChange, onRemove, onUnit }: { r: ResolvedLine; onChange: (l: Line) => void; onRemove: () => void; onUnit: () => void }) {
  const { goals, showCalories } = useAppData();
  const parts = rowParts(r.nutrition, goals.nutrients, showCalories).slice(0, 1);
  const detail = [r.amount ? amountText(r.amount) : 'Choose a portion', parts.length ? joinParts(parts, showCalories) : ''].filter(Boolean).join(' · ');
  return (
    <li className={sheets.line}>
      <div className={sheets.lineText}>
        <p className={sheets.lineName}>{r.name}</p>
        <p className={shared.caption}>{detail}</p>
      </div>
      <PortionStepper value={r.line.quantity} onChange={(quantity) => onChange({ ...r.line, quantity })} label={`portion of ${r.name}`} step={r.line.unit === 'g' ? 10 : 1} min={r.line.unit === 'g' ? 1 : 0.25} max={r.line.unit === 'g' ? 5000 : 999} />
      {r.options.length > 1 && <SelectPill name={`Unit of ${r.name}`} label={unitPillLabel(r.options, r.line.unit)} onClick={onUnit} />}
      <IconButton icon="x" label={`Remove ${r.name}`} surface="none" tone="default" onClick={onRemove} />
    </li>
  );
}

/** Archive with Undo: archived items leave search and My Menu, and their history is kept. */
export function useArchive() {
  const { db, writeContext } = useAppData();
  const toasts = useToasts();
  return async (item: MenuItemRecord, after: () => void) => {
    try {
      const archived = await setMenuItemStatus(db, writeContext(), item.id, item.version, 'archived');
      after();
      toasts.show({
        message: `Archived ${item.name}. Past entries are unchanged.`,
        action: { label: 'Undo', onClick: () => void setMenuItemStatus(db, writeContext(), item.id, archived.version, 'active').catch((e) => toasts.showError(e)) },
      });
    } catch (e) {
      toasts.showError(e);
    }
  };
}
