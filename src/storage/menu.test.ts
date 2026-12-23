// @vitest-environment node
// My Menu, goals, settings and history: versions, stale edits, archive, delete, references that no
// longer resolve, and that past entries never change.
import { v1Values } from '../nutrition/testing/fixtures.ts';
import { describe, expect, it } from 'vitest';
import { resolveAmount } from '../nutrition/amount.ts';
import { createSnapshot } from '../nutrition/snapshot.ts';
import { addEntries, entriesForDate } from './entries.ts';
import { StorageError } from './errors.ts';
import { lastEntryOf, recentFoods, recentInMeal, repeatSource } from './history.ts';
import { createMenuItem, deleteMenuItem, listMenuItems, resolveFoodKey, resolveMeal, setMenuItemStatus, updateMenuItem, type Catalog, type MenuDraft } from './menu.ts';
import { getGoals, getSettings, updateGoals, updateSettings } from './profile.ts';
import type { MenuItemRecord } from './records.ts';
import { dal, dalItem, freshDb, ids, NOW, rice, riceItem, TODAY } from './testing/helpers.ts';

async function code(p: Promise<unknown>): Promise<string> {
  try {
    await p;
    return 'no error';
  } catch (e) {
    return e instanceof StorageError ? e.code : `not a StorageError: ${String(e)}`;
  }
}

const bar: MenuDraft = {
  kind: 'custom-food',
  name: 'Granola bar',
  data: { serving: { label: '1 bar', grams: 40 }, nutrients: v1Values(190, 4, 29, 7, null, 12, 9, null), estimated: [], labelMeasures: [], personalUnits: [] },
};
const recipe = (barId: string): MenuDraft => ({
  kind: 'recipe',
  name: 'Rice and dal',
  data: {
    servings: 2,
    servingLabel: '1 bowl',
    cookedWeightGrams: 600,
    ingredients: [
      { name: 'Rice', ref: 'sr:100001', amount: { quantity: 200, unit: { kind: 'grams' } } },
      { name: 'Dal', ref: 'fndds:200002', amount: { quantity: 200, unit: { kind: 'grams' } } },
      { name: 'Granola bar', ref: barId, amount: { quantity: 1, unit: { kind: 'serving' } } },
    ],
    personalUnits: [],
  },
});
const meal = (barId: string): MenuDraft => ({
  kind: 'meal',
  name: 'Usual lunch',
  data: { tags: ['lunch'], items: [{ ref: 'sr:100001', amount: { quantity: 1, unit: { kind: 'measure', label: '1 cup', grams: 158 } } }, { ref: barId, amount: { quantity: 1, unit: { kind: 'serving' } } }] },
});

function catalog(menu: MenuItemRecord[]): Catalog {
  return { foods: new Map([[rice.id, rice], [dal.id, dal]]), recipes: new Map(), menu: new Map(menu.map((m) => [m.id, m])) };
}

