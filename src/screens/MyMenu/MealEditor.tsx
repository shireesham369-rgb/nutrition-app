// Create meal (Figma: My Menu / Create meal), editing a saved meal, and Save as meal from the diary
// (flow E: the meal's foods and portions are filled in, nothing is re-entered). Tags are optional and
// only organise; a meal can be logged into any meal.
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { ActionBar, Button, Card, Chip, EmptyState, NutritionValueRow, ScreenHeader, TextField } from '../../components/index.ts';
import { displayValue } from '../../nutrition/index.ts';
import { createMenuItem, entriesForMeal, updateMenuItem, type Catalog, type MealSlot, type MenuItemRecord } from '../../storage/index.ts';
import { useAppData } from '../../app/AppData.tsx';
import type { FoodData } from '../../app/FoodData.tsx';
import { TaskScreen } from '../../app/Layout.tsx';
import { mealIds, mealName } from '../../app/meals.ts';
import { NUTRIENT_META, SHOWN_NUTRIENTS, visiblePriorities } from '../../app/nutrients.ts';
import { mealParam, useQueryParam, useBack } from '../../app/params.ts';
import { useToasts } from '../../app/Toasts.tsx';
import { FoodPickerSheet } from '../sheets/FoodPickerSheet.tsx';
import { UnitPickerSheet } from '../sheets/Pickers.tsx';
import { lineFromInput, LineRow, newLine, resolveLines, totalOfLines, useArchive, useEditorCatalog, type Line } from './editorParts.tsx';
import shared from '../screens.module.css';
import styles from './MyMenu.module.css';

export function MealEditor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const back = useBack('/menu');
  const { food, menu, catalog } = useEditorCatalog();
  const existing = id ? menu.find((m) => m.id === id && m.kind === 'meal') : undefined;
  const title = id ? 'Edit meal' : 'Create meal';
  const header = <ScreenHeader title={title} leading={{ kind: 'close', onClick: () => back() }} />;
  if (food.status === 'failed') {
    return (
      <TaskScreen title={title} header={header}>
        <EmptyState title="Food data didn't load" message="Try again in a moment." actions={[{ label: 'Try again', onClick: food.retry }]} />
      </TaskScreen>
    );
  }
  if (!catalog) {
    return (
      <TaskScreen title={title} header={header}>
        <p className={shared.loading} role="status">
          Loading…
        </p>
      </TaskScreen>
    );
  }
  if (id && !existing) {
    return (
      <TaskScreen title={title} header={header}>
        <EmptyState title="This meal isn't available" message="It may have been deleted in another tab." actions={[{ label: 'Back to My Menu', onClick: () => navigate('/menu') }]} />
      </TaskScreen>
    );
  }
  return <Editor key={existing ? `${existing.id}:${existing.version}` : 'new'} existing={existing} title={title} header={header} food={food.status === 'ready' ? food.data : null} catalog={catalog} menu={menu} />;
}

