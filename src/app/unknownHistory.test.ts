// @vitest-environment node
// A person's V1 history next to food logged with V2: the 21 nutrients V1 never stored stay unknown, and
// nothing built from them (day totals, averages, target counts, the Home focus) reads them as zero.
import { describe, expect, it } from 'vitest';
import { NUTRIENTS, V1_NUTRIENT_COUNT } from '../nutrition/foodRecord.ts';
import { averageLoggedIntake, createSnapshot, databaseFood, dayTotals, entryNutrition, resolveAmount, type EntryNutrition } from '../nutrition/index.ts';
import { testFood, values } from '../nutrition/testing/fixtures.ts';
import { targetCount, trendDays } from '../screens/Progress/Progress.tsx';
import { validateBackup } from '../storage/index.ts';
import { V1_NOW, v1Backup } from '../storage/testing/helpers.ts';
import { focusContent } from './focus.ts';

const read = validateBackup(JSON.stringify(v1Backup()), V1_NOW);
if (!read.ok) throw new Error(read.errors.join('\n'));
const history: EntryNutrition[] = read.backup.data.entries.map((e) => ({ date: e.date, meal: e.meal, nutrition: entryNutrition(e.snapshot, e.amount) }));
const V1_DATES = [...new Set(history.map((e) => e.date))].sort();
const MIXED = V1_DATES.at(-1)!; // V1 entries, then one V2 entry later the same day
const V2_ONLY = '2026-12-02';
const DATES = [...V1_DATES, V2_ONLY, '2026-12-03'];
const TODAY = '2026-12-03';

describe.each(NUTRIENTS.slice(V1_NUTRIENT_COUNT).map((n) => n.key))('%s in a V1 history', (key) => {
  const food = databaseFood(testFood('fndds:10000001', values({ [key]: 40 })));
  const amount = resolveAmount(food, { quantity: 100, unit: { kind: 'grams', measured: 'weighed' } });
  const logged = (date: string): EntryNutrition => ({ date, meal: 'dinner', nutrition: entryNutrition(createSnapshot(food, amount), amount) });
  const all = [...history, logged(MIXED), logged(V2_ONLY)];
  const days = dayTotals(all, DATES);
  const day = (d: string) => days.find((x) => x.date === d)!.nutrition![key];
  const v1Foods = history.filter((e) => e.date === MIXED).length;

  it('is unknown on V1 days, "at least" on a mixed day, and complete only when every food is known', () => {
    for (const d of V1_DATES.slice(0, -1)) expect(day(d)).toMatchObject({ value: null, status: 'unknown' });
    expect(day(MIXED)).toMatchObject({ value: 40, status: 'partial', missing: v1Foods });
    expect(day(V2_ONLY)).toMatchObject({ value: 40, status: 'complete', missing: 0 });
    expect(days.at(-1)).toMatchObject({ state: 'no-entries', nutrition: null });
  });

  it('is never presented as a complete average', () => {
    const avg = averageLoggedIntake(days)!;
    expect(avg.loggedDays).toBe(V1_DATES.length + 1);
    expect(avg.nutrients[key]).toMatchObject({ status: 'partial', missing: V1_DATES.length });
    expect(averageLoggedIntake(dayTotals(history, DATES))!.nutrients[key]).toMatchObject({ value: null, status: 'unknown' });
  });

  it('is never counted as under a limit, below a target or in range on a day with unknown foods', () => {
    const on = days.filter((d) => d.state === 'logged');
    const open = `not checked on ${V1_DATES.length}`;
    expect(targetCount(key, { type: 'maximum', max: 100 }, on)).toMatch(new RegExp(`on 1 of ${on.length} days · ${open}$`));
    expect(targetCount(key, { type: 'minimum', min: 100 }, on)).toMatch(new RegExp(`on 0 of ${on.length} days · ${open}$`));
    expect(targetCount(key, { type: 'range', min: 10, max: 100 }, on)).toMatch(new RegExp(`on 1 of ${on.length} days · ${open}$`));
  });

  it('is drawn as unknown or partial in the trend, never as a zero bar', () => {
    const trend = trendDays(days, key, 'week', TODAY);
    expect(trend.map((d) => [d.state, d.value])).toEqual([...V1_DATES.slice(0, -1).map(() => ['unknown', null]), ['partial', 40], ['complete', 40], ['no-entries', null]]);
    expect(trend[0].spoken).toMatch(/: unknown$/);
  });

  it('gives no biggest meal, percentage or verdict on Home', () => {
    const focus = (date: string, target?: { type: 'minimum'; min: number } | { type: 'maximum'; max: number }) => {
      const total = days.find((d) => d.date === date)!.nutrition!;
      const meals = [...new Set(all.filter((e) => e.date === date).map((e) => e.meal))].map((m) => ({ slot: m, name: m, nutrition: dayTotals(all.filter((e) => e.meal === m), [date])[0].nutrition! }));
      return focusContent({ goal: 'custom', priorities: [key], targets: target ? { [key]: target } : {}, showCalories: true, day: total, meals });
    };
    const words = (c: ReturnType<typeof focusContent>) => `${c.observation} ${c.support ?? ''}`;
    expect(words(focus(V1_DATES[0], { type: 'maximum', max: 100 }))).toMatch(/unknown for the foods logged today\. $/);
    expect(words(focus(MIXED))).toMatch(/^At least 40.* so far today\. Unknown for \d+ foods?, so this is a lower bound\.$/);
    expect(words(focus(MIXED, { type: 'minimum', min: 100 }))).toMatch(/can't be confirmed while/);
    expect(words(focus(MIXED, { type: 'maximum', max: 100 }))).toMatch(/can't be checked while/);
    for (const d of [V1_DATES[0], MIXED]) expect(words(focus(d, { type: 'minimum', min: 100 }))).not.toMatch(/%|biggest|\b0 /);
  });
});
