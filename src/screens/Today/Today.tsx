// Today (V2 plan A3, A4, A7 and A8, layout C3): one day's nutrition and food on one page. It replaces the
// V1 Home and Log screens. Everything here comes from the entries stored for the chosen date, so a day
// that is empty, past or partly known shows itself; there is no other switch.
import { useCallback, useId, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { afterSheetStep, BottomSheet, Button, CalorieRing, Card, DateHeader, FoodRow, Icon, IconButton, InsightCard, MacroCards, MealValues, NutrientRow } from '../../components/index.ts';
import { valueWords } from '../../components/shared/nutrientText.ts';
import { addDays, displayValue, evaluateTarget, type Nutrition } from '../../nutrition/index.ts';
import type { NutrientKey } from '../../nutrition/foodRecord.ts';
import { entriesForDate, repeatSource, type EntryRecord, type MealSlot } from '../../storage/index.ts';
import { useAppData } from '../../app/AppData.tsx';
import { longDate, weekday } from '../../app/dates.ts';
import { amountText, byMeal, dayNutrition, mealNutrition, nutritionOf } from '../../app/entries.ts';
import { focusContent } from '../../app/focus.ts';
import { TabScreen } from '../../app/Layout.tsx';
import { dayMealIds, mealForTime, mealIcon, mealIds, mealName } from '../../app/meals.ts';
import { CORE_NUTRIENTS, goalFor, NUTRIENT_GROUPS, NUTRIENT_META, nutrientPart, statusRow, visiblePriorities } from '../../app/nutrients.ts';
import { query, useDateParam } from '../../app/params.ts';
import { useKept } from '../../app/useKept.ts';
import { useLiveQuery } from '../../app/useLiveQuery.ts';
import { useOpenSearch, useSessionReturn } from '../../app/useSession.ts';
import { EntryEditSheet } from '../sheets/EntryEditSheet.tsx';
import { DatePickerPopover } from '../sheets/Pickers.tsx';
import { RepeatReviewSheet, repeatTitle } from '../sheets/RepeatReviewSheet.tsx';
import shared from '../screens.module.css';
import { AdditionalNutrients } from './AdditionalNutrients.tsx';
import styles from './Today.module.css';

/** Today's summary and closed meals leave out the estimate mark (26 Dec 2026). Open meals, foods and details keep it. */
const withoutEstimate = (total: Nutrition, key: NutrientKey) => displayValue(key, { ...total[key], estimated: false });

const foodCount = (n: number) => `${n} ${n === 1 ? 'food' : 'foods'}`;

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
  const openDay = (nutrient?: NutrientKey) => navigate(`/nutrition${query({ nutrient, date: dateQuery })}`);
  const header = (
    <DateHeader
      dateLabel={longDate(date)}
      title={title}
      onPreviousDay={() => setDate(addDays(date, -1))}
      onNextDay={() => setDate(addDays(date, 1))}
      onChooseDate={() => setPicking(!picking)}
      calendarOpen={picking}
      calendar={(anchor) => <DatePickerPopover anchor={anchor} value={date} onChoose={setDate} onClose={() => setPicking(false)} />}
      nextDisabled={date >= today}
      onProfile={() => {
        setPicking(false);
        // After an open calendar's own history step is gone, so one Back returns here.
        if (picking) requestAnimationFrame(() => afterSheetStep(() => navigate('/profile')));
        else navigate('/profile');
      }}
    />
  );
  const logLabel = isToday ? 'Log food' : `Log food for ${title === 'Yesterday' ? 'yesterday' : title}`;
  const add = { label: logLabel, onClick: () => openSearch({ meal: isToday ? mealForTime(settings, now()) : mealIds(settings)[0], date: dateQuery }, logLabel) };

  if (!entries) {
    return (
      <TabScreen tab="Today" title={title} add={add} bleed>
        <section className={styles.nutrition}>
          {header}
          {loaded.status === 'error' ? <p className={shared.loading}>Your log could not be read. Reload the app to try again.</p> : null}
        </section>
      </TabScreen>
    );
  }

  const total = dayNutrition(entries, date).nutrition;
  const meals = byMeal(entries);
  const part = (key: NutrientKey) => ({
    value: total && withoutEstimate(total, key),
    goal: goalFor(key, goals.targets[key]).goal,
    outcome: evaluateTarget(total?.[key] ?? null, goals.targets[key] ?? { type: 'none' }).outcome,
    onSelect: () => openDay(key),
  });
  const core = CORE_NUTRIENTS.filter((k) => showCalories || k !== 'energy');
  const incomplete = entries.filter((e) => core.some((k) => nutritionOf(e)[k].status !== 'complete')).length;

  return (
    <TabScreen tab="Today" title={title} add={add} bleed>
      <section className={styles.nutrition} aria-label={isToday ? "Today's nutrition" : 'Nutrition'}>
        {header}
        {showCalories && <CalorieRing {...part('energy')} />}
        <MacroCards cards={(['carbs', 'protein', 'fat'] as const).map((k) => ({ nutrient: k, name: NUTRIENT_META[k].name, unit: NUTRIENT_META[k].unit, ...part(k) }))} />
        {incomplete > 0 && <p className={styles.incomplete}>{`${foodCount(incomplete)} ${incomplete === 1 ? 'has' : 'have'} unknown values, so totals marked “at least” may be higher.`}</p>}
        <AdditionalNutrients total={total} onNutrient={openDay} onViewAll={() => openDay()} />
      </section>

      <section className={styles.meals} aria-label="Meals">
        <div className={styles.mealsHeading}>
          <h2 className={shared.sectionHeading}>Meals</h2>
          <Button styleVariant="tertiary" label="Manage meals" className={styles.flushEnd} onClick={() => navigate('/meals')} />
        </div>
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
            onNutrient={openDay}
          />
        ))}
      </section>

      <Insight entries={entries} date={date} past={!isToday} onNutrient={openDay} />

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
  onNutrient: (key: NutrientKey) => void;
}

