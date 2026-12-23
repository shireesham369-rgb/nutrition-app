// Progress (Figma: Progress / Week — partial history; the month view is built from it). Days are only
// Logged or No entries. Averages are "average logged intake" over logged days only, with the day count.
// Missing data is never zero: partial averages read "at least", and partial days are drawn as such.
import { useNavigate } from 'react-router';
import { Card, DataNote, DayCell, DayLegend, EmptyState, MonthCalendar, NutritionValueRow, RangeNavigation, SegmentedControl, TabHeader, TrendChart, type TrendDay } from '../../components/index.ts';
import { valueText } from '../../components/shared/nutrientText.ts';
import { addDays, averageLoggedIntake, displayValue, evaluateTarget, type DayTotal, type NutrientAmount, type Target } from '../../nutrition/index.ts';
import type { NutrientKey } from '../../nutrition/foodRecord.ts';
import { entriesInRange } from '../../storage/index.ts';
import { useAppData } from '../../app/AppData.tsx';
import { addMonths, datesBetween, dayOfMonth, monthBounds, monthLabel, rangeLabel, spokenDate, weekday, weekdayIndex } from '../../app/dates.ts';
import { asEntryNutrition } from '../../app/entries.ts';
import { TabScreen } from '../../app/Layout.tsx';
import { formatTargetNumber, goalFor, NUTRIENT_META, SHOWN_NUTRIENTS, visiblePriorities } from '../../app/nutrients.ts';
import { safeDate, useQueryParam, useSetQueryParams } from '../../app/params.ts';
import { useLiveQuery } from '../../app/useLiveQuery.ts';
import { dayTotals } from '../../nutrition/index.ts';
import shared from '../screens.module.css';
import styles from './Progress.module.css';

/** The trend appears from this many logged days in the range (a UX hypothesis to validate). */
export const TREND_MIN_DAYS = 3;
const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;

function targetWords(k: NutrientKey, t: Exclude<Target, { type: 'none' }>) {
  const u = NUTRIENT_META[k].unit;
  if (t.type === 'minimum') return `${formatTargetNumber(t.min)} ${u}`;
  if (t.type === 'maximum') return `${formatTargetNumber(t.max)} ${u}`;
  return `${formatTargetNumber(t.min)}–${formatTargetNumber(t.max)} ${u}`;
}

/** "Reached your target on 2 of 5 days", "Under 80 g limit on 4 of 5 days · not checked on 1". */
export function targetCount(k: NutrientKey, t: Target | undefined, logged: readonly DayTotal[]): string | undefined {
  if (!t || t.type === 'none' || logged.length === 0) return undefined;
  const outcomes = logged.map((d) => evaluateTarget(d.nutrition![k], t).outcome);
  const good = outcomes.filter((o) => (t.type === 'minimum' ? o === 'met' : o === 'within')).length;
  const open = outcomes.filter((o) => o === 'undetermined').length;
  const n = logged.length;
  const head =
    t.type === 'minimum'
      ? `Reached ${targetWords(k, t)} on ${good} of ${days(n)}`
      : t.type === 'maximum'
        ? `Under ${targetWords(k, t)} limit on ${good} of ${days(n)}`
        : `In range (${targetWords(k, t)}) on ${good} of ${days(n)}`;
  return open ? `${head} · not checked on ${open}` : head;
}

export function trendDays(totals: readonly DayTotal[], k: NutrientKey, view: 'week' | 'month', today: string): TrendDay[] {
  const m = NUTRIENT_META[k];
  return totals.map((d) => {
    const a = d.nutrition?.[k];
    const state: TrendDay['state'] = !a ? 'no-entries' : a.status === 'unknown' ? 'unknown' : a.status === 'partial' ? 'partial' : 'complete';
    const label = view === 'week' ? weekday(d.date).slice(0, 1) : [1, 8, 15, 22, 29].includes(dayOfMonth(d.date)) ? String(dayOfMonth(d.date)) : '';
    const words = !a ? 'no entries' : a.status === 'unknown' ? 'unknown' : `${valueText(displayValue(k, a), m.unit)}${a.status === 'partial' ? `, unknown for ${a.missing} ${a.missing === 1 ? 'food' : 'foods'}` : ''}`;
    return { date: d.date, label, state, value: a?.value ?? null, spoken: `${spokenDate(d.date)}${d.date === today ? ' (today)' : ''}: ${words}` };
  });
}

