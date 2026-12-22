// Food search (Figma: Log food / Search and select — recent). One logging session per opening (M6
// plan 3.1): meal and date pickers, Repeat for this meal, Recent in [Meal] then Recent, My Menu, search
// across foods, recipes and My Menu with history ordering, quick add at the last portion, and Create
// custom food. Search stays open after each add; "[n] added" and Done appear after the first add, and
// Done, X and Back return to where search was opened.
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { ActionBar, Button, Card, EmptyState, FoodRow, SavedMealCard, ScreenHeader, SearchField, SegmentedControl, SelectPill } from '../../components/index.ts';
import { entriesForMeal, lastEntryOf, listMenuItems, recentFoods, recentInMeal, repeatSource, resolveFoodKey, type Catalog, type EntryRecord, type MealSlot, type MenuItemRecord } from '../../storage/index.ts';
import { searchFoods, searchNote, withHistory } from '../../search/searchIndex.ts';
import { useAppData } from '../../app/AppData.tsx';
import { pillDate } from '../../app/dates.ts';
import { amountText, initialOf } from '../../app/entries.ts';
import { catalogOf, useFoodData, type FoodData } from '../../app/FoodData.tsx';
import { SectionLabel, TaskScreen } from '../../app/Layout.tsx';
import { entryItem, portionNutrition, quickAddPortion } from '../../app/logging.ts';
import { mealForTime, mealName } from '../../app/meals.ts';
import { rowParts } from '../../app/nutrients.ts';
import { mealParam, query, safeDate, useQueryParam } from '../../app/params.ts';
import { updateSession, type LoggingSession } from '../../app/session.ts';
import { useToasts } from '../../app/Toasts.tsx';
import { useLeaveSession, useLoggingSession, useSessionEntries } from '../../app/useSession.ts';
import { useLiveQuery } from '../../app/useLiveQuery.ts';
import { useLogAction } from '../../app/useLogAction.ts';
import { resolveAmount } from '../../nutrition/amount.ts';
import { choiceFor, defaultUnitKey } from '../../app/units.ts';
import { DatePickerSheet, MealPickerSheet } from '../sheets/Pickers.tsx';
import { RepeatReviewSheet, repeatTitle } from '../sheets/RepeatReviewSheet.tsx';
import { SavedMealReviewSheet } from '../sheets/SavedMealReviewSheet.tsx';
import { mealSummary } from '../MyMenu/menuSummary.ts';
import shared from '../screens.module.css';
import styles from './FoodSearch.module.css';

const MAX_RESULTS = 30;
const RECENT_LIMIT = 20;

/** Where X goes back to when there is no earlier page in this tab. */
export function originPath(from: string | null, date: string, today: string): string {
  const d = date === today ? null : date;
  if (from === 'log') return `/log${query({ date: d })}`;
  if (from === 'menu') return '/menu';
  return `/${query({ date: d })}`;
}

/**
 * The session's meal and date. Both live in the URL (approved in M5); with no date in the URL the
 * session logs to the date it started on, so a session open across midnight keeps its day.
 */
export function useSessionParams(session: LoggingSession | null) {
  const { settings, today, now } = useAppData();
  const [mealRaw, setMeal] = useQueryParam('meal');
  const [dateRaw, setDate] = useQueryParam('date');
  const [from] = useQueryParam('from');
  const [sid] = useQueryParam('s');
  const meal: MealSlot = mealParam(mealRaw, settings) ?? mealForTime(settings, now());
  const pinned = session && session.pinnedDate <= today ? session.pinnedDate : today;
  const date = dateRaw ? safeDate(dateRaw, today) : pinned;
  return {
    meal,
    date,
    from,
    sid,
    /** The date as written in links: null for the session's own default day. */
    dateQuery: date === pinned ? null : date,
    setMeal: (m: MealSlot) => setMeal(m),
    setDate: (d: string) => setDate(d === pinned ? null : d),
  };
}

