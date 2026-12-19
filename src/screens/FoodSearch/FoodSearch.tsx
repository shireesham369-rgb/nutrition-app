// Food search (Figma: Log food / Search and select — recent). Meal and date pickers, Recent and
// My Menu, search across foods, recipes and My Menu, quick add at the last portion, and Create custom
// food. Search stays open after each add; X returns to where it was opened.
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { Button, Card, EmptyState, FoodRow, SavedMealCard, ScreenHeader, SearchField, SegmentedControl, SelectPill } from '../../components/index.ts';
import { lastEntryOf, listMenuItems, recentFoods, resolveFoodKey, undo, type Catalog, type MealSlot, type MenuItemRecord } from '../../storage/index.ts';
import { searchFoods, searchNote } from '../../search/searchIndex.ts';
import { useAppData } from '../../app/AppData.tsx';
import { pillDate } from '../../app/dates.ts';
import { amountText, initialOf } from '../../app/entries.ts';
import { catalogOf, useFoodData, type FoodData } from '../../app/FoodData.tsx';
import { SectionLabel, TaskScreen } from '../../app/Layout.tsx';
import { entryItem, logItems, newTap, portionNutrition, quickAddPortion } from '../../app/logging.ts';
import { mealForTime, mealName } from '../../app/meals.ts';
import { rowParts } from '../../app/nutrients.ts';
import { mealParam, query, safeDate, useQueryParam } from '../../app/params.ts';
import { useToasts } from '../../app/Toasts.tsx';
import { useLiveQuery } from '../../app/useLiveQuery.ts';
import { resolveAmount } from '../../nutrition/amount.ts';
import { choiceFor, defaultUnitKey } from '../../app/units.ts';
import { DatePickerSheet, MealPickerSheet } from '../sheets/Pickers.tsx';
import { SavedMealReviewSheet } from '../sheets/SavedMealReviewSheet.tsx';
import { mealSummary } from '../MyMenu/menuSummary.ts';
import shared from '../screens.module.css';
import styles from './FoodSearch.module.css';

const MAX_RESULTS = 30;

/** Where X goes back to when there is no earlier page in this tab. */
export function originPath(from: string | null, date: string, today: string): string {
  const d = date === today ? null : date;
  if (from === 'log') return `/log${query({ date: d })}`;
  if (from === 'menu') return '/menu';
  return `/${query({ date: d })}`;
}

export function useSessionParams() {
  const { settings, today, now } = useAppData();
  const [mealRaw, setMeal] = useQueryParam('meal');
  const [dateRaw, setDate] = useQueryParam('date');
  const [from] = useQueryParam('from');
  const meal: MealSlot = mealParam(mealRaw) ?? mealForTime(settings, now());
  const date = safeDate(dateRaw, today);
  return { meal, date, from, setMeal: (m: MealSlot) => setMeal(m), setDate: (d: string) => setDate(d === today ? null : d) };
}

export function FoodSearch() {
  const { today } = useAppData();
  const navigate = useNavigate();
  const session = useSessionParams();
  const [picker, setPicker] = useState<'meal' | 'date' | null>(null);
  const [text, setText] = useState('');
  const food = useFoodData();
  const { settings } = useAppData();

  const close = () => {
    if ((window.history.state as { idx?: number } | null)?.idx) navigate(-1);
    else navigate(originPath(session.from, session.date, today));
  };

  return (
    <TaskScreen title="Log food" header={<ScreenHeader title="Log food" leading={{ kind: 'close', onClick: close }} />}>
      <div className={shared.inline}>
        <SelectPill name="Meal" label={mealName(settings, session.meal)} open={picker === 'meal'} onClick={() => setPicker('meal')} />
        <SelectPill name="Date" icon="calendar" label={pillDate(session.date, today)} open={picker === 'date'} onClick={() => setPicker('date')} />
      </div>
      {food.status !== 'failed' && <SearchField value={text} onChange={setText} placeholder="Search foods, meals and recipes" />}
      {food.status === 'ready' ? (
        <SearchBody data={food.data} meal={session.meal} date={session.date} text={text} />
      ) : food.status === 'failed' ? (
        <EmptyState title="Food data didn't load" message="The food database could not be loaded. Check your connection and try again. Your log is safe." actions={[{ label: 'Try again', onClick: food.retry }]} />
      ) : (
        // The field already takes typing while the foods load; results follow once they are ready.
        <p className={shared.loading} role="status">
          Loading foods…
        </p>
      )}
      <MealPickerSheet open={picker === 'meal'} value={session.meal} onChoose={session.setMeal} onClose={() => setPicker(null)} />
      {picker === 'date' && <DatePickerSheet open value={session.date} onChoose={session.setDate} onClose={() => setPicker(null)} />}
    </TaskScreen>
  );
}