export function Progress() {
  const { db, goals, showCalories, today } = useAppData();
  const navigate = useNavigate();
  const [viewRaw] = useQueryParam('view');
  const setParams = useSetQueryParams();
  const [endRaw, setEnd] = useQueryParam('end');
  const view: 'week' | 'month' = viewRaw === 'month' ? 'month' : 'week';
  const end = safeDate(endRaw, today);
  const range = view === 'week' ? { from: addDays(end, -6), to: end } : monthBounds(end);
  const to = range.to > today ? today : range.to;
  const entries = useLiveQuery(() => entriesInRange(db, range.from, to), [db, range.from, to]);

  const shift = (dir: -1 | 1) => {
    const next = view === 'week' ? addDays(end, dir * 7) : addMonths(end, dir);
    setEnd(next >= today ? null : next);
  };
  const nextDisabled = view === 'week' ? end >= today : range.to >= today;
  const label = view === 'week' ? rangeLabel(range.from, range.to) : monthLabel(end);

  const header = (
    <>
      <TabHeader title="Progress" onProfile={() => navigate('/profile')} />
      <SegmentedControl
        label="Range"
        options={[
          { value: 'week', label: 'Week' },
          { value: 'month', label: 'Month' },
        ]}
        value={view}
        onChange={(v) => setParams({ view: v === 'week' ? null : v, end: null })}
      />
      <RangeNavigation unit={view} label={label} onPrevious={() => shift(-1)} onNext={() => shift(1)} nextDisabled={nextDisabled} />
    </>
  );
  if (entries.status !== 'ready') {
    return (
      <TabScreen tab="Progress" title="Progress">
        {header}
      </TabScreen>
    );
  }

  const dates = datesBetween(range.from, range.to);
  const totals = dayTotals(entries.value.map(asEntryNutrition), dates.filter((d) => d <= today));
  const logged = totals.filter((d) => d.state === 'logged');
  const loggedSet = new Set(logged.map((d) => d.date));
  const avg = averageLoggedIntake(totals);
  const priorities = visiblePriorities(goals.nutrients, showCalories);
  const focus = priorities[0];
  const others = priorities.length ? priorities.slice(1) : SHOWN_NUTRIENTS.filter((k) => showCalories || k !== 'energy');
  const pastDays = dates.filter((d) => d <= today).length;

  const loggingCard = (
    <Card padding="panel" gap={8} aria-labelledby="logging-title">
      <div className={shared.headingRow}>
        <h2 id="logging-title" className={shared.cardTitle}>
          Logging
        </h2>
        <p className={shared.cardMeta}>
          {logged.length} of {days(pastDays)} {logged.length === 1 ? 'has' : 'have'} entries
        </p>
      </div>
      {view === 'week' ? (
        <div className={styles.days}>
          {dates.map((d) => (
            <DayCell key={d} day={d === today ? 'Today' : weekday(d)} date={String(dayOfMonth(d))} fullDate={spokenDate(d)} state={loggedSet.has(d) ? 'logged' : 'not-logged'} future={d > today} />
          ))}
        </div>
      ) : (
        <MonthCalendar
          label={monthLabel(end)}
          firstWeekday={weekdayIndex(range.from)}
          days={dates.map((d) => ({ date: d, label: String(dayOfMonth(d)), fullDate: spokenDate(d), logged: loggedSet.has(d), future: d > today }))}
        />
      )}
      <DayLegend />
    </Card>
  );

  if (!avg) {
    return (
      <TabScreen tab="Progress" title="Progress">
        {header}
        {loggingCard}
        <EmptyState title="No logged days yet" message={`Patterns appear here once food is logged. Nothing was logged ${view === 'week' ? 'in these 7 days' : 'in this month'}.`} />
      </TabScreen>
    );
  }

  const n = avg.loggedDays;
  return (
    <TabScreen tab="Progress" title="Progress">
      {header}
      {loggingCard}
      {focus && <FocusNutrient k={focus} target={goals.targets[focus]} totals={totals} logged={logged} avg={avg.nutrients[focus]} view={view} today={today} />}
      <Card padding="rows" gap={0} aria-labelledby="others-title">
        <h2 id="others-title" className={shared.cardTitle}>
          {priorities.length ? 'Your other nutrients' : 'Your nutrients'}
        </h2>
        {priorities.length > 0 && others.length === 0 && <p className={shared.cardMeta}>You follow one nutrient. Add more in Profile.</p>}
        {others.map((k) => {
          const a = avg.nutrients[k];
          const t = goals.targets[k];
          const goal = goalFor(k, t);
          return (
            <NutritionValueRow
              key={k}
              nutrient={k}
              name={NUTRIENT_META[k].name}
              value={displayValue(k, a)}
              unit={NUTRIENT_META[k].unit}
              size="detailed"
              showCalories={showCalories}
              detail={targetCount(k, t, logged) ?? goal.goalText}
              completeness={a.status === 'complete' ? 'avg logged' : a.status === 'partial' ? `avg logged · unknown on ${days(a.missing)}` : `unknown on ${days(a.missing)}`}
            />
          );
        })}
      </Card>
      <DataNote>
        Averages use logged intake from the {days(n)} with entries. If some meals weren't logged, these averages may be lower than what you actually ate.
      </DataNote>
    </TabScreen>
  );
}

