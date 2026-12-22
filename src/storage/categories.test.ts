// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { activeCategories, addCategory, moveCategory, renameCategory, setCategoryStatus } from './categories.ts';
import { addEntries, entriesForDate, updateEntry } from './entries.ts';
import { getSettings, updateSettings } from './profile.ts';
import { CATEGORY_LIMIT, defaultSettings, validateSettings, type CategoryRecord } from './records.ts';
import { freshDb, NOW, riceItem, TODAY } from './testing/helpers.ts';

const list = () => defaultSettings(NOW).categories;
const names = (l: CategoryRecord[]) => l.map((c) => c.name);

describe('meal categories', () => {
  it('adds, renames and moves without ever changing an id', () => {
    const added = addCategory(list(), '  Pre-workout ', () => '00000001');
    expect(added.at(-1)).toEqual({ id: 'cat-00000001', name: 'Pre-workout', time: null, status: 'active' });
    const renamed = renameCategory(added, 'cat-00000001', 'Gym');
    const moved = moveCategory(renamed, 'cat-00000001', 1);
    expect(moved.map((c) => c.id)).toEqual(['breakfast', 'cat-00000001', 'lunch', 'dinner', 'snacks']);
    expect(names(moved)).toEqual(['Breakfast', 'Gym', 'Lunch', 'Dinner', 'Snacks']);
    expect(validateSettings({ ...defaultSettings(NOW), categories: moved }).list).toEqual([]);
    expect(names(renameCategory(list(), 'lunch', 'LUNCH'))).toContain('LUNCH'); // its own name may change case
  });

  it('refuses blank, duplicate and too long names, bad positions, unknown ids and too many', () => {
    expect(() => addCategory(list(), '   ')).toThrow(/Enter a name/);
    expect(() => addCategory(list(), 'lunch ')).toThrow(/already have “Lunch”/);
    expect(() => renameCategory(list(), 'lunch', 'Dinner')).toThrow(/already have/);
    expect(() => addCategory(list(), 'x'.repeat(41))).toThrow(/at most 40/);
    expect(() => addCategory(setCategoryStatus(list(), 'snacks', 'archived'), 'Snacks')).toThrow(/archived. Restore it/);
    for (const to of [-1, 4, 1.5]) expect(() => moveCategory(list(), 'lunch', to)).toThrow(/position/);
    expect(() => renameCategory(list(), 'brunch', 'x')).toThrow(/no longer exists/);
    let many = list();
    while (many.length < CATEGORY_LIMIT) many = addCategory(many, `c${many.length}`);
    expect(() => addCategory(many, 'one more')).toThrow(/at most 50/);
  });

  it('hides, archives and restores, but always keeps one active', () => {
    let l = setCategoryStatus(list(), 'breakfast', 'hidden');
    l = setCategoryStatus(l, 'lunch', 'archived');
    l = setCategoryStatus(l, 'snacks', 'archived');
    expect(activeCategories(l).map((c) => c.id)).toEqual(['dinner']);
    expect(() => setCategoryStatus(l, 'dinner', 'hidden')).toThrow(/at least one/);
    expect(activeCategories(setCategoryStatus(l, 'lunch', 'active')).map((c) => c.id)).toEqual(['lunch', 'dinner']);
    const none = l.map((c) => ({ ...c, status: 'hidden' as const }));
    expect(validateSettings({ ...defaultSettings(NOW), categories: none }).list).toEqual(['settings.categories: needs at least one active category']);
    expect(validateSettings({ ...defaultSettings(NOW), categories: list().slice(1) }).list).toEqual(['settings.categories: is missing the built-in category breakfast']);
  });

  it('keeps the name an entry was logged under when the category is renamed or archived', async () => {
    const { db, ctx } = await freshDb();
    const save = async (categories: CategoryRecord[]) => updateSettings(db, ctx, (await getSettings(db)).rev, { categories });
    await save(addCategory(list(), 'Pre-workout', () => '00000001'));
    const action = (n: number, meal: string) => ({ actionId: `action-000${n}`, createdAt: NOW.toISOString(), date: TODAY, meal, items: [riceItem()] });
    const { entries: [first] } = await addEntries(db, ctx, action(1, 'cat-00000001'));
    expect(first).toMatchObject({ meal: 'cat-00000001', mealLabel: 'Pre-workout' });

    const renamed = renameCategory((await getSettings(db)).categories, 'cat-00000001', 'Gym');
    await save(setCategoryStatus(renamed, 'cat-00000001', 'archived'));
    expect(await entriesForDate(db, TODAY)).toEqual([first]); // untouched

    const edited = await updateEntry(db, ctx, first.id, first.rev, { quantity: 2 });
    expect(edited.mealLabel).toBe('Pre-workout'); // an amount edit keeps the name as logged
    const moved = await updateEntry(db, ctx, first.id, edited.rev, { meal: 'lunch' });
    expect(moved).toMatchObject({ meal: 'lunch', mealLabel: 'Lunch' });
    await expect(addEntries(db, ctx, action(2, 'cat-99999999'))).rejects.toMatchObject({ code: 'InvalidRecord' });
    await expect(updateEntry(db, ctx, first.id, moved.rev, { meal: 'brunch' })).rejects.toMatchObject({ code: 'InvalidRecord' });
  });
});