export function FoodSearch() {
  const { today, epoch } = useAppData();
  const session = useLoggingSession({ create: true });
  const params = useSessionParams(session);
  const [picker, setPicker] = useState<'meal' | 'date' | null>(null);
  const food = useFoodData();
  const { settings } = useAppData();
  const toasts = useToasts();
  const { count, live } = useSessionEntries(session);
  const leave = useLeaveSession(session, live, originPath(params.from, params.date, today));

  // A restore or Delete all happened since the session began (here or in another tab).
  const stale = Boolean(session && epoch && session.epoch !== epoch);
  useEffect(() => {
    if (stale) toasts.show({ message: 'Your data was restored or deleted, so earlier additions in this search can no longer be undone.' });
  }, [stale, toasts]);

  const footer = count > 0 ? <ActionBar summary={`${count} added`} action={{ label: 'Done', onClick: leave }} /> : undefined;

  return (
    <TaskScreen title="Log food" header={<ScreenHeader title="Log food" leading={{ kind: 'close', onClick: leave }} />} footer={footer}>
      <div className={shared.inline}>
        <SelectPill name="Meal" label={mealName(settings, params.meal)} open={picker === 'meal'} onClick={() => setPicker('meal')} />
        <SelectPill name="Date" icon="calendar" label={pillDate(params.date, today)} open={picker === 'date'} onClick={() => setPicker('date')} />
      </div>
      {session && <SearchSection key={session.id} session={session} food={food} meal={params.meal} date={params.date} dateQuery={params.dateQuery} />}
      <MealPickerSheet open={picker === 'meal'} value={params.meal} onChoose={params.setMeal} onClose={() => setPicker(null)} />
      {picker === 'date' && <DatePickerSheet open value={params.date} onChoose={params.setDate} onClose={() => setPicker(null)} />}
    </TaskScreen>
  );
}