/** Closed: the name and calories only. Open: carbs, protein, fat and fiber, every nutrient on request, and the foods. */
function MealCard({ meal, date, entries, open, onOpen, source, onRepeat, onAdd, onFood, onNutrient }: MealCardProps) {
  const { settings, showCalories, today } = useAppData();
  const navigate = useNavigate();
  const [all, setAll] = useState(false);
  const panel = useId();
  const name = mealName(settings, meal);
  // A deleted meal shows only the food it already has.
  const deleted = settings.categories.find((c) => c.id === meal)?.status === 'deleted';
  const label = `Add food to ${name}`;
  const total = entries.length ? mealNutrition(entries, date, meal).nutrition : null;
  const repeatLabel = !deleted && source ? repeatTitle(name, source.date, today) : null;

  let detail = 'Nothing logged yet';
  if (total) {
    const calories = valueWords(withoutEstimate(total, 'energy'));
    detail = !showCalories ? foodCount(entries.length) : calories.hasUnit ? `${calories.prefix === 'at least' ? 'at least ' : ''}${calories.number} kcal` : 'Calories unknown';
  }

  return (
    <Card gap={0} className={styles.meal} aria-label={name} data-meal={meal}>
      <div className={styles.mealHead}>
        <span className={styles.icon}>
          <Icon name={mealIcon(meal)} />
        </span>
        <div className={styles.mealText}>
          <h3 className={styles.cardName}>
            {total ? (
              <button type="button" className={styles.toggle} aria-expanded={open} aria-controls={panel} onClick={() => onOpen(!open)}>
                {name}
              </button>
            ) : (
              name
            )}
          </h3>
          <p className={shared.cardMeta}>{detail}</p>
        </div>
        {total && <Icon name="chevron-down" size="md" className={open ? styles.chevronOpen : styles.chevron} />}
        {!total && repeatLabel && <Button styleVariant="tertiary" label="Repeat" aria-label={repeatLabel} className={styles.repeat} onClick={onRepeat} />}
        {!deleted && <IconButton icon="plus" label={label} className={styles.mealAdd} onClick={() => onAdd(label)} />}
      </div>
      {total && (
        <div id={panel} hidden={!open}>
          <div className={styles.mealBody}>
            <MealValues values={(['carbs', 'protein', 'fat', 'fiber'] as const).map((k) => nutrientPart(k, total[k]))} />
            <Button styleVariant="tertiary" className={styles.flushStart} label="View all nutrients" aria-label={`View all nutrients in ${name}`} onClick={() => setAll(true)} />
            <div className={styles.foods}>
              {entries.map((e) => (
                <FoodRow
                  key={e.id}
                  name={e.snapshot.source.name}
                  amount={amountText(e.amount)}
                  estimated={e.amount.estimated}
                  values={[nutrientPart(showCalories ? 'energy' : 'protein', nutritionOf(e)[showCalories ? 'energy' : 'protein'])]}
                  showCalories={showCalories}
                  onSelect={() => onFood(e)}
                />
              ))}
            </div>
            <div className={styles.actions}>
              <Button styleVariant="tertiary" label="Save meal" onClick={() => navigate(`/menu/meals/new${query({ fromDate: date, fromMeal: deleted ? null : meal })}`)} />
              {repeatLabel && <Button styleVariant="tertiary" label={repeatLabel} onClick={onRepeat} />}
            </div>
          </div>
          <MealNutrients
            open={all}
            onClose={() => setAll(false)}
            name={name}
            count={entries.length}
            total={total}
            onNutrient={(key) => {
              setAll(false);
              // After the sheet's own history step is gone, so one Back returns to this meal.
              requestAnimationFrame(() => afterSheetStep(() => onNutrient(key)));
            }}
          />
        </div>
      )}
    </Card>
  );
}

