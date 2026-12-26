// Today (V2 plan A3, A4, A7 and A8, layout D2): one day's nutrition and food on one page. It replaces the
// V1 Home and Log screens. Everything here comes from the entries stored for the chosen date, so a day
// that is empty, past or partly known shows itself; there is no other switch.
import { useCallback, useId, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import {
  Button,
  CalorieSummary,
  Card,
  FocusCard,
  FoodRow,
  HomeHeader,
  MacroColumns,
  MealCardHeader,
  MealValues,
  TodaysNutrition,
} from '../../components/index.ts';
import { addDays, evaluateTarget } from '../../nutrition/index.ts';
import type { NutrientKey } from '../../nutrition/foodRecord.ts';
import { entriesForDate, repeatSource, type EntryRecord, type MealSlot } from '../../storage/index.ts';
import { useAppData } from '../../app/AppData.tsx';
import { longDate, weekday } from '../../app/dates.ts';
import { amountText, byMeal, dayNutrition, initialOf, mealNutrition, nutritionOf } from '../../app/entries.ts';
import { focusContent } from '../../app/focus.ts';
import { TabScreen } from '../../app/Layout.tsx';
import { dayMealIds, mealForTime, mealIds, mealName } from '../../app/meals.ts';
import { CORE_NUTRIENTS, nutrientPart, nutrientRow, rowParts, visiblePriorities } from '../../app/nutrients.ts';
import { query, useDateParam } from '../../app/params.ts';
import { useKept } from '../../app/useKept.ts';
import { useLiveQuery } from '../../app/useLiveQuery.ts';
import { useOpenSearch, useSessionReturn } from '../../app/useSession.ts';
import { EntryEditSheet } from '../sheets/EntryEditSheet.tsx';
import { DatePickerSheet } from '../sheets/Pickers.tsx';
import { RepeatReviewSheet, repeatTitle } from '../sheets/RepeatReviewSheet.tsx';
import shared from '../screens.module.css';
import { AdditionalNutrients } from './AdditionalNutrients.tsx';
import styles from './Today.module.css';

type RepeatSource = NonNullable<Awaited<ReturnType<typeof repeatSource>>>;

export function Today() {
  const { db, goals, settings, showCalories, today, now } = useAppData();
  const navigate = useNavigate();
  const [date, setDate] = useDateParam(today);
  // Each result carries its date: right after a change of date the last one still belongs to the day before.
  const loaded = useLiveQuery(async () => ({ date, entries: await entriesForDate(db, date) }), [db, date]);
  const entries = loaded.status === 'ready' && loaded.value.date === date ? loaded.value.entries : null;
  const loadedSources = useLiveQuery(
    () => Promise.all(settings.categories.filter((c) => c.status !== 'deleted').map(async (c) => [c.id, await repeatSource(db, c.id, date)] as const)).then((x) => ({ date, meals: new Map(x) })),
    [db, date, settings.categories],
  );
  const sources = loadedSources.status === 'ready' && loadedSources.value.date === date ? loadedSources.value.meals : null;
  const [openMeals, setOpenMeals] = useKept<MealSlot[]>(`meals:${date}`, []);
  const [editing, setEditing] = useState<EntryRecord | null>(null);
  const [repeating, setRepeating] = useState<MealSlot | null>(null);
  const [picking, setPicking] = useState(false);
  const openSearch = useOpenSearch('today');
  const scrollToMeal = useCallback((meal: MealSlot) => {
    requestAnimationFrame(() => document.querySelector(`[data-meal="${meal}"]`)?.scrollIntoView({ block: 'nearest' }));
  }, []);
  useSessionReturn('today', entries !== null, scrollToMeal);

  const isToday = date === today;
  const title = isToday ? 'Today' : date === addDays(today, -1) ? 'Yesterday' : weekday(date);
  const dateQuery = isToday ? null : date;
  const header = (
    <>
      <HomeHeader
        dateLabel={longDate(date)}
        title={title}
        onPreviousDay={() => setDate(addDays(date, -1))}
        onNextDay={() => setDate(addDays(date, 1))}
        onChooseDate={() => setPicking(true)}
        nextDisabled={date >= today}
        onProfile={() => navigate('/profile')}
      />
      {picking && <DatePickerSheet open value={date} onChoose={setDate} onClose={() => setPicking(false)} />}
    </>
  );
  const logLabel = isToday ? 'Log food' : `Log food for ${title === 'Yesterday' ? 'yesterday' : title}`;
  const action = { label: logLabel, onClick: () => openSearch({ meal: isToday ? mealForTime(settings, now()) : mealIds(settings)[0], date: dateQuery }, logLabel) };

  if (!entries) {
    return (
      <TabScreen tab="Today" title={title} action={action}>
        {header}
        {loaded.status === 'error' ? <p className={shared.loading}>Your log could not be read. Reload the app to try again.</p> : null}
      </TabScreen>
    );
  }

  const total = dayNutrition(entries, date).nutrition;
  const meals = byMeal(entries);
  const openNutrient = (nutrient: NutrientKey) => navigate(`/nutrition${query({ nutrient, date: dateQuery })}`);
  const row = (key: NutrientKey) => ({
    ...nutrientRow(key, total, goals.targets[key]),
    outcome: evaluateTarget(total?.[key] ?? null, goals.targets[key] ?? { type: 'none' }).outcome,
    onSelect: () => openNutrient(key),
  });

  return (
    <TabScreen tab="Today" title={title} action={action}>
      {header}
      <TodaysNutrition
        title={isToday ? "Today's nutrition" : 'Nutrition'}
        details={{ label: 'All nutrients', onClick: () => navigate(`/nutrition${query({ date: dateQuery })}`) }}
        emptyNote={total ? undefined : isToday ? 'Nothing recorded yet. Log food to see amounts.' : 'Nothing recorded on this day.'}
        rows={[]}
        more={<AdditionalNutrients total={total} onNutrient={openNutrient} />}
      >
        {showCalories && <CalorieSummary {...row('energy')} />}
        <MacroColumns rows={(['protein', 'carbs', 'fat'] as const).map(row)} />
      </TodaysNutrition>

      <section className={styles.meals} aria-label="Meals">
        {dayMealIds(settings, entries).map((m) => (
          <MealCard
            key={m}
            meal={m}
            date={date}
            entries={meals(m)}
            open={openMeals.includes(m)}
            onOpen={(open) => setOpenMeals(open ? [...openMeals, m] : openMeals.filter((x) => x !== m))}
            source={sources?.get(m)}
            onRepeat={() => setRepeating(m)}
            onAdd={(opener) => openSearch({ meal: m, date: dateQuery }, opener)}
            onFood={setEditing}
          />
        ))}
        <div className={styles.manage}>
          <Button styleVariant="tertiary" label="Manage meals" onClick={() => navigate('/meals')} />
        </div>
      </section>

      {isToday && <Insight entries={entries} date={date} onNutrient={openNutrient} />}

      <EntryEditSheet entry={editing} onClose={() => setEditing(null)} />
      {repeating && sources?.get(repeating) && (
        <RepeatReviewSheet meal={repeating} date={date} source={sources.get(repeating)!} onClose={() => setRepeating(null)} />
      )}
    </TabScreen>
  );
}

interface MealCardProps {
  meal: MealSlot;
  date: string;
  entries: readonly EntryRecord[];
  open: boolean;
  onOpen: (open: boolean) => void;
  /** The latest earlier meal in this category, if there is one. */
  source: RepeatSource | undefined;
  onRepeat: () => void;
  onAdd: (opener: string) => void;
  onFood: (entry: EntryRecord) => void;
}

function MealCard({ meal, date, entries, open, onOpen, source, onRepeat, onAdd, onFood }: MealCardProps) {
  const { goals, settings, showCalories, today } = useAppData();
  const navigate = useNavigate();
  const panel = useId();
  const name = mealName(settings, meal);
  // A deleted meal shows only the food it already has.
  const deleted = settings.categories.find((c) => c.id === meal)?.status === 'deleted';
  const label = `Add food to ${name}`;
  const add = deleted ? undefined : { label, onClick: () => onAdd(label) };
  const repeat = !deleted && source ? <Button styleVariant="tertiary" className={styles.start} label={repeatTitle(name, source.date, today)} onClick={onRepeat} /> : null;

  if (!entries.length) {
    return (
      <Card gap={0} className={styles.headerOnly} aria-label={name} data-meal={meal}>
        <MealCardHeader title={name} summary="Nothing logged yet" add={add} />
        {repeat}
      </Card>
    );
  }
  const total = mealNutrition(entries, date, meal).nutrition!;
  const priorities = visiblePriorities(goals.nutrients, showCalories);
  return (
    <Card padding={open ? 'meal' : 'panel'} gap={0} className={open ? undefined : styles.headerOnly} aria-label={name} data-meal={meal}>
      <MealCardHeader
        title={name}
        summary={`${entries.length} ${entries.length === 1 ? 'food' : 'foods'}`}
        values={<MealValues values={CORE_NUTRIENTS.filter((k) => showCalories || k !== 'energy').map((k) => nutrientPart(k, total[k]))} />}
        toggle={{ expanded: open, controls: panel, onToggle: () => onOpen(!open) }}
        add={add}
      />
      <div id={panel} hidden={!open}>
        {entries.map((e) => (
          <FoodRow
            key={e.id}
            name={e.snapshot.source.name}
            initial={initialOf(e.snapshot.source.name)}
            amount={amountText(e.amount)}
            estimated={e.amount.estimated}
            // The person's first two nutrients, or protein and calories when they follow none.
            values={rowParts(nutritionOf(e), priorities.length ? priorities : ['protein', 'energy'], showCalories)}
            showCalories={showCalories}
            onSelect={() => onFood(e)}
          />
        ))}
        <div className={styles.actions}>
          <Button styleVariant="tertiary" icon="bookmark" label="Save as meal" onClick={() => navigate(`/menu/meals/new${query({ fromDate: date, fromMeal: deleted ? null : meal })}`)} />
          {repeat}
        </div>
      </div>
    </Card>
  );
}

/** At most one factual sentence about the person's first nutrient. With none chosen there is no card. */
function Insight({ entries, date, onNutrient }: { entries: readonly EntryRecord[]; date: string; onNutrient: (key: NutrientKey) => void }) {
  const { goals, settings, showCalories } = useAppData();
  const focus = useMemo(() => {
    if (!visiblePriorities(goals.nutrients, showCalories).length) return null;
    const meals = byMeal(entries);
    return focusContent({
      goal: goals.goal,
      priorities: goals.nutrients,
      targets: goals.targets,
      showCalories,
      day: dayNutrition(entries, date).nutrition,
      meals: dayMealIds(settings, entries)
        .filter((m) => meals(m).length > 0)
        .map((slot) => ({ slot, name: mealName(settings, slot), nutrition: mealNutrition(entries, date, slot).nutrition! })),
    });
  }, [entries, date, goals, settings, showCalories]);
  if (!focus) return null;
  const action = focus.action?.kind === 'details' ? focus.action : null;
  return <FocusCard eyebrow={focus.eyebrow} observation={focus.observation} support={focus.support} action={action ? { label: action.label, onClick: () => onNutrient(action.nutrient) } : undefined} />;
}