function SearchSection({ session, food, meal, date, dateQuery }: { session: LoggingSession; food: ReturnType<typeof useFoodData>; meal: MealSlot; date: string; dateQuery: string | null }) {
  // The text is kept in the session, so coming back from Food details shows the same results.
  const [text, setTextState] = useState(session.text);
  const setText = (t: string) => {
    setTextState(t);
    updateSession(session.id, (s) => ({ ...s, text: t }));
  };
  return (
    <>
      {food.status !== 'failed' && <SearchField value={text} onChange={setText} placeholder="Search foods, meals and recipes" />}
      {food.status === 'ready' ? (
        <SearchBody data={food.data} session={session} meal={meal} date={date} dateQuery={dateQuery} text={text} />
      ) : food.status === 'failed' && food.mismatch ? (
        <EmptyState title="The app was updated" message="This screen has an older version of the app than the food database. Reload to use the latest version. Your log is safe." actions={[{ label: 'Reload', onClick: () => window.location.reload() }]} />
      ) : food.status === 'failed' ? (
        <EmptyState title="Food data didn't load" message="The food database could not be loaded. Check your connection and try again. Your log is safe." actions={[{ label: 'Try again', onClick: food.retry }]} />
      ) : (
        // The field already takes typing while the foods load; results follow once they are ready.
        <p className={shared.loading} role="status">
          Loading foods…
        </p>
      )}
    </>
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

function SearchBody({ data, session, meal, date, dateQuery, text }: { data: FoodData; session: LoggingSession; meal: MealSlot; date: string; dateQuery: string | null; text: string }) {
  const { db, goals, settings, showCalories, today } = useAppData();
  const navigate = useNavigate();
  const { log, isPending } = useLogAction();
  const [tab, setTabState] = useState<'recent' | 'menu'>(session.tab);
  const setTab = (t: 'recent' | 'menu') => {
    setTabState(t);
    updateSession(session.id, (s) => ({ ...s, tab: t }));
  };
  const [review, setReview] = useState<MenuItemRecord | null>(null);
  const [repeatOpen, setRepeatOpen] = useState(false);
  const menu = useLiveQuery(() => Promise.all([listMenuItems(db, 'meal'), listMenuItems(db, 'recipe'), listMenuItems(db, 'custom-food')]).then((x) => x.flat()), [db]);
  const menuItems = useMemo(() => (menu.status === 'ready' ? menu.value : []), [menu]);
  // Search, Recent and quick add show active items only. A saved meal resolves its foods with archived
  // items too (they still hold their data), as My Menu and Repeat do.
  const catalog: Catalog = useMemo(() => catalogOf(data, menuItems), [data, menuItems]);
  const archived = useLiveQuery(() => Promise.all([listMenuItems(db, 'recipe', 'archived'), listMenuItems(db, 'custom-food', 'archived')]).then((x) => x.flat()), [db]);
  const mealCatalog: Catalog = useMemo(() => catalogOf(data, [...menuItems, ...(archived.status === 'ready' ? archived.value : [])]), [data, menuItems, archived]);
  const q = text.trim();
  const mealLabel = mealName(settings, meal);
  const link = (path: string, extra: Record<string, string | null> = {}) => `${path}${query({ meal, date: dateQuery, s: session.id, ...extra })}`;

  // Foods already in the destination meal on the session's date ("Already logged in Lunch").
  const destination = useLiveQuery(() => entriesForMeal(db, date, meal), [db, date, meal]);
  const logged = useMemo(() => new Set(destination.status === 'ready' ? destination.value.map((e) => e.foodKey) : []), [destination]);

  const recent = useLiveQuery(async () => {
    const inMeal = await recentInMeal(db, meal, today);
    const rest = await recentFoods(db, today, new Set(inMeal.map((r) => r.foodKey)));
    return { inMeal: inMeal.map((r) => r.latest), rest: rest.map((r) => r.latest) };
  }, [db, today, meal]);

  const source = useLiveQuery(() => repeatSource(db, meal, date), [db, meal, date]);

  const results = useLiveQuery(async () => {
    if (!q) return [];
    const found = searchFoods(data.index, q).slice(0, MAX_RESULTS);
    const withLast = await Promise.all(found.map(async (r) => ({ ...r, last: await lastEntryOf(db, r.id) })));
    const ordered = withHistory(withLast, (id) => withLast.find((x) => x.id === id)?.last !== undefined);
    const ownMatches = menuItems.filter((m) => m.kind !== 'meal' && m.name.toLowerCase().includes(q.toLowerCase()));
    const own = await Promise.all(ownMatches.map(async (m) => ({ id: m.id, match: 'text' as const, last: await lastEntryOf(db, m.id) })));
    return [...own, ...ordered];
  }, [db, q, data, menuItems]);

  const toRow = (key: string, last: EntryRecord | undefined, note?: string): Row | null => {
    const already = logged.has(key) ? `Already logged in ${mealLabel}` : undefined;
    const notes = [note, already].filter(Boolean).join(' · ') || undefined;
    const quick = last ? quickAddPortion(last, catalog) : null;
    if (quick) return { key, name: quick.resolved.item.name, amount: `Last: ${amountText(quick.amount)}`, note: notes, nutrition: portionNutrition(quick.resolved.item, quick.amount), quick };
    const resolved = resolveFoodKey(key, catalog);
    if (!resolved.ok) return null;
    const unit = defaultUnitKey(resolved.item);
    try {
      const amount = resolveAmount(resolved.item, { quantity: 1, unit: choiceFor(resolved.item, unit) });
      return { key, name: resolved.item.name, amount: amountText(amount), note: notes, nutrition: portionNutrition(resolved.item, amount) };
    } catch {
      return { key, name: resolved.item.name, amount: 'Choose a portion', note: notes, nutrition: null };
    }
  };

  const openDetails = (key: string) => navigate(link(`/log-food/food/${encodeURIComponent(key)}`));

  const quickAdd = (row: Row) => {
    if (!row.quick) return;
    const portion = amountText(row.quick.amount);
    void log({
      key: row.key,
      meal,
      date,
      items: [entryItem(row.quick.resolved, row.quick.amount)],
      message: `Added ${row.name} · ${portion}`,
      undoneMessage: `Removed ${row.name}`,
      sessionId: session.id,
      repeatGuard: true,
    });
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
          quickAdd={
            r.quick
              ? {
                  label: logged.has(r.key) ? `Add ${r.name} again, ${amountText(r.quick.amount)}` : `Quick add ${r.name}, ${amountText(r.quick.amount)}`,
                  onClick: () => quickAdd(r),
                  disabled: isPending(r.key),
                }
              : undefined
          }
        />
      ))}
    </Card>
  );

  const createFooter = (
    <div className={`${shared.inline} ${shared.indent}`}>
      <p className={shared.cardMeta}>Can't find a food?</p>
      <Button styleVariant="tertiary" icon="plus" label="Create custom food" onClick={() => navigate(link('/menu/custom/new', { log: '1' }))} />
    </div>
  );

  const repeat = source.status === 'ready' && source.value ? source.value : null;
  const repeatAlready = repeat ? repeat.entries.every((e) => logged.has(e.foodKey)) : false;
  const repeatRow = repeat && (
    <Card padding="list" gap={0}>
      <FoodRow
        name={repeatTitle(mealLabel, repeat.date, today)}
        amount={`${repeat.entries.length} ${repeat.entries.length === 1 ? 'food' : 'foods'} · review before adding`}
        note={repeatAlready ? `Already logged in ${mealLabel}` : undefined}
        onSelect={() => setRepeatOpen(true)}
      />
    </Card>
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
              <MealCard key={m.id} meal={m} catalog={mealCatalog} onLog={() => setReview(m)} />
            ))}
          </>
        )}
        {results.status === 'ready' && rows.length === 0 && meals.length === 0 ? (
          <EmptyState
            title={`No match for “${q}”`}
            message="Add it yourself: a custom food from a label, or a recipe from ingredients."
            actions={[
              { label: 'Create custom food', icon: 'plus', onClick: () => navigate(link('/menu/custom/new', { log: '1', name: q })) },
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
    const inMeal = recent.status === 'ready' ? recent.value.inMeal.map((e) => toRow(e.foodKey, e)).filter((r): r is Row => r !== null).slice(0, RECENT_LIMIT) : [];
    const rest = recent.status === 'ready' ? recent.value.rest.map((e) => toRow(e.foodKey, e)).filter((r): r is Row => r !== null).slice(0, Math.max(0, RECENT_LIMIT - inMeal.length)) : [];
    body = (
      <>
        {repeatRow}
        {inMeal.length > 0 && (
          <>
            <SectionLabel>Recent in {mealLabel}</SectionLabel>
            {renderRows(inMeal)}
          </>
        )}
        {(rest.length > 0 || inMeal.length === 0) && <SectionLabel>Recent</SectionLabel>}
        {recent.status === 'ready' && rest.length === 0 && inMeal.length === 0 ? (
          <p className={`${shared.cardMeta} ${shared.indent}`}>Foods you log appear here, ready to add again at the same portion. Search to find your first food.</p>
        ) : (
          rest.length > 0 && renderRows(rest)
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
          actions={[{ label: 'Create custom food', icon: 'plus', onClick: () => navigate(link('/menu/custom/new', { log: '1' })) }]}
        />
      ) : (
        <>
          {meals.length > 0 && <SectionLabel>Saved meals</SectionLabel>}
          {meals.map((m) => (
            <MealCard key={m.id} meal={m} catalog={mealCatalog} onLog={() => setReview(m)} />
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
      <SavedMealReviewSheet meal={review} catalog={mealCatalog} session={{ meal, date, id: session.id }} onClose={() => setReview(null)} />
      {repeatOpen && repeat && <RepeatReviewSheet meal={meal} date={date} source={repeat} sessionId={session.id} onClose={() => setRepeatOpen(false)} />}
    </>
  );
}

function MealCard({ meal, catalog, onLog }: { meal: MenuItemRecord; catalog: Catalog; onLog: () => void }) {
  const { goals, settings, showCalories } = useAppData();
  const s = mealSummary(meal, catalog, goals.nutrients, settings);
  return <SavedMealCard name={meal.name} foods={s.foods} calories={s.calories} nutrients={s.nutrients} showCalories={showCalories} tags={s.tags} onLog={onLog} onOpen={onLog} />;
}
