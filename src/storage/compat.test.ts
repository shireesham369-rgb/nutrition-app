// @vitest-environment node
// Compatibility with Milestones 1 and 2, and local dates through storage: real bundled foods and reference
// recipes give the same totals after storage, and stored dates never move with the time zone.
import { afterEach, describe, expect, it } from 'vitest';
import { resolveAmount } from '../nutrition/amount.ts';
import { localDateKey } from '../nutrition/dates.ts';
import { databaseFood } from '../nutrition/food.ts';
import { calculateRecipe, recipeItem, referenceRecipeInput } from '../nutrition/recipe.ts';
import { createSnapshot, entryNutrition } from '../nutrition/snapshot.ts';
import { food, foods, recipe } from '../nutrition/testing/fixtures.ts';
import { dayTotal } from '../nutrition/totals.ts';
import { addEntries, entriesForDate } from './entries.ts';
import { freshDb, ids, NOW, TODAY } from './testing/helpers.ts';

const originalTz = process.env.TZ;
afterEach(() => {
  process.env.TZ = originalTz;
});

describe('real Milestone 1 data through storage', () => {
  it('a roti and a reference recipe give the same nutrients and day total after storage', async () => {
    const roti = databaseFood(food('fndds:51300175'));
    const rotiAmount = resolveAmount(roti, { quantity: 2, unit: { kind: 'measure', label: '1 medium chappatti or roti (7")', grams: 40 } });
    const input = referenceRecipeInput(recipe('recipe:gongura-pachadi'), foods);
    const result = calculateRecipe(input);
    const pachadi = recipeItem(input, result);
    const pachadiAmount = resolveAmount(pachadi, { quantity: 1, unit: { kind: 'serving' } });
    const items = [
      { amount: rotiAmount, snapshot: createSnapshot(roti, rotiAmount, { datasetRelease: 'FNDDS 2021-2023' }) },
      {
        amount: pachadiAmount,
        snapshot: createSnapshot(pachadi, pachadiAmount, {}, { missingIngredients: result.missingData.filter((m) => m.reason).map((m) => m.name), substitutions: result.substitutions }),
      },
    ];
    const before = items.map((i) => entryNutrition(i.snapshot, i.amount));
    const { db, ctx, factory } = await freshDb();
    await addEntries(db, ctx, { actionId: 'action-0001', createdAt: NOW.toISOString(), date: TODAY, meal: 'lunch', items }, ids());
    db.close();
    const stored = await entriesForDate((await freshDb({ factory })).db, TODAY);
    const after = stored.map((e) => entryNutrition(e.snapshot, e.amount));
    expect(after).toEqual(before);
    const asEntries = (n: typeof before) => n.map((nutrition) => ({ date: TODAY, meal: 'lunch', nutrition }));
    expect(dayTotal(asEntries(after), TODAY)).toEqual(dayTotal(asEntries(before), TODAY));
    expect(after[1].energy.status).toBe('partial'); // the recipe's missing ingredients stay "at least"
    expect(after[1].energy.estimated).toBe(true);
  });
});

describe('local dates through storage', () => {
  it('a date logged near midnight on a daylight-saving day never moves when read in another time zone', async () => {
    const { db, ctx } = await freshDb();
    const cases = [
      { tz: 'America/New_York', moment: '2026-11-02T04:59:00Z', date: '2026-11-01' }, // 23:59 EST, the day clocks go back
      { tz: 'Europe/London', moment: '2026-03-29T00:01:00Z', date: '2026-03-29' }, // 00:01 GMT, the day clocks go forward
      { tz: 'Pacific/Kiritimati', moment: '2026-12-17T10:30:00Z', date: '2026-12-18' }, // UTC+14
      { tz: 'Pacific/Pago_Pago', moment: '2026-12-17T10:30:00Z', date: '2026-12-16' }, // UTC-11
    ];
    let n = 0;
    for (const c of cases) {
      process.env.TZ = c.tz;
      const at = new Date(c.moment);
      expect(localDateKey(at)).toBe(c.date);
      const item = databaseFood(food('fndds:51300175'));
      const amount = resolveAmount(item, { quantity: 1, unit: { kind: 'grams' } });
      await addEntries(db, { ...ctx, now: at }, { actionId: `action-tz-${++n}`, createdAt: at.toISOString(), date: localDateKey(at), meal: 'snacks', items: [{ amount, snapshot: createSnapshot(item, amount) }] });
    }
    for (const tz of ['UTC', 'Pacific/Kiritimati', 'Pacific/Pago_Pago']) {
      process.env.TZ = tz;
      for (const c of cases) expect((await entriesForDate(db, c.date)).map((e) => e.date)).toContain(c.date);
    }
  });
});
