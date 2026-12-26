// Food details (Figma: Log food / Food details and portion). Portion stepper and unit, meal and date,
// nutrition for the portion and a preview of the selected day after adding (approved 19 Dec: the
// session's date, not always today). Add writes one entry and returns to the same search.
import { useState } from 'react';
import { useLocation, useParams } from 'react-router';
import { ActionBar, Button, Card, DataNote, EmptyState, NutritionValueRow, PortionStepper, ScreenHeader, SegmentedControl, SelectPill } from '../../components/index.ts';
import { joinParts, valueText } from '../../components/shared/nutrientText.ts';
import { isLargeAmount, resolveAmount, type ResolvedAmount } from '../../nutrition/amount.ts';
import { displayValue, sumNutrition, type Nutrition } from '../../nutrition/index.ts';
import type { NutrientKey } from '../../nutrition/foodRecord.ts';
import { entriesForDate, listMenuItems, resolveFoodKey, type Catalog } from '../../storage/index.ts';
import { useBack } from '../../app/params.ts';
import { useAppData } from '../../app/AppData.tsx';
import { dayWords, pillDate } from '../../app/dates.ts';
import { amountText, dayNutrition } from '../../app/entries.ts';
import { catalogOf, useFoodData } from '../../app/FoodData.tsx';
import { TaskScreen } from '../../app/Layout.tsx';
import { entryItem, portionNutrition, type ResolvedOk } from '../../app/logging.ts';
import { mealName } from '../../app/meals.ts';
import { ADDED_SUGAR_NOTE, formatTargetNumber, NUTRIENT_META, nutrientPart, SHOWN_NUTRIENTS, visiblePriorities, ingredientsMissingData, WITHHELD_NOTES } from '../../app/nutrients.ts';
import { useLoggingSession } from '../../app/useSession.ts';
import { useLogAction } from '../../app/useLogAction.ts';
import { choiceFor, defaultUnitKey, unitOptions, unitPillLabel } from '../../app/units.ts';
import { useLiveQuery } from '../../app/useLiveQuery.ts';
import { DatePickerSheet, MealPickerSheet, UnitPickerSheet } from '../sheets/Pickers.tsx';
import { useSessionParams } from '../FoodSearch/FoodSearch.tsx';
import shared from '../screens.module.css';

export function FoodDetails() {
  const { id = '' } = useParams();
  const { db, settings } = useAppData();
  const back = useBack(`/log-food${useLocation().search}`);
  const session = useSessionParams(useLoggingSession({ create: false }));
  const food = useFoodData();
  const menu = useLiveQuery(() => Promise.all([listMenuItems(db, 'recipe'), listMenuItems(db, 'custom-food'), listMenuItems(db, 'recipe', 'archived'), listMenuItems(db, 'custom-food', 'archived')]).then((x) => x.flat()), [db]);
  const title = `Add to ${mealName(settings, session.meal)}`;
  const header = <ScreenHeader title={title} leading={{ kind: 'back', onClick: () => back() }} />;
  if (food.status === 'failed') {
    return (
      <TaskScreen title={title} header={header}>
        <EmptyState title="Food data didn't load" message="The food database could not be loaded. Try again. Your log is safe." actions={[{ label: 'Try again', onClick: food.retry }]} />
      </TaskScreen>
    );
  }
  if (food.status !== 'ready' || menu.status !== 'ready') {
    return (
      <TaskScreen title={title} header={header}>
        <p className={shared.loading} role="status">
          Loading…
        </p>
      </TaskScreen>
    );
  }
  const catalog = catalogOf(food.data, menu.value);
  const resolved = resolveFoodKey(id, catalog);
  if (!resolved.ok) {
    return (
      <TaskScreen title={title} header={header}>
        <EmptyState title="This food isn't available" message={resolved.reason} actions={[{ label: 'Back to search', onClick: () => back() }]} />
      </TaskScreen>
    );
  }
  return <Details key={id} resolved={resolved} catalog={catalog} title={title} header={header} session={session} />;
}

function sourceLine(resolved: ResolvedOk, catalog: Catalog): string {
  const { item } = resolved;
  if (item.kind === 'custom-food') return 'Your custom food · from a label or package';
  if (item.kind === 'recipe') return item.id.startsWith('recipe:') ? 'Reference recipe · Estimated per serving' : 'Your recipe · Estimated per serving';
  const record = catalog.foods.get(item.id);
  const usda = record && record.alias ? `${record.name} · ` : '';
  return `${usda}USDA FoodData Central`;
}