describe('My Menu', () => {
  it('saves an item once; a double tap with the same id is a duplicate, a different item is refused', async () => {
    const { db, ctx } = await freshDb();
    const first = await createMenuItem(db, ctx, 'menu:bar-0001', bar);
    expect(first).toMatchObject({ duplicate: false, item: { version: 1, status: 'active' } });
    expect((await createMenuItem(db, ctx, 'menu:bar-0001', bar)).duplicate).toBe(true);
    expect(await code(createMenuItem(db, ctx, 'menu:bar-0001', { ...bar, name: 'Other' }))).toBe('ConflictingAction');
    expect(await db.menuItems.count()).toBe(1);
  });

  it('refuses invalid items before writing', async () => {
    const { db, ctx } = await freshDb();
    const bad = { ...bar, data: { ...bar.data, nutrients: v1Values(190, -1, 29, 7, null, 12, 9, null) } };
    expect(await code(createMenuItem(db, ctx, 'menu:bar-0001', bad))).toBe('InvalidRecord');
    expect(await code(createMenuItem(db, ctx, 'not-a-menu-id', bar))).toBe('InvalidRecord');
    const selfRef = recipe('menu:rec-0001');
    expect(await code(createMenuItem(db, ctx, 'menu:rec-0001', selfRef))).toBe('InvalidRecord');
  });

  it('edits raise the version; a stale edit from another tab is refused', async () => {
    const { db, ctx } = await freshDb();
    await createMenuItem(db, ctx, 'menu:bar-0001', bar);
    const v2 = await updateMenuItem(db, ctx, 'menu:bar-0001', 1, { name: 'Oat bar' });
    expect(v2.version).toBe(2);
    expect(await code(updateMenuItem(db, ctx, 'menu:bar-0001', 1, { name: 'Stale' }))).toBe('StaleEdit');
    expect((await db.menuItems.get('menu:bar-0001'))!.name).toBe('Oat bar');
  });

  it('editing, archiving and deleting never change past entries', async () => {
    const { db, ctx } = await freshDb();
    const { item } = await createMenuItem(db, ctx, 'menu:bar-0001', bar);
    const resolved = resolveFoodKey(item.id, catalog([item]));
    if (!resolved.ok) throw new Error(resolved.reason);
    const amount = resolveAmount(resolved.item, { quantity: 1, unit: { kind: 'serving' } });
    const snapshot = createSnapshot(resolved.item, amount, { version: resolved.version });
    const [entry] = (await addEntries(db, ctx, { createdAt: ctx.now.toISOString(), actionId: 'action-0001', date: TODAY, meal: 'snacks', items: [{ amount, snapshot }] })).entries;

    await updateMenuItem(db, ctx, item.id, 1, { data: { ...bar.data, nutrients: v1Values(250, 5, 30, 9, 2, 15, 11, 80) } });
    await setMenuItemStatus(db, ctx, item.id, 2, 'archived');
    expect((await listMenuItems(db, 'custom-food')).length).toBe(0);
    expect((await listMenuItems(db, 'custom-food', 'archived')).length).toBe(1);
    await setMenuItemStatus(db, ctx, item.id, 3, 'active');
    await deleteMenuItem(db, ctx, item.id, 4);
    expect(await db.menuItems.count()).toBe(0);
    expect((await entriesForDate(db, TODAY))[0]).toEqual(entry);
    expect(entry.snapshot.nutrients.energy).toBe(190);
  });

  it('a recipe ingredient that was deleted shows as missing data; nothing is removed or replaced', async () => {
    const { db, ctx } = await freshDb();
    const { item: barItem } = await createMenuItem(db, ctx, 'menu:bar-0001', bar);
    const { item: rec } = await createMenuItem(db, ctx, 'menu:rec-0001', recipe(barItem.id));
    const before = resolveFoodKey(rec.id, catalog([barItem, rec]));
    if (!before.ok) throw new Error(before.reason);
    expect(before.recipe!.missingData.filter((m) => m.reason)).toEqual([]); // Dal has unknown nutrients, but data

    await deleteMenuItem(db, ctx, barItem.id, 1);
    const stored = (await db.menuItems.get(rec.id))!;
    expect(stored.kind === 'recipe' && stored.data.ingredients.map((i) => i.ref)).toEqual(['sr:100001', 'fndds:200002', 'menu:bar-0001']);
    const after = resolveFoodKey(rec.id, catalog([stored]));
    if (!after.ok) throw new Error(after.reason);
    expect(after.recipe!.missingData.filter((m) => m.reason).map((m) => [m.name, m.reason])).toEqual([['Granola bar', 'This saved item was deleted.']]);
    expect(after.item.perServing!.energy.status).toBe('partial');
  });

  it('a saved meal item that was deleted is listed with its reason, the rest still resolve', async () => {
    const { db, ctx } = await freshDb();
    const { item: m } = await createMenuItem(db, ctx, 'menu:meal-0001', meal('menu:bar-gone'));
    const resolved = resolveMeal(m, catalog([m]));
    expect(resolved.map((r) => r.resolved.ok)).toEqual([true, false]);
    expect(resolved[1].resolved).toEqual({ ok: false, reason: 'This saved item was deleted.' });
  });

  it('a database food missing from a newer food file resolves with a reason, never another food', () => {
    expect(resolveFoodKey('sr:999999', catalog([]))).toEqual({ ok: false, reason: 'This food is no longer in the food database.' });
  });
});

