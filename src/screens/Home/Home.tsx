// Home (Figma: Home / Default and Home / Empty). Today's tracked nutrients, the Focus card, the meal
// summary and "Log food". Nothing logged shows targets with no bars, never 0 as an achievement.
import { useNavigate } from 'react-router';
import { FocusCard, FoodLogSummary, HomeHeader, TodaysNutrition, type NutrientRowProps } from '../../components/index.ts';
import { addDays } from '../../nutrition/index.ts';
import type { NutrientKey } from '../../nutrition/foodRecord.ts';
import { entriesForDate } from '../../storage/index.ts';
import { useAppData } from '../../app/AppData.tsx';
import { longDate, weekday } from '../../app/dates.ts';
import { byMeal, dayNutrition, mealNutrition } from '../../app/entries.ts';
import { focusContent } from '../../app/focus.ts';
import { TabScreen } from '../../app/Layout.tsx';
import { dayMealIds, mealForTime, mealName } from '../../app/meals.ts';
import { nutrientRow, visiblePriorities } from '../../app/nutrients.ts';
import { query, useDateParam } from '../../app/params.ts';
import { useLiveQuery } from '../../app/useLiveQuery.ts';
import { useOpenSearch, useSessionReturn } from '../../app/useSession.ts';
import styles from '../screens.module.css';

const MACROS: ReadonlySet<NutrientKey> = new Set(['protein', 'carbs', 'fat']);

export function Home() {
  const { db, goals, settings, showCalories, today, now } = useAppData();
  const navigate = useNavigate();
  const [date, setDate] = useDateParam(today);
  const entries = useLiveQuery(() => entriesForDate(db, date), [db, date]);
  const openSearch = useOpenSearch('home');
  useSessionReturn('home', entries.status === 'ready');

  const title = date === today ? 'Today' : date === addDays(today, -1) ? 'Yesterday' : weekday(date);
  const header = (
    <HomeHeader
      dateLabel={longDate(date)}
      title={title}
      onPreviousDay={() => setDate(addDays(date, -1))}
      onNextDay={() => setDate(addDays(date, 1))}
      nextDisabled={date >= today}
      onProfile={() => navigate('/profile')}
    />
  );
  if (entries.status !== 'ready') {
    return (
      <TabScreen tab="Home" title={title}>
        {header}
        {entries.status === 'error' ? <p className={styles.loading}>Your log could not be read. Reload the app to try again.</p> : null}
      </TabScreen>
    );
  }

  const list = entries.value;
  const day = dayNutrition(list, date);
  const meals = byMeal(list);
  const logged = dayMealIds(settings, list).filter((m) => meals(m).length > 0);
  const priorities = visiblePriorities(goals.nutrients, showCalories);
  const total = day.nutrition;

  const focus = focusContent({
    goal: goals.goal,
    priorities: goals.nutrients,
    targets: goals.targets,
    showCalories,
    day: total,
    meals: logged.map((slot) => ({ slot, name: mealName(settings, slot), nutrition: mealNutrition(list, date, slot).nutrition! })),
  });

  const logFood = () => openSearch({ meal: date === today ? mealForTime(settings, now()) : 'breakfast', date: date === today ? null : date }, 'Log food');
  const rows: NutrientRowProps[] = priorities.filter((k) => k !== 'energy').map((k) => nutrientRow(k, total, goals.targets[k]));
  const calories = priorities.includes('energy') ? nutrientRow('energy', total, goals.targets.energy) : undefined;
  const allMacros = rows.length > 0 && priorities.filter((k) => k !== 'energy').every((k) => MACROS.has(k));

  return (
    <TabScreen tab="Home" title={title}>
      {header}
      {date === today && (
      <FocusCard
        eyebrow={focus.eyebrow}
        observation={focus.observation}
        support={focus.support}
        action={
          focus.action
            ? {
                label: focus.action.label,
                onClick: () =>
                  focus.action!.kind === 'details'
                    ? navigate(`/nutrition${query({ nutrient: focus.action!.nutrient, date: date === today ? null : date })}`)
                    : navigate('/profile'),
              }
            : undefined
        }
      />
      )}
      {list.length === 0 ? (
        <FoodLogSummary state="empty" onLogFood={logFood} />
      ) : (
        <FoodLogSummary
          state="logged"
          title={`${list.length} ${list.length === 1 ? 'food' : 'foods'} logged`}
          meals={logged.map((m) => ({ meal: mealName(settings, m), count: meals(m).length }))}
          onLogFood={logFood}
        />
      )}
      <TodaysNutrition
        title={date === today ? "Today's nutrition" : 'Nutrition'}
        details={{ onClick: () => navigate(`/nutrition${query({ date: date === today ? null : date })}`) }}
        emptyNote={
          priorities.length === 0
            ? 'Choose the nutrients you want to follow in Profile. Details shows every nutrient you logged.'
            : list.length === 0
              ? 'Nothing recorded yet. Log food to see amounts.'
              : undefined
        }
        calories={calories}
        showCalories={showCalories}
        rows={rows}
        rowsLabel={calories && allMacros ? 'Macros' : undefined}
      />
    </TabScreen>
  );
}
