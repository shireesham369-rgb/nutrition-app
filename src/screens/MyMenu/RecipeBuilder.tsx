// Recipe builder (flow F, no Figma frame; built from Create meal). Name, ingredients (database or
// custom foods only: no nested recipes), servings (required), optional cooked weight, and the
// per-serving review, marked Estimated. Ingredient amounts are never warned about.
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { ActionBar, Button, Card, DataNote, EmptyState, NutritionValueRow, ScreenHeader, TextField } from '../../components/index.ts';
import { displayValue, markNutritionEstimated, scaleNutrition } from '../../nutrition/index.ts';
import { createMenuItem, updateMenuItem, type Catalog, type MenuItemRecord, type RecipeData } from '../../storage/index.ts';
import { useAppData } from '../../app/AppData.tsx';
import type { FoodData } from '../../app/FoodData.tsx';
import { TaskScreen } from '../../app/Layout.tsx';
import { NUTRIENT_META, SHOWN_NUTRIENTS, visiblePriorities } from '../../app/nutrients.ts';
import { useQueryParam, useBack } from '../../app/params.ts';
import { useToasts } from '../../app/Toasts.tsx';
import { FoodPickerSheet } from '../sheets/FoodPickerSheet.tsx';
import { UnitPickerSheet } from '../sheets/Pickers.tsx';
import { lineFromInput, LineRow, newLine, resolveLines, totalOfLines, useArchive, useEditorCatalog, type Line } from './editorParts.tsx';
import shared from '../screens.module.css';
import styles from './MyMenu.module.css';

export function RecipeBuilder() {
  const { id } = useParams();
  const navigate = useNavigate();
  const back = useBack('/menu?tab=recipes');
  const { food, menu, catalog } = useEditorCatalog();
  const title = id ? 'Edit recipe' : 'Create recipe';
  const header = <ScreenHeader title={title} leading={{ kind: 'close', onClick: () => back() }} />;
  if (food.status === 'failed') {
    return (
      <TaskScreen title={title} header={header}>
        <EmptyState title="Food data didn't load" message="Try again in a moment." actions={[{ label: 'Try again', onClick: food.retry }]} />
      </TaskScreen>
    );
  }
  if (!catalog || food.status !== 'ready') {
    return (
      <TaskScreen title={title} header={header}>
        <p className={shared.loading} role="status">
          Loading…
        </p>
      </TaskScreen>
    );
  }
  const existing = id ? menu.find((m) => m.id === id && m.kind === 'recipe') : undefined;
  if (id && !existing) {
    return (
      <TaskScreen title={title} header={header}>
        <EmptyState title="This recipe isn't available" message="It may have been deleted in another tab." actions={[{ label: 'Back to My Menu', onClick: () => navigate('/menu?tab=recipes') }]} />
      </TaskScreen>
    );
  }
  return <Builder key={existing ? `${existing.id}:${existing.version}` : 'new'} existing={existing} title={title} header={header} food={food.data} catalog={catalog} menu={menu} />;
}

const num = (s: string) => {
  const t = s.trim().replace(',', '.');
  return t === '' ? null : Number(t);
};

