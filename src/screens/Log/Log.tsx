// Log diary (Figma: Log / Daily diary — populated). Day totals, four meal cards with Add food, Save as
// meal on meals with food, Repeat on empty meals with an earlier meal in that slot (approved 19 Dec,
// decision 3), and entry rows that open the entry edit sheet.
import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router';
import { Button, Card, FoodRow, HomeHeader, MealCardHeader } from '../../components/index.ts';
import { joinParts, type SummaryPart } from '../../components/shared/nutrientText.ts';
import { addDays } from '../../nutrition/index.ts';
import { entriesForDate, repeatSource, type EntryRecord, type MealSlot } from '../../storage/index.ts';
import { useAppData } from '../../app/AppData.tsx';
import { longDate } from '../../app/dates.ts';
import { amountText, byMeal, dayNutrition, initialOf, mealNutrition, nutritionOf } from '../../app/entries.ts';
import { TabScreen } from '../../app/Layout.tsx';
import { dayMealIds, mealName } from '../../app/meals.ts';
import { rowParts } from '../../app/nutrients.ts';
import { query, useDateParam } from '../../app/params.ts';
import { useLiveQuery } from '../../app/useLiveQuery.ts';
import { useOpenSearch, useSessionReturn } from '../../app/useSession.ts';
import { EntryEditSheet } from '../sheets/EntryEditSheet.tsx';
import { RepeatReviewSheet, repeatTitle } from '../sheets/RepeatReviewSheet.tsx';
import shared from '../screens.module.css';
import styles from './Log.module.css';

const foods = (n: number) => `${n} ${n === 1 ? 'food' : 'foods'}`;

export function Log() {
  const { db, goals, settings, showCalories, today } = useAppData();
  const navigate = useNavigate();
  const [date, setDate] = useDateParam(today);
  const entries = useLiveQuery(() => entriesForDate(db, date), [db, date]);
  const [editing, setEditing] = useState<EntryRecord | null>(null);
  const [repeating, setRepeating] = useState<MealSlot | null>(null);
  const sources = useLiveQuery(() => Promise.all(settings.categories.map(async (c) => [c.id, await repeatSource(db, c.id, date)] as const)).then((x) => new Map(x)), [db, date, settings.categories]);
  const openSearch = useOpenSearch('log');
  const scrollToMeal = useCallback((meal: MealSlot) => {
    requestAnimationFrame(() => document.querySelector(`[data-meal="${meal}"]`)?.scrollIntoView({ block: 'start' }));
  }, []);
  useSessionReturn('log', entries.status === 'ready', scrollToMeal);

  const header = (
    <HomeHeader
      dateLabel={longDate(date)}
      title="Log"
      onPreviousDay={() => setDate(addDays(date, -1))}
      onNextDay={() => setDate(addDays(date, 1))}
      nextDisabled={date >= today}
      onProfile={() => navigate('/profile')}
    />
  );
  if (entries.status !== 'ready') {
    return (
      <TabScreen tab="Log" title="Log">
        {header}
      </TabScreen>
    );
  }
  const list = entries.value;
  const meals = byMeal(list);
  const shown = dayMealIds(settings, list);
  const day = dayNutrition(list, date).nutrition;
  const mealCount = shown.filter((m) => meals(m).length).length;
  const estimated = list.filter((e) => e.amount.estimated).length;
  const dayParts = rowParts(day, goals.nutrients, showCalories);
  const dateQuery = date === today ? null : date;

  return (
    <TabScreen tab="Log" title="Log">
      {header}
      <Card padding="summary" gap={4} aria-label="Day total">
        {list.length === 0 ? (
          <>
            <p className={shared.cardTitle}>No entries yet</p>
            <p className={shared.cardMeta}>Add food under a meal to start this day's log.</p>
          </>
        ) : (
          <>
            <p className={shared.cardTitle}>{dayParts.length ? joinParts(dayParts, showCalories) : `${foods(list.length)} logged`}</p>
            <p className={shared.cardMeta}>
              {foods(list.length)} in {mealCount} {mealCount === 1 ? 'meal' : 'meals'}
              {estimated ? ` · ${estimated} estimated ${estimated === 1 ? 'portion' : 'portions'}` : ''}
            </p>
          </>
        )}
      </Card>
      {shown.map((m) => {
        const items = meals(m);
        const name = mealName(settings, m);
        const total = items.length ? mealNutrition(list, date, m).nutrition : null;
        const summary: string | SummaryPart[] = items.length ? [foods(items.length), ...rowParts(total, goals.nutrients, showCalories)] : 'Nothing logged yet';
        const add = () => openSearch({ meal: m, date: dateQuery }, `Add food to ${name}`);
        const source = !items.length && sources.status === 'ready' ? sources.value.get(m) : undefined;
        return (
          <Card key={m} padding={items.length ? 'meal' : 'panel'} gap={0} className={items.length ? undefined : styles.emptyMeal} aria-label={name} data-meal={m}>
            <MealCardHeader title={name} summary={summary} showCalories={showCalories} add={{ label: `Add food to ${name}`, onClick: add }} />
            {source && (
              <div className={shared.footerRow}>
                <Button styleVariant="tertiary" label={repeatTitle(name, source.date, today)} onClick={() => setRepeating(m)} />
              </div>
            )}
            {items.map((e) => (
              <FoodRow
                key={e.id}
                name={e.snapshot.source.name}
                initial={initialOf(e.snapshot.source.name)}
                amount={amountText(e.amount)}
                estimated={e.amount.estimated}
                values={rowParts(nutritionOf(e), goals.nutrients, showCalories)}
                showCalories={showCalories}
                onSelect={() => setEditing(e)}
              />
            ))}
            {items.length > 0 && (
              <div className={shared.footerRow}>
                <Button styleVariant="tertiary" icon="bookmark" label="Save as meal" onClick={() => navigate(`/menu/meals/new${query({ fromDate: date, fromMeal: m })}`)} />
              </div>
            )}
          </Card>
        );
      })}
      <EntryEditSheet entry={editing} onClose={() => setEditing(null)} />
      {repeating && sources.status === 'ready' && sources.value.get(repeating) && (
        <RepeatReviewSheet meal={repeating} date={date} source={sources.value.get(repeating)!} onClose={() => setRepeating(null)} />
      )}
    </TabScreen>
  );
}