function Editor({ existing, title, header, food, catalog, menu }: { existing?: MenuItemRecord; title: string; header: React.ReactNode; food: FoodData | null; catalog: Catalog; menu: MenuItemRecord[] }) {
  const { db, goals, settings, showCalories, writeContext } = useAppData();
  const navigate = useNavigate();
  const back = useBack('/menu');
  const toasts = useToasts();
  const archive = useArchive();
  const [fromDate] = useQueryParam('fromDate');
  const [fromMealRaw] = useQueryParam('fromMeal');
  const fromMeal = mealParam(fromMealRaw, settings);
  const data = existing?.kind === 'meal' ? existing.data : null;
  const [name, setName] = useState(existing?.name ?? '');
  const [lines, setLines] = useState<Line[]>(data ? data.items.map((i) => lineFromInput(i.ref, i.amount)) : []);
  const [tags, setTags] = useState<MealSlot[]>(data ? data.tags : fromMeal ? [fromMeal] : []);
  const [picking, setPicking] = useState(false);
  const [unitFor, setUnitFor] = useState<number | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const [busy, setBusy] = useState(false);
  const [newId] = useState(() => `menu:${crypto.randomUUID()}`);

  // Save as meal: the foods and portions of that logged meal, as logged.
  useEffect(() => {
    if (existing || !fromDate || !fromMeal) return;
    entriesForMeal(db, fromDate, fromMeal)
      .then((entries) => {
        setLines(entries.filter((e) => newLine(e.foodKey, catalog) !== null).map((e) => lineFromInput(e.foodKey, { quantity: e.amount.quantity, unit: e.amount.unit })));
        setName((n) => n || `${mealName(settings, fromMeal)} meal`);
      })
      .catch((e) => toasts.showError(e));
    // Once, when the editor opens from the diary.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const resolved = resolveLines(lines, catalog);
  const total = totalOfLines(resolved);
  const priorities = visiblePriorities(goals.nutrients, showCalories);
  const shown = (priorities.length ? priorities : SHOWN_NUTRIENTS.filter((k) => showCalories || k !== 'energy')).slice(0, 4);
  const nameError = showErrors && !name.trim() ? 'Give the meal a name.' : undefined;
  const foodsError = showErrors && resolved.filter((r) => r.input).length === 0;

  const save = async () => {
    const items = resolved.flatMap((r) => (r.input ? [{ ref: r.line.ref, amount: r.input }] : []));
    if (!name.trim() || items.length === 0) return setShowErrors(true);
    setBusy(true);
    try {
      const draft = { tags: settings.categories.map((c) => c.id).filter((t) => tags.includes(t)), items };
      if (existing) await updateMenuItem(db, writeContext(), existing.id, existing.version, { name: name.trim(), data: draft });
      else await createMenuItem(db, writeContext(), newId, { kind: 'meal', name: name.trim(), data: draft });
      toasts.show({ message: `Saved ${name.trim()} to My Menu` });
      back();
    } catch (e) {
      toasts.showError(e);
      setBusy(false);
    }
  };

  return (
    <TaskScreen title={title} header={header} footer={<ActionBar summary="Saves to My Menu. Nothing is logged yet." action={{ label: 'Save meal', onClick: save, busy }} />}>
      <TextField label="Meal name" value={name} onChange={setName} error={nameError} autoComplete="off" />
      <Card padding="form" gap={4} aria-labelledby="foods-title">
        <div className={shared.headingRow}>
          <h2 id="foods-title" className={shared.cardTitle}>
            Foods
          </h2>
          <p className={shared.cardMeta}>
            {lines.length} {lines.length === 1 ? 'item' : 'items'}
          </p>
        </div>
        {lines.length > 0 && (
          <ul className={shared.list}>
            {resolved.map((r, i) => (
              <LineRow key={`${r.line.ref}-${i}`} r={r} onChange={(l) => setLines(lines.map((x, j) => (j === i ? l : x)))} onRemove={() => setLines(lines.filter((_, j) => j !== i))} onUnit={() => setUnitFor(i)} />
            ))}
          </ul>
        )}
        {foodsError && <p className={styles.error}>Add at least one food.</p>}
        <div>
          <Button styleVariant="tonal" icon="plus" label="Add food or recipe" onClick={() => setPicking(true)} disabled={!food} />
        </div>
      </Card>
      <Card padding="panel" gap={8} aria-labelledby="type-title">
        <div className={shared.inline}>
          <h2 id="type-title" className={shared.cardTitle}>
            Meal type
          </h2>
          <p className={shared.cardMeta}>Optional</p>
        </div>
        <p className={shared.cardMeta}>Tags help you find meals. You can log any meal at any time.</p>
        <div className={styles.chips} role="group" aria-label="Meal type tags">
          {mealIds(settings).map((t) => (
            <Chip key={t} label={mealName(settings, t)} selected={tags.includes(t)} onClick={() => setTags(tags.includes(t) ? tags.filter((x) => x !== t) : [...tags, t])} />
          ))}
        </div>
      </Card>
      <Card padding="rows" gap={0} aria-labelledby="total-title">
        <h2 id="total-title" className={shared.cardTitle}>
          Meal total
        </h2>
        {shown.map((k) => (
          <NutritionValueRow key={k} nutrient={k} name={NUTRIENT_META[k].name} value={total ? displayValue(k, total[k]) : null} unit={NUTRIENT_META[k].unit} showCalories={showCalories} />
        ))}
      </Card>
      {existing && (
        <div>
          <Button styleVariant="tertiary" label="Archive meal" onClick={() => void archive(existing, () => navigate('/menu', { replace: true }))} />
        </div>
      )}
      {food && (
        <FoodPickerSheet
          open={picking}
          data={food}
          catalog={catalog}
          menu={menu}
          allowRecipes
          onPick={(ref) => {
            const l = newLine(ref, catalog);
            if (l) setLines((x) => [...x, l]);
          }}
          onClose={() => setPicking(false)}
        />
      )}
      {unitFor !== null && resolved[unitFor] && (
        <UnitPickerSheet
          open
          options={resolved[unitFor].options}
          value={lines[unitFor].unit}
          onChoose={(unit) => setLines(lines.map((x, j) => (j === unitFor ? { ...x, unit, quantity: unit === 'g' ? Math.round(resolved[unitFor].amount?.grams ?? 100) : 1 } : x)))}
          onClose={() => setUnitFor(null)}
        />
      )}
    </TaskScreen>
  );
}