/** Every nutrient of one meal. Choosing one opens where it came from that day. */
function MealNutrients({ open, onClose, name, count, total, onNutrient }: { open: boolean; onClose: () => void; name: string; count: number; total: Nutrition; onNutrient: (key: NutrientKey) => void }) {
  const { showCalories } = useAppData();
  return (
    <BottomSheet open={open} onClose={onClose} title={`${name} nutrients`}>
      <div className={shared.stack}>
        <p className={shared.cardMeta}>{`All nutrients from ${foodCount(count)}. ≈ marks an estimate.`}</p>
        {NUTRIENT_GROUPS.map((g) => (
          <section key={g.name} className={styles.group} aria-label={g.name}>
            <h3 className={styles.cardName}>{g.name}</h3>
            {g.keys
              .filter((k) => showCalories || k !== 'energy')
              .map((k) => (
                <NutrientRow key={k} {...statusRow(k, total, undefined)} onSelect={() => onNutrient(k)} />
              ))}
          </section>
        ))}
      </div>
    </BottomSheet>
  );
}

/** At most one factual sentence about the person's first nutrient. With none chosen, or on a past day without food, there is no card. */
function Insight({ entries, date, past, onNutrient }: { entries: readonly EntryRecord[]; date: string; past: boolean; onNutrient: (key: NutrientKey) => void }) {
  const { goals, settings, showCalories } = useAppData();
  const focus = useMemo(() => {
    if (!visiblePriorities(goals.nutrients, showCalories).length || (past && !entries.length)) return null;
    const meals = byMeal(entries);
    return focusContent({
      goal: goals.goal,
      priorities: goals.nutrients,
      targets: goals.targets,
      showCalories,
      past,
      day: dayNutrition(entries, date).nutrition,
      meals: dayMealIds(settings, entries)
        .filter((m) => meals(m).length > 0)
        .map((slot) => ({ slot, name: mealName(settings, slot), nutrition: mealNutrition(entries, date, slot).nutrition! })),
    });
  }, [entries, date, past, goals, settings, showCalories]);
  if (!focus) return null;
  const action = focus.action?.kind === 'details' ? focus.action : null;
  return (
    <div className={styles.insight}>
      <InsightCard eyebrow={focus.eyebrow} observation={focus.observation} support={focus.support} action={action ? { label: action.label, onClick: () => onNutrient(action.nutrient) } : undefined} />
    </div>
  );
}