interface Row {
  key: string;
  name: string;
  amount: string;
  note?: string;
  nutrition: ReturnType<typeof portionNutrition>;
  quick?: ReturnType<typeof quickAddPortion>;
}

function SearchBody({ data, meal, date, text }: { data: FoodData; meal: MealSlot; date: string; text: string }) {
  const { db, goals, showCalories, today, writeContext, now } = useAppData();
  const navigate = useNavigate();
  const toasts = useToasts();
  const [tab, setTab] = useState<'recent' | 'menu'>('recent');
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());
  const [review, setReview] = useState<MenuItemRecord | null>(null);
  const menu = useLiveQuery(() => Promise.all([listMenuItems(db, 'meal'), listMenuItems(db, 'recipe'), listMenuItems(db, 'custom-food')]).then((x) => x.flat()), [db]);
  const menuItems = useMemo(() => (menu.status === 'ready' ? menu.value : []), [menu]);
  const catalog: Catalog = useMemo(() => catalogOf(data, menuItems), [data, menuItems]);
  const q = text.trim();

  const recent = useLiveQuery(async () => {
    const list = await recentFoods(db, today);
    return list.slice(0, 20).map((r) => r.latest);
  }, [db, today]);

  const results = useLiveQuery(async () => {
    if (!q) return [];
    const found = searchFoods(data.index, q).slice(0, MAX_RESULTS);
    const ownMatches = menuItems.filter((m) => m.kind !== 'meal' && m.name.toLowerCase().includes(q.toLowerCase())).map((m) => ({ id: m.id, match: 'text' as const }));
    const ids = [...ownMatches, ...found];
    return Promise.all(ids.map(async (r) => ({ id: r.id, match: r.match, last: await lastEntryOf(db, r.id) })));
  }, [db, q, data, menuItems]);

  const toRow = (key: string, last: Awaited<ReturnType<typeof lastEntryOf>>, note?: string): Row | null => {
    const quick = last ? quickAddPortion(last, catalog) : null;
    if (quick) return { key, name: quick.resolved.item.name, amount: `Last: ${amountText(quick.amount)}`, note, nutrition: portionNutrition(quick.resolved.item, quick.amount), quick };
    const resolved = resolveFoodKey(key, catalog);
    if (!resolved.ok) return null;
    const unit = defaultUnitKey(resolved.item);
    try {
      const amount = resolveAmount(resolved.item, { quantity: 1, unit: choiceFor(resolved.item, unit) });
      return { key, name: resolved.item.name, amount: amountText(amount), note, nutrition: portionNutrition(resolved.item, amount) };
    } catch {
      return { key, name: resolved.item.name, amount: 'Choose a portion', note, nutrition: null };
    }
  };

  const openDetails = (key: string) => navigate(`/log-food/food/${encodeURIComponent(key)}${query({ meal, date: date === today ? null : date })}`);

  const quickAdd = async (row: Row) => {
    if (!row.quick || pending.has(row.key)) return;
    const tap = newTap(now());
    setPending((p) => new Set(p).add(row.key));
    try {
      const result = await logItems(db, writeContext(), tap, meal, date, [entryItem(row.quick.resolved, row.quick.amount)]);
      toasts.show({
        message: `Added ${row.name} · ${amountText(row.quick.amount)}`,
        action: { label: 'Undo', onClick: () => void undo(db, writeContext(), result.undo).catch((e) => toasts.showError(e)) },
      });
    } catch (e) {
      toasts.showError(e);
    } finally {
      setPending((p) => {
        const n = new Set(p);
        n.delete(row.key);
        return n;
      });
    }
  };

  const renderRows = (rows: Row[]) => (
    <Card padding="list" gap={0}>
      {rows.map((r) => (
        <FoodRow
          key={r.key}
          name={r.name}
          initial={initialOf(r.name)}
          amount={r.amount}
          note={r.note}
          values={rowParts(r.nutrition, goals.nutrients, showCalories)}
          showCalories={showCalories}
          onSelect={() => openDetails(r.key)}
          quickAdd={r.quick ? { label: `Quick add ${r.name}, ${amountText(r.quick.amount)}`, onClick: () => void quickAdd(r), disabled: pending.has(r.key) } : undefined}
        />
      ))}
    </Card>
  );

  const createFooter = (
    <div className={`${shared.inline} ${shared.indent}`}>
      <p className={shared.cardMeta}>Can't find a food?</p>
      <Button styleVariant="tertiary" icon="plus" label="Create custom food" onClick={() => navigate(`/menu/custom/new${query({ log: '1', meal, date: date === today ? null : date })}`)} />
    </div>
  );

  let body;
  if (q) {
    const note = searchNote(data.notes, q);
    const rows = results.status === 'ready' ? results.value.map((r) => toRow(r.id, r.last, r.match === 'closest-name' ? data.foods.get(r.id)?.alias?.closest?.note : undefined)).filter((r): r is Row => r !== null) : [];
    const meals = menuItems.filter((m) => m.kind === 'meal' && m.name.toLowerCase().includes(q.toLowerCase()));
    body = (
      <>
        {note && <p className={shared.cardMeta}>{note}</p>}
        {meals.length > 0 && (
          <>
            <SectionLabel>Saved meals</SectionLabel>
            {meals.map((m) => (
              <MealCard key={m.id} meal={m} catalog={catalog} onLog={() => setReview(m)} />
            ))}
          </>
        )}
        {results.status === 'ready' && rows.length === 0 && meals.length === 0 ? (
          <EmptyState
            title={`No match for “${q}”`}
            message="Add it yourself: a custom food from a label, or a recipe from ingredients."
            actions={[
              { label: 'Create custom food', icon: 'plus', onClick: () => navigate(`/menu/custom/new${query({ log: '1', meal, date: date === today ? null : date, name: q })}`) },
              { label: 'Create recipe', icon: 'plus', onClick: () => navigate(`/menu/recipes/new${query({ name: q })}`) },
            ]}
          />
        ) : (
          rows.length > 0 && (
            <>
              <SectionLabel>Foods and recipes</SectionLabel>
              {renderRows(rows)}
            </>
          )
        )}
        {createFooter}
      </>
    );
  } else if (tab === 'recent') {
    const rows = recent.status === 'ready' ? recent.value.map((e) => toRow(e.foodKey, e)).filter((r): r is Row => r !== null) : [];
    body = (
      <>
        <SectionLabel>Recent and frequent foods</SectionLabel>
        {recent.status === 'ready' && rows.length === 0 ? (
          <p className={`${shared.cardMeta} ${shared.indent}`}>Foods you log appear here, ready to add again at the same portion. Search to find your first food.</p>
        ) : (
          renderRows(rows)
        )}
        {createFooter}
      </>
    );
  } else {
    const meals = menuItems.filter((m) => m.kind === 'meal');
    const foods = menuItems.filter((m) => m.kind !== 'meal');
    const rows = foods.map((m) => toRow(m.id, undefined)).filter((r): r is Row => r !== null);
    body =
      menuItems.length === 0 ? (
        <EmptyState
          title="My Menu is empty"
          message="Saved meals, recipes and custom foods appear here. You can log anything without them."
          actions={[{ label: 'Create custom food', icon: 'plus', onClick: () => navigate(`/menu/custom/new${query({ log: '1', meal, date: date === today ? null : date })}`) }]}
        />
      ) : (
        <>
          {meals.length > 0 && <SectionLabel>Saved meals</SectionLabel>}
          {meals.map((m) => (
            <MealCard key={m.id} meal={m} catalog={catalog} onLog={() => setReview(m)} />
          ))}
          {rows.length > 0 && <SectionLabel>Recipes and custom foods</SectionLabel>}
          {rows.length > 0 && renderRows(rows)}
        </>
      );
  }

  return (
    <>
      {!q && (
        <SegmentedControl
          label="Show"
          options={[
            { value: 'recent', label: 'Recent' },
            { value: 'menu', label: 'My Menu' },
          ]}
          value={tab}
          onChange={setTab}
        />
      )}
      <div className={styles.body}>{body}</div>
      <SavedMealReviewSheet meal={review} catalog={catalog} session={{ meal, date }} onClose={() => setReview(null)} />
    </>
  );
}

function MealCard({ meal, catalog, onLog }: { meal: MenuItemRecord; catalog: Catalog; onLog: () => void }) {
  const { goals, settings, showCalories } = useAppData();
  const s = mealSummary(meal, catalog, goals.nutrients, settings);
  return <SavedMealCard name={meal.name} foods={s.foods} calories={s.calories} nutrients={s.nutrients} showCalories={showCalories} tags={s.tags} onLog={onLog} onOpen={onLog} />;
}