describe('goals and settings', () => {
  it('saves only the targets the person entered, refuses stale and invalid changes', async () => {
    const { db, ctx } = await freshDb();
    const g = await updateGoals(db, ctx, 1, { goal: 'build-muscle', nutrients: ['protein', 'fiber'], targets: { protein: { type: 'minimum', min: 90 } } });
    expect(g).toMatchObject({ rev: 2, targets: { protein: { type: 'minimum', min: 90 } } });
    expect(Object.keys(g.targets)).toEqual(['protein']); // no generated targets
    expect(await code(updateGoals(db, ctx, 1, { goal: 'custom' }))).toBe('StaleEdit');
    expect(await code(updateGoals(db, ctx, 2, { targets: { protein: { type: 'range', min: 100, max: 50 } } }))).toBe('InvalidRecord');
    expect((await getGoals(db)).rev).toBe(2);
  });

  it('calorie visibility off keeps every stored calorie value and creates no calorie target', async () => {
    const { db, ctx } = await freshDb();
    await addEntries(db, ctx, { createdAt: ctx.now.toISOString(), actionId: 'action-0001', date: TODAY, meal: 'lunch', items: [riceItem()] });
    const s = await updateSettings(db, ctx, 1, { calorieVisibility: false });
    expect(s.calorieVisibility).toBe(false);
    expect((await entriesForDate(db, TODAY))[0].snapshot.nutrients.energy).toBe(1.3);
    expect((await getGoals(db)).targets).toEqual({});
    expect(await code(updateSettings(db, ctx, 1, { onboardingComplete: true }))).toBe('StaleEdit');
    expect(await code(updateSettings(db, ctx, 2, { categories: [] }))).toBe('InvalidRecord');
  });
});

describe('history', () => {
  it('last portion, Recent in [Meal], Recent and the Repeat source come from entries', async () => {
    const { db, ctx } = await freshDb();
    const at = (iso: string) => ({ ...ctx, now: new Date(iso) });
    await addEntries(db, at('2026-12-10T08:00:00Z'), { createdAt: (at('2026-12-10T08:00:00Z')).now.toISOString(), actionId: 'action-0001', date: '2026-12-10', meal: 'lunch', items: [riceItem(1)] }, ids('a'));
    await addEntries(db, at('2026-12-12T08:00:00Z'), { createdAt: (at('2026-12-12T08:00:00Z')).now.toISOString(), actionId: 'action-0002', date: '2026-12-12', meal: 'lunch', items: [riceItem(2), dalItem(120)] }, ids('b'));
    await addEntries(db, at('2026-12-15T08:00:00Z'), { createdAt: (at('2026-12-15T08:00:00Z')).now.toISOString(), actionId: 'action-0003', date: '2026-12-15', meal: 'dinner', items: [dalItem(200)] }, ids('c'));
    await addEntries(db, at('2026-10-01T08:00:00Z'), { createdAt: (at('2026-10-01T08:00:00Z')).now.toISOString(), actionId: 'action-0004', date: '2026-10-01', meal: 'lunch', items: [dalItem(80)] }, ids('d'));

    expect((await lastEntryOf(db, 'fndds:200002'))!.amount.grams).toBe(200);
    expect(await lastEntryOf(db, 'sr:424242')).toBeUndefined();
    const inLunch = await recentInMeal(db, 'lunch', TODAY);
    expect(inLunch.map((r) => [r.foodKey, r.count])).toEqual([['sr:100001', 2], ['fndds:200002', 1]]);
    const recent = await recentFoods(db, TODAY, new Set(inLunch.map((r) => r.foodKey)));
    expect(recent).toEqual([]);
    expect((await recentFoods(db, TODAY)).map((r) => r.foodKey)).toEqual(['fndds:200002', 'sr:100001']);

    const source = await repeatSource(db, 'lunch', TODAY);
    expect(source!.date).toBe('2026-12-12');
    expect(source!.entries.map((e) => e.id)).toEqual(['b-000001', 'b-000002']);
    expect((await repeatSource(db, 'lunch', '2026-12-12'))!.date).toBe('2026-12-10'); // never its own source
    expect(await repeatSource(db, 'breakfast', TODAY)).toBeUndefined();
  });

  it('a Repeat of a deleted source keeps its snapshot and records where the values came from', async () => {
    const { db, ctx } = await freshDb();
    const [old] = (await addEntries(db, ctx, { createdAt: ctx.now.toISOString(), actionId: 'action-0001', date: '2026-12-01', meal: 'lunch', items: [riceItem()] })).entries;
    const r = await addEntries(db, { ...ctx, now: NOW }, { createdAt: ({ ...ctx, now: NOW }).now.toISOString(), actionId: 'action-0002', date: TODAY, meal: 'lunch', items: [{ amount: old.amount, snapshot: old.snapshot, valuesFrom: old.date }] });
    expect(r.entries[0]).toMatchObject({ valuesFrom: '2026-12-01', snapshot: old.snapshot });
  });

  it('getSettings and getGoals read the stored records', async () => {
    const { db } = await freshDb();
    expect((await getSettings(db)).categories.map((s) => s.name)).toEqual(['Breakfast', 'Lunch', 'Dinner', 'Snacks']);
  });
});