function Details({ resolved, catalog, title, header, session }: { resolved: ResolvedOk; catalog: Catalog; title: string; header: React.ReactNode; session: ReturnType<typeof useSessionParams> }) {
  const { db, goals, settings, showCalories, today } = useAppData();
  const back = useBack(`/log-food${useLocation().search}`);
  const { log, isPending } = useLogAction();
  const { item } = resolved;
  const options = unitOptions(item);
  const [unit, setUnit] = useState(defaultUnitKey(item));
  const [quantity, setQuantity] = useState(unit === 'g' ? 100 : 1);
  const [measured, setMeasured] = useState<'weighed' | 'estimated'>('estimated');
  const [picker, setPicker] = useState<'meal' | 'date' | 'unit' | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const day = useLiveQuery(() => entriesForDate(db, session.date), [db, session.date]);
  // "Already logged in Lunch": the destination meal on the session's date already holds this food.
  const already = day.status === 'ready' && day.value.some((e) => e.meal === session.meal && e.foodKey === item.id);

  let amount: ResolvedAmount | null = null;
  try {
    amount = resolveAmount(item, { quantity, unit: choiceFor(item, unit, measured) });
  } catch {
    amount = null;
  }
  const nutrition = amount ? portionNutrition(item, amount) : null;
  const priorities = visiblePriorities(goals.nutrients, showCalories);
  const shown: NutrientKey[] = priorities.length ? priorities : SHOWN_NUTRIENTS.filter((k) => showCalories || k !== 'energy');
  const more = priorities.length ? SHOWN_NUTRIENTS.filter((k) => !shown.includes(k) && (showCalories || k !== 'energy')) : [];
  const missing = resolved.recipe ? ingredientsMissingData(resolved.recipe) : [];
  const mealLabel = mealName(settings, session.meal);
  const large = amount ? isLargeAmount(item, amount, 'consumption') : false;
  const addedSugarShown = (shown.includes('addedSugar') || (moreOpen && more.includes('addedSugar'))) && item.addedSugarProvenance === 'unavailable';
  const recipe = resolved.recipe;

  const pickUnit = (key: string) => {
    if ((key === 'g') !== (unit === 'g')) setQuantity(key === 'g' ? (amount?.grams ? Math.round(amount.grams) : 100) : 1);
    setUnit(key);
  };

  const addKey = `details:${item.id}`;
  const busy = isPending(addKey);
  const add = async () => {
    if (!amount || busy) return;
    const result = await log({
      key: addKey,
      meal: session.meal,
      date: session.date,
      items: [entryItem(resolved, amount)],
      message: `Added ${item.name} · ${amountText(amount)}`,
      undoneMessage: `Removed ${item.name}`,
      sessionId: session.sid,
      closesAfter: true,
    });
    if (!result) return; // Not saved: the screen stays, with the error toast, and Add works again.
    returnToSearch(session.meal, session.dateQuery);
    back();
  };

  // "Today after adding" on today; "Wed, 16 Dec after adding" on a past date.
  const before = day.status === 'ready' ? dayNutrition(day.value, session.date).nutrition : null;
  const after: Nutrition | null = nutrition ? (before ? sumNutrition([before, nutrition]) : nutrition) : null;
  // Up to three priorities, leaving out those this food adds nothing to (as in the Figma frame, where
  // salmon's 0 g carbs is not previewed). Unknown values stay, since they change what can be known.
  const adds = priorities.filter((k) => !nutrition || nutrition[k].status !== 'complete' || Math.round(nutrition[k].value ?? 0) !== 0);
  const previewKeys = (adds.length ? adds : priorities).slice(0, 3);
  // "Adds 290 kcal · 32 g protein": calories first when they are among the top two (Figma).
  const top = priorities.slice(0, 2);
  const summaryKeys = top.includes('energy') ? ['energy' as const, ...top.filter((k) => k !== 'energy')] : top;
  const summaryParts = nutrition ? summaryKeys.map((k) => nutrientPart(k, nutrition[k])) : [];

  return (
    <TaskScreen
      title={title}
      header={header}
      footer={
        <ActionBar
          summary={nutrition && summaryParts.length ? `Adds ${joinParts(summaryParts, showCalories)} to ${mealLabel}` : undefined}
          action={{ label: already ? `Add again to ${mealLabel}` : `Add to ${mealLabel}`, onClick: () => void add(), busy, disabled: !amount }}
        />
      }
    >
      <div className={shared.indent}>
        <p className={shared.sectionHeading}>{item.name}</p>
        <p className={shared.cardMeta}>{sourceLine(resolved, catalog)}</p>
      </div>
      <Card padding="panel" gap={8} aria-labelledby="portion-title">
        <h2 id="portion-title" className={shared.cardTitle}>
          Portion
        </h2>
        <div className={shared.row}>
          <PortionStepper value={quantity} onChange={setQuantity} step={unit === 'g' ? 10 : 1} min={unit === 'g' ? 1 : 0.25} max={unit === 'g' ? 5000 : 999} />
          {options.length > 1 ? (
            <SelectPill name="Unit" label={unitPillLabel(options, unit)} open={picker === 'unit'} onClick={() => setPicker('unit')} />
          ) : (
            <p className={shared.cardMeta}>{unitPillLabel(options, unit)}</p>
          )}
        </div>
        {unit === 'g' && (
          <SegmentedControl
            label="Grams are"
            options={[
              { value: 'estimated', label: 'Estimated' },
              { value: 'weighed', label: 'Weighed' },
            ]}
            value={measured}
            onChange={setMeasured}
          />
        )}
        <p className={shared.caption}>
          {amount?.grams != null ? `${formatTargetNumber(Math.round(amount.grams * 10) / 10)} g total. ` : ''}
          {item.perGram ? 'Grams are offered because this food has a verified weight.' : 'This food is logged by servings until a gram weight is added.'}
        </p>
        {large && <DataNote tone="warning">This is more than 5 times the usual serving. Check the amount; you can still add it.</DataNote>}
      </Card>
      <Card padding="panel" gap={12}>
        <div className={shared.row}>
        <div className={shared.pillField}>
          <p className={shared.fieldLabel}>Meal</p>
          <SelectPill name="Meal" label={mealLabel} open={picker === 'meal'} onClick={() => setPicker('meal')} />
        </div>
        <div className={shared.pillField}>
          <p className={shared.fieldLabel}>Date</p>
          <SelectPill name="Date" icon="calendar" label={pillDate(session.date, today)} open={picker === 'date'} onClick={() => setPicker('date')} />
        </div>
        </div>
        {already && <p className={shared.caption}>Already logged in {mealLabel}</p>}
      </Card>
      <Card padding="rows" gap={0} aria-labelledby="portion-nutrition">
        <h2 id="portion-nutrition" className={shared.cardTitle}>
          Nutrition for {amount ? amountText(amount).replace(/ \(.*\)$/, '') : 'this portion'}
        </h2>
        {[...shown, ...(moreOpen ? more : [])].map((k) => (
          <NutritionValueRow key={k} nutrient={k} name={NUTRIENT_META[k].name} value={nutrition ? displayValue(k, nutrition[k]) : null} unit={NUTRIENT_META[k].unit} showCalories={showCalories} />
        ))}
        {more.length > 0 && (
          <div>
            <Button styleVariant="tertiary" icon="chevron-down" label={moreOpen ? 'Fewer nutrients' : 'More nutrients'} aria-expanded={moreOpen} onClick={() => setMoreOpen(!moreOpen)} />
          </div>
        )}
      </Card>
      {WITHHELD_NOTES[item.id] && <DataNote tone="info">{WITHHELD_NOTES[item.id]}</DataNote>}
      {addedSugarShown && <DataNote tone="info">{ADDED_SUGAR_NOTE}</DataNote>}
      {recipe && (recipe.substitutions.length > 0 || missing.length > 0) && (
        <DataNote>
          {[
            ...recipe.substitutions.map((s) => `${s.name}: ${s.note}`),
            ...(missing.length ? [`No data for ${missing.join(', ')}, so some totals are incomplete.`] : []),
          ].join(' ')}
        </DataNote>
      )}
      {after && previewKeys.length > 0 && (
        <Card padding="panel" gap={8} tone="focus" aria-labelledby="after-title">
          <h2 id="after-title" className={shared.focusTitle}>
            {dayWords(session.date, today)} after adding
          </h2>
          {previewKeys.map((k) => {
            const m = NUTRIENT_META[k];
            const t = goals.targets[k];
            const from = before ? valueText(displayValue(k, before[k]), m.unit).replace(` ${m.unit}`, '') : '—';
            const to = valueText(displayValue(k, after[k]), m.unit);
            const target =
              !t || t.type === 'none'
                ? ''
                : t.type === 'minimum'
                  ? ` · target ${formatTargetNumber(t.min)} ${m.unit}`
                  : t.type === 'maximum'
                    ? ` · limit ${formatTargetNumber(t.max)} ${m.unit}`
                    : ` · range ${formatTargetNumber(t.min)}–${formatTargetNumber(t.max)} ${m.unit}`;
            return (
              <div key={k} className={shared.focusRow}>
                <strong className={shared.focusName}>{m.name}</strong>
                <span className={shared.focusValue}>
                  {from} → {to}
                  {target}
                </span>
              </div>
            );
          })}
        </Card>
      )}
      <MealPickerSheet open={picker === 'meal'} value={session.meal} onChoose={session.setMeal} onClose={() => setPicker(null)} />
      {picker === 'date' && <DatePickerSheet open value={session.date} onChoose={session.setDate} onClose={() => setPicker(null)} />}
      <UnitPickerSheet open={picker === 'unit'} options={options} value={unit} onChoose={pickUnit} onClose={() => setPicker(null)} />
    </TaskScreen>
  );
}

/**
 * Search keeps the meal and date chosen here (M5 review): when Back lands on Food search, its address
 * takes this screen's meal and date, so the next add goes to the same place.
 */
function returnToSearch(meal: string, date: string | null) {
  if (!(window.history.state as { idx?: number } | null)?.idx) return;
  window.addEventListener(
    'popstate',
    () => {
      const url = new URL(window.location.href);
      if (!url.pathname.endsWith('/log-food')) return;
      url.searchParams.set('meal', meal);
      if (date) url.searchParams.set('date', date);
      else url.searchParams.delete('date');
      if (url.href === window.location.href) return;
      window.history.replaceState(window.history.state, '', url);
      window.dispatchEvent(new PopStateEvent('popstate', { state: window.history.state }));
    },
    { once: true },
  );
}
