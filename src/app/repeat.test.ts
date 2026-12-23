// Repeat a previous meal: current versions, Updated since, the gram fallback, portion selection and
// Values from for deleted sources (spec "Repeat a previous meal", snapshot rule).
import { storedValues } from '../nutrition/index.ts';
import { describe, expect, it } from 'vitest';
import { resolveAmount } from '../nutrition/amount.ts';
import { createMenuItem, deleteMenuItem, entriesForMeal, resolveFoodKey, updateMenuItem, type CustomFoodData, type NutritionDb, type WriteContext } from '../storage/index.ts';
import { catalogOf } from './FoodData.tsx';
import { entryItem, logItems, newTap } from './logging.ts';
import { repeatItem, repeatLines, withLineQuantity } from './repeat.ts';
import { NOW, testDb, testFoodData, TODAY } from './testing/renderApp.tsx';

const bar = (grams: number | null, personalUnits: CustomFoodData['personalUnits'] = []): CustomFoodData => ({
  serving: { label: '1 bar', grams },
  nutrients: storedValues({ energy: 200, protein: 10 }),
  estimated: [],
  labelMeasures: [],
  personalUnits,
});

async function catalog(db: NutritionDb) {
  return catalogOf(testFoodData(), await db.menuItems.toArray());
}

let tick = 0;
async function logOne(db: NutritionDb, ctx: WriteContext, key: string, unit: Parameters<typeof resolveAmount>[1]) {
  const r = resolveFoodKey(key, await catalog(db));
  if (!r.ok) throw new Error(r.reason);
  // Each add a second apart, as separate taps are.
  const at = new Date(NOW.getTime() - 3_600_000 + ++tick * 1000);
  await logItems(db, { ...ctx, now: at }, newTap(at), 'lunch', '2026-12-16', [entryItem(r, resolveAmount(r.item, unit))]);
}

async function source(db: NutritionDb) {
  return { date: '2026-12-16', entries: await entriesForMeal(db, '2026-12-16', 'lunch') };
}

describe('Repeat lines', () => {
  it('offers each food at its previous portion from the current version, in the source order', async () => {
    const { db, ctx } = await testDb();
    await logOne(db, ctx, 'sr:169704', { quantity: 1, unit: { kind: 'grams', measured: 'weighed' } });
    await logOne(db, ctx, 'sr:171477', { quantity: 150, unit: { kind: 'grams', measured: 'estimated' } });
    const lines = repeatLines(await source(db), await catalog(db));
    expect(lines.map((l) => [l.kind, l.entry.foodKey, l.kind === 'current' && l.amount.quantity, l.kind === 'current' && l.updated])).toEqual([
      ['current', 'sr:169704', 1, false],
      ['current', 'sr:171477', 150, false],
    ]);
  });

  it('marks a food edited since as updated, and repeats it from the new version', async () => {
    const { db, ctx } = await testDb();
    await createMenuItem(db, ctx, 'menu:bar', { kind: 'custom-food', name: 'Bar', data: bar(40) });
    await logOne(db, ctx, 'menu:bar', { quantity: 1, unit: { kind: 'serving' } });
    const item = (await db.menuItems.get('menu:bar'))!;
    await updateMenuItem(db, ctx, 'menu:bar', item.version, { data: { ...bar(40), nutrients: storedValues({ energy: 250, protein: 12 }) } });
    const [line] = repeatLines(await source(db), await catalog(db));
    expect(line.kind === 'current' && line.updated).toBe(true);
    expect(repeatItem(line)!.snapshot.nutrients.energy).toBe(250);
  });

  it('falls back to the same gram amount when the previous unit was removed', async () => {
    const { db, ctx } = await testDb();
    await createMenuItem(db, ctx, 'menu:bar', { kind: 'custom-food', name: 'Bar', data: bar(40, [{ label: 'half bar', grams: 20 }]) });
    await logOne(db, ctx, 'menu:bar', { quantity: 3, unit: { kind: 'personal', label: 'half bar' } });
    const item = (await db.menuItems.get('menu:bar'))!;
    await updateMenuItem(db, ctx, 'menu:bar', item.version, { data: bar(40) });
    const [line] = repeatLines(await source(db), await catalog(db));
    expect(line).toMatchObject({ kind: 'current', gramsFallback: true, amount: { grams: 60, unit: { kind: 'grams' } } });
  });

  it('asks for a portion when the unit was removed and there is no gram weight', async () => {
    const { db, ctx } = await testDb();
    await createMenuItem(db, ctx, 'menu:bar', { kind: 'custom-food', name: 'Bar', data: bar(40, [{ label: 'half bar', grams: 20 }]) });
    await logOne(db, ctx, 'menu:bar', { quantity: 1, unit: { kind: 'personal', label: 'half bar' } });
    const item = (await db.menuItems.get('menu:bar'))!;
    await updateMenuItem(db, ctx, 'menu:bar', item.version, { data: bar(null) });
    const [line] = repeatLines(await source(db), await catalog(db));
    expect(line.kind).toBe('needs-portion');
    expect(repeatItem(line)).toBeNull();
  });

  it('copies the historical snapshot only for a permanently deleted source, marked Values from', async () => {
    const { db, ctx } = await testDb();
    await createMenuItem(db, ctx, 'menu:bar', { kind: 'custom-food', name: 'Bar', data: bar(40) });
    await logOne(db, ctx, 'menu:bar', { quantity: 2, unit: { kind: 'serving' } });
    const item = (await db.menuItems.get('menu:bar'))!;
    await deleteMenuItem(db, ctx, 'menu:bar', item.version);
    const [line] = repeatLines(await source(db), await catalog(db));
    expect(line).toMatchObject({ kind: 'snapshot', valuesFrom: '2026-12-16' });
    const adjusted = withLineQuantity(line, 1)!;
    const entry = repeatItem(adjusted)!;
    expect(entry.valuesFrom).toBe('2026-12-16');
    expect(entry.amount.quantity).toBe(1);
    // It can be written today as a new entry; the source entry stays.
    await logItems(db, ctx, newTap(NOW), 'lunch', TODAY, [entry]);
    expect((await entriesForMeal(db, '2026-12-16', 'lunch'))[0].amount.quantity).toBe(2);
  });

  it('repeats archived items normally', async () => {
    const { db, ctx } = await testDb();
    await createMenuItem(db, ctx, 'menu:bar', { kind: 'custom-food', name: 'Bar', data: bar(40) });
    await logOne(db, ctx, 'menu:bar', { quantity: 1, unit: { kind: 'serving' } });
    const { setMenuItemStatus } = await import('../storage/index.ts');
    const item = (await db.menuItems.get('menu:bar'))!;
    await setMenuItemStatus(db, ctx, 'menu:bar', item.version, 'archived');
    const [line] = repeatLines(await source(db), await catalog(db));
    expect(line.kind).toBe('current');
  });
});