function FocusNutrient({ k, target, totals, logged, avg, view, today }: { k: NutrientKey; target: Target | undefined; totals: DayTotal[]; logged: DayTotal[]; avg: NutrientAmount; view: 'week' | 'month'; today: string }) {
  const m = NUTRIENT_META[k];
  const goal = goalFor(k, target);
  const shownAvg = valueText(displayValue(k, avg), m.unit);
  const count = targetCount(k, target, logged);
  const n = logged.length;
  const trend = trendDays(totals, k, view, today);
  const hasPartial = trend.some((d) => d.state === 'partial');
  const hasUnknown = trend.some((d) => d.state === 'unknown');
  return (
    <Card padding="panel" gap={8} aria-labelledby="focus-progress">
      <div className={shared.headingRow}>
        <h2 id="focus-progress" className={shared.cardTitle}>
          {m.name}
        </h2>
        {goal.goalText && <p className={shared.cardMeta}>{goal.goalText}</p>}
      </div>
      <p className={styles.average}>{avg.status === 'unknown' ? 'Unknown average logged intake' : `${shownAvg} average logged intake`}</p>
      <p className={shared.cardMeta}>
        Across the {days(n)} with entries.
        {avg.status === 'partial' ? ` Some foods have no ${m.short || 'calorie'} data on ${days(avg.missing)}, so this is a lower bound.` : ''}
        {count ? ` ${count}.` : ''}
      </p>
      {n >= TREND_MIN_DAYS ? (
        <>
          <TrendChart
            summary={`${m.name} logged each day, ${view === 'week' ? 'this week' : 'this month'}. ${shownAvg} average over ${days(n)} with entries.`}
            days={trend}
            goal={goal.goal}
            tone={m.tone}
          />
          <p className={shared.caption}>Bars show what was logged each day. Dashed days have no entries and are left out of averages.{hasPartial ? ' Outlined bars are at least that amount: some foods are unknown.' : ''}{hasUnknown ? ' ? marks a day whose value is unknown.' : ''}</p>
          {(hasPartial || hasUnknown) && <DayLegend items={['partial', ...(hasUnknown ? (['unknown'] as const) : [])]} tone={m.tone} />}
        </>
      ) : (
        <>
          <ul className={styles.values} aria-label="Logged days">
            {trend
              .filter((d) => d.state !== 'no-entries')
              .map((d) => (
                <li key={d.date} className={shared.headingRow}>
                  <span className={shared.cardMeta}>{spokenDate(d.date)}</span>
                  <span className={styles.value}>{d.spoken.split(': ')[1]}</span>
                </li>
              ))}
          </ul>
          <p className={shared.caption}>The trend appears once {TREND_MIN_DAYS} days in this range have entries.</p>
        </>
      )}
    </Card>
  );
}