function Builder({ existing, title, header, food, catalog, menu }: { existing?: MenuItemRecord; title: string; header: React.ReactNode; food: FoodData; catalog: Catalog; menu: MenuItemRecord[] }) {
  const { db, goals, showCalories, writeContext } = useAppData();
  const navigate = useNavigate();
  const back = useBack('/menu?tab=recipes');
  const toasts = useToasts();
  const archive = useArchive();
  const [prefill] = useQueryParam('name');
  const data = existing?.kind === 'recipe' ? existing.data : null;
  const [name, setName] = useState(existing?.name ?? prefill ?? '');
  const [lines, setLines] = useState<Line[]>(data ? data.ingredients.flatMap((i) => (i.ref && i.amount ? [lineFromInput(i.ref, i.amount)] : [])) : []);
  const [servings, setServings] = useState(data ? String(data.servings) : '');
  const [servingLabel, setServingLabel] = useState(data?.servingLabel ?? '1 serving');
  const [cooked, setCooked] = useState(data?.cookedWeightGrams ? String(data.cookedWeightGrams) : '');
  const [picking, setPicking] = useState(false);
  const [unitFor, setUnitFor] = useState<number | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const [busy, setBusy] = useState(false);
  const [newId] = useState(() => `menu:${crypto.randomUUID()}`);

  const resolved = resolveLines(lines, catalog);
  const total = totalOfLines(resolved);
  const s = num(servings);
  const c = num(cooked);
  const errors = {
    name: !name.trim() ? 'Give the recipe a name.' : undefined,
    servings: s === null || !Number.isFinite(s) || s <= 0 ? 'Enter how many servings the recipe makes.' : undefined,
    cooked: c !== null && (!Number.isFinite(c) || c <= 0) ? 'Enter a weight above 0, or leave it blank.' : undefined,
    lines: resolved.filter((r) => r.input).length === 0 ? 'Add at least one ingredient.' : undefined,
  };
  const valid = !errors.name && !errors.servings && !errors.cooked && !errors.lines;
  const perServing = total && !errors.servings ? markNutritionEstimated(scaleNutrition(total, 1 / s!)) : null;
  const priorities = visiblePriorities(goals.nutrients, showCalories);
  const shown = priorities.length ? priorities : SHOWN_NUTRIENTS.filter((k) => showCalories || k !== 'energy');

  const save = async () => {
    if (!valid) return setShowErrors(true);
    setBusy(true);
    const draft: RecipeData = {
      servings: s!,
      servingLabel: servingLabel.trim() || '1 serving',
      cookedWeightGrams: c,
      ingredients: resolved.flatMap((r) => (r.input ? [{ name: r.name, ref: r.line.ref, amount: r.input }] : [])),
      personalUnits: c !== null && data ? data.personalUnits : [],
    };
    try {
      if (existing) await updateMenuItem(db, writeContext(), existing.id, existing.version, { name: name.trim(), data: draft });
      else await createMenuItem(db, writeContext(), newId, { kind: 'recipe', name: name.trim(), data: draft });
      toasts.show({ message: `Saved ${name.trim()} to My Menu` });
      back();
    } catch (e) {
      toasts.showError(e);
      setBusy(false);
    }
  };

  return (
    <TaskScreen title={title} header={header} footer={<ActionBar summary="Saves to My Menu. Nothing is logged yet." action={{ label: 'Save recipe', onClick: save, busy }} />}>
      <TextField label="Recipe name" value={name} onChange={setName} error={showErrors ? errors.name : undefined} autoComplete="off" />
      <Card padding="form" gap={4} aria-labelledby="ing-title">
        <div className={shared.headingRow}>
          <h2 id="ing-title" className={shared.cardTitle}>
            Ingredients
          </h2>
          <p className={shared.cardMeta}>
            {lines.length} {lines.length === 1 ? 'item' : 'items'}
          </p>
        </div>
        <p className={shared.caption}>Database foods or your custom foods, in the amounts you add to the pot.</p>
        {lines.length > 0 && (
          <ul className={shared.list}>
            {resolved.map((r, i) => (
              <LineRow key={`${r.line.ref}-${i}`} r={r} onChange={(l) => setLines(lines.map((x, j) => (j === i ? l : x)))} onRemove={() => setLines(lines.filter((_, j) => j !== i))} onUnit={() => setUnitFor(i)} />
            ))}
          </ul>
        )}
        {showErrors && errors.lines && <p className={styles.error}>{errors.lines}</p>}
        <div>
          <Button styleVariant="tonal" icon="plus" label="Add ingredient" onClick={() => setPicking(true)} />
        </div>
      </Card>
      <Card padding="form" gap={12} aria-labelledby="yield-title">
        <h2 id="yield-title" className={shared.cardTitle}>
          Servings
        </h2>
        <div className={styles.fields}>
          <TextField label="Servings it makes" inputMode="decimal" value={servings} onChange={setServings} error={showErrors ? errors.servings : undefined} />
          <TextField label="One serving is" value={servingLabel} onChange={setServingLabel} />
          <TextField label="Cooked weight" hint="Optional. Lets you log the recipe in grams." inputMode="decimal" suffix="g" value={cooked} onChange={setCooked} error={showErrors ? errors.cooked : undefined} />
        </div>
      </Card>
      <Card padding="rows" gap={0} aria-labelledby="per-title">
        <h2 id="per-title" className={shared.cardTitle}>
          Per serving · Estimated
        </h2>
        {shown.map((k) => (
          <NutritionValueRow key={k} nutrient={k} name={NUTRIENT_META[k].name} value={perServing ? displayValue(k, perServing[k]) : null} unit={NUTRIENT_META[k].unit} showCalories={showCalories} />
        ))}
      </Card>
      <DataNote>Recipe values are estimates: they are calculated from the ingredients, and cooking changes weights. Unknown ingredient values make totals “at least”, never zero.</DataNote>
      {existing && (
        <div>
          <Button styleVariant="tertiary" label="Archive recipe" onClick={() => void archive(existing, () => navigate('/menu?tab=recipes', { replace: true }))} />
        </div>
      )}
      <FoodPickerSheet
        open={picking}
        data={food}
        catalog={catalog}
        menu={menu}
        allowRecipes={false}
        onPick={(ref) => {
          const l = newLine(ref, catalog);
          if (l) setLines((x) => [...x, l]);
        }}
        onClose={() => setPicking(false)}
      />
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
