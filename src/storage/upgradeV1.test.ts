// @vitest-environment node
// V2 milestone 1: data saved by the released V1 upgrades without losing or changing anything, on the device
// and from a backup file; an upgrade that fails leaves V1's data exactly as it was.
import { isDeepStrictEqual } from 'node:util';
import { describe, expect, it } from 'vitest';
import { expandAmount } from '../nutrition/compactNutrition.ts';
import { NUTRIENTS, V1_NUTRIENT_COUNT } from '../nutrition/foodRecord.ts';
import { entryNutrition } from '../nutrition/snapshot.ts';
import { dayTotal } from '../nutrition/totals.ts';
import { currentStamp, generateBackup, restoreBackup, validateBackup } from './backup.ts';
import { openDatabase, readState, type NutritionDb } from './db.ts';
import { addEntries, updateEntry } from './entries.ts';
import { StorageError } from './errors.ts';
import { checkUpgrade, olderDataStamp } from './prepareUpgrade.ts';
import { getGoals, getSettings, targetsOn } from './profile.ts';
import type { EntryRecord } from './records.ts';
import { fiveYears, fiveYearsTotals, freshDb, IDBKeyRange, rawDump, riceItem, V1_NOW, v1Backup, v1Database, v1DayTotals, type V1Data } from './testing/helpers.ts';
import { upgradeDifferences } from './upgradeV1.ts';

const V1_KEYS = NUTRIENTS.slice(0, V1_NUTRIENT_COUNT).map((n) => n.key);
const V2_KEYS = NUTRIENTS.slice(V1_NUTRIENT_COUNT).map((n) => n.key);

async function code(p: Promise<unknown>): Promise<string> {
  try {
    await p;
    return 'no error';
  } catch (e) {
    return e instanceof StorageError ? e.code : `not a StorageError: ${String(e)}`;
  }
}

const open = (indexedDB: IDBFactory) => openDatabase({ now: V1_NOW, indexedDB, IDBKeyRange });
const check = (indexedDB: IDBFactory, limitBytes?: number, now = V1_NOW) => checkUpgrade({ indexedDB, IDBKeyRange, now, appVersion: 'test', limitBytes });

function totalsOf(entries: EntryRecord[], date: string) {
  return dayTotal(entries.map((e) => ({ date: e.date, meal: e.meal, nutrition: entryNutrition(e.snapshot, e.amount) })), date).nutrition!;
}

/** Every V1 nutrient of every day is identical, to the last digit, to what V1's own engine calculated. */
function expectV1Totals(entries: EntryRecord[]) {
  const expected = v1DayTotals();
  expect([...new Set(entries.map((e) => e.date))].sort()).toEqual(Object.keys(expected));
  for (const [date, total] of Object.entries(expected)) {
    const now = totalsOf(entries, date);
    for (const k of V1_KEYS) expect(now[k], `${date} ${k}`).toEqual(total[k]);
    for (const k of V2_KEYS) expect(now[k], `${date} ${k}`).toMatchObject({ value: null, status: 'unknown' });
  }
}

const everything = async (db: NutritionDb) => ({
  entries: (await db.entries.toArray()).sort((a, b) => (a.id < b.id ? -1 : 1)),
  menuItems: (await db.menuItems.toArray()).sort((a, b) => (a.id < b.id ? -1 : 1)),
  goals: await getGoals(db),
  settings: await getSettings(db),
});

describe('V1 fixture', () => {
  it('covers known zeros, unknowns, partial values and estimates, so the comparison means something', () => {
    const { data, format, appVersion } = v1Backup();
    expect([format, appVersion]).toEqual([1, '1.0.0']);
    const amounts = data.entries.flatMap((e) => Object.values((e.snapshot as { nutrients: Record<string, { value: number | null; status: string; estimated: boolean; missing: number }> }).nutrients));
    expect(amounts.some((a) => a.value === 0 && a.status === 'complete')).toBe(true);
    expect(amounts.some((a) => a.value === null)).toBe(true);
    expect(amounts.some((a) => a.status === 'partial' && a.missing > 1)).toBe(true);
    expect(amounts.some((a) => a.status === 'complete' && a.estimated)).toBe(true);
    expect(data.entries.some((e) => !('position' in e))).toBe(true);
    expect(data.entries.some((e) => 'valuesFrom' in e)).toBe(true);
  });
});

describe('upgrading the V1 database on the device', () => {
  it('keeps every record and every daily total, and the epoch and action records', async () => {
    const factory = await v1Database();
    const before = v1Backup().data;
    const db = await open(factory);
    const after = await everything(db);
    expect(db.verno).toBe(2);
    expect(after.entries).toHaveLength(before.entries.length);
    expectV1Totals(after.entries);
    expect(upgradeDifferences(before, after)).toEqual([]);
    expect(await readState(db)).toMatchObject({ format: 2, epoch: 'v1-epoch-0001', changeCounter: 42 });
    expect(await db.meta.get('action:v1-action-repeat')).toBeDefined();
  });

  it('keeps zero, unknown and not recorded apart in every entry', async () => {
    const db = await open(await v1Database());
    const before = new Map(v1Backup().data.entries.map((e) => [e.id, e.snapshot as { nutrients: Record<string, { value: number | null }> }]));
    for (const e of await db.entries.toArray()) {
      for (const k of V1_KEYS) {
        const was = before.get(e.id)!.nutrients[k].value;
        const stored = e.snapshot.nutrients[k];
        expect(Array.isArray(stored) ? stored[0] : stored, `${e.id} ${k}`).toBe(was);
      }
      expect(Object.keys(e.snapshot.nutrients).sort()).toEqual([...V1_KEYS].sort()); // nothing claimed for the V2 ones
    }
  });

  it('turns meals into categories with their names, times and ids, and saves the name on each entry', async () => {
    const db = await open(await v1Database());
    const settings = await getSettings(db);
    expect(settings.categories).toEqual([
      { id: 'breakfast', name: 'Morning', time: '06:30', status: 'active' },
      { id: 'lunch', name: 'Lunch', time: null, status: 'active' },
      { id: 'dinner', name: 'Snack', time: '19:00', status: 'active' }, // V1 allowed two equal names: both are kept
      { id: 'snacks', name: 'Snack', time: null, status: 'active' },
    ]);
    expect(settings).toMatchObject({ calorieVisibility: false, onboardingComplete: true, units: 'metric', personal: null });
    for (const e of await db.entries.toArray()) expect(e.mealLabel).toBe(settings.categories.find((c) => c.id === e.meal)!.name);
  });

  it('keeps goals and starts the target history on the day the targets were last changed', async () => {
    const db = await open(await v1Database());
    const goals = await getGoals(db);
    expect(goals).toMatchObject({ goal: 'custom', additionalGoal: null, customText: null, nutrients: ['fiber', 'protein', 'sodium'] });
    expect(goals.targetHistory).toEqual([{ from: '2026-12-01', targets: goals.targets }]);
    expect(targetsOn(goals, '2026-11-30')).toBeNull(); // V1 did not record earlier targets, so none are claimed
    expect(targetsOn(goals, '2026-12-05')).toEqual(goals.targets);
  });

  it('gives custom foods the V2 nutrients as unknown, never as zero', async () => {
    const db = await open(await v1Database());
    const bar = await db.menuItems.get('menu:v1-bar-0001');
    if (bar?.kind !== 'custom-food') throw new Error('fixture');
    expect(bar.data.nutrients).toEqual([190, 4, 29, 7, null, 12, 0, null, ...V2_KEYS.map(() => null)]);
  });

  it('upgraded entries can be edited, moved and added to like new ones', async () => {
    const db = await open(await v1Database());
    const ctx = { epoch: (await readState(db)).epoch, now: V1_NOW };
    const [e] = await db.entries.toArray();
    const moved = await updateEntry(db, ctx, e.id, e.rev, { quantity: 2, meal: 'lunch' });
    expect(moved).toMatchObject({ meal: 'lunch', mealLabel: 'Lunch' });
    await addEntries(db, ctx, { actionId: 'action-0001', createdAt: V1_NOW.toISOString(), date: '2026-12-01', meal: 'breakfast', items: [riceItem()] });
    const backup = await generateBackup(db, V1_NOW, 'test');
    expect(backup.counts.entries).toBe(16);
  });
});

describe('a failed or interrupted upgrade', () => {
  const damaged = (change: (d: V1Data) => void) => {
    const { data } = v1Backup();
    change(data);
    return data;
  };
  const last = (d: V1Data) => (d.entries.at(-1)!.snapshot as { nutrients: Record<string, unknown> }).nutrients;
  const cases: [string, V1Data][] = [
    ['an unknown value stored as 0', damaged((d) => (last(d).fiber = { value: 0, status: 'unknown', missing: 1, estimated: false }))],
    ['a known value without its number', damaged((d) => (last(d).energy = { value: null, status: 'complete', missing: 0, estimated: false }))],
    ['a missing nutrient', damaged((d) => delete last(d).energy)],
    ['a damaged saved food', damaged((d) => ((d.menuItems[0].data as { nutrients: unknown }).nutrients = [1, 2]))],
    ['damaged goals, upgraded after every entry', damaged((d) => (d.goals.targets = null))],
  ];
  it.each(cases)('stops at %s and leaves the V1 database exactly as it was', async (_, data) => {
    const factory = await v1Database(data);
    const before = await rawDump(factory);
    const refused = await check(factory);
    if (refused.status !== 'unsafe') throw new Error('expected a refusal'); // refused before it starts
    // The copy the person can keep holds everything, damage included.
    expect((JSON.parse(refused.copy.text) as { data: V1Data }).data).toEqual(JSON.parse(JSON.stringify(data)));
    expect(refused.counts).toEqual({ entries: 15, menuItems: 3 });
    expect(await code(open(factory))).toBe('UpgradeFailed'); // and rolled back if it starts anyway
    const after = await rawDump(factory);
    expect(after).toEqual(before);
    expect(after.version).toBe(1);
  });
});

describe('the check before an upgrade', () => {
  it('makes a backup that V1 and V2 can restore, and changes nothing', async () => {
    const factory = await v1Database();
    const before = await rawDump(factory);
    const result = await check(factory);
    if (result.status !== 'ready' || !('text' in result.backup)) throw new Error('not ready');
    expect(result.counts).toEqual({ entries: 15, menuItems: 3, customFoods: 1, recipes: 1, meals: 1 });
    expect(result.dateRange).toEqual({ from: '2026-11-28', to: '2026-12-01' });
    expect(result.stamp).toEqual({ epoch: 'v1-epoch-0001', changeCounter: 42 });
    const file = JSON.parse(result.backup.text) as ReturnType<typeof v1Backup>;
    expect(file.format).toBe(1); // V1's own format, so the released V1 could restore it too
    expect(file.data).toEqual(v1Backup().data);
    const restored = validateBackup(result.backup.text, V1_NOW);
    if (!restored.ok) throw new Error(restored.errors.join('\n'));
    expectV1Totals(restored.backup.data.entries);
    expect(await rawDump(factory)).toEqual(before);
    expect(await olderDataStamp({ indexedDB: factory, IDBKeyRange })).toEqual(result.stamp);
  });

  it('is not needed for a new device, for V2 data, or for V1 data nobody has used', async () => {
    const { factory } = await freshDb();
    expect((await check(factory)).status).toBe('not-needed');
    expect((await check(new (factory.constructor as new () => IDBFactory)())).status).toBe('not-needed');
    const { data } = v1Backup();
    const unused = { ...data, entries: [], menuItems: [], settings: { ...data.settings, onboardingComplete: false } };
    expect((await check(await v1Database(unused))).status).toBe('not-needed');
    expect((await check(await v1Database({ ...unused, settings: data.settings }))).status).toBe('ready'); // goals were chosen
  });

  it('still allows the upgrade when no restorable file can be made, and says why', async () => {
    const factory = await v1Database();
    expect(await check(factory, 1000)).toMatchObject({ status: 'ready', backup: { unavailable: 'too-large' } });
    // The device clock was ahead when these were logged and has been corrected since.
    expect(await check(factory, undefined, new Date('2026-11-01T12:00:00.000Z'))).toMatchObject({ status: 'ready', backup: { unavailable: 'future-dates' } });
  });

  it('notices anything an upgrade would lose, change or invent', () => {
    const before = v1Backup().data;
    const validated = validateBackup(JSON.stringify(v1Backup()), V1_NOW);
    if (!validated.ok) throw new Error('fixture');
    const after = () => structuredClone(validated.backup.data) as unknown as V1Data;
    const nutrientsOf = (d: V1Data, i: number) => (d.entries[i].snapshot as { nutrients: Record<string, unknown> }).nutrients;
    expect(upgradeDifferences(before, after())).toEqual([]);
    const changes: ((d: V1Data) => unknown)[] = [
      (d) => d.entries.pop(),
      (d) => (nutrientsOf(d, 0).energy = 0),
      (d) => (nutrientsOf(d, 0).energy = (nutrientsOf(d, 0).energy as number) + 1e-9),
      (d) => (nutrientsOf(d, 0).iron = 0), // a zero nobody measured
      (d) => (d.entries[0].date = '2026-11-27'),
      (d) => ((d.menuItems[0].data as { nutrients: unknown[] }).nutrients[20] = 0),
      (d) => (d.goals.nutrients = []),
      (d) => (d.settings.calorieVisibility = true),
    ];
    for (const change of changes) {
      const d = after();
      change(d);
      expect(upgradeDifferences(before, d), String(change)).toHaveLength(1);
    }
  });
});

describe('backup files across versions', () => {
  it('a V1 backup restores into V2 with the same totals, and a V2 backup of it restores to equal data', async () => {
    const { db } = await freshDb();
    const validated = validateBackup(JSON.stringify(v1Backup()), V1_NOW);
    if (!validated.ok) throw new Error(validated.errors.join('\n'));
    expect(validated.preview.format).toBe(1);
    await restoreBackup(db, validated, { confirmed: true, expectedStamp: await currentStamp(db), now: V1_NOW });
    const restored = await everything(db);
    expectV1Totals(restored.entries);
    // The same functions run on the device, so both paths give the same records.
    expect(restored).toEqual(await everything(await open(await v1Database())));

    const v2 = await generateBackup(db, V1_NOW, 'test');
    const again = validateBackup(v2.text, V1_NOW);
    if (!again.ok) throw new Error(again.errors.join('\n'));
    const other = await freshDb();
    await restoreBackup(other.db, again, { confirmed: true, expectedStamp: await currentStamp(other.db), now: V1_NOW });
    expect(await everything(other.db)).toEqual(restored);
  });

  it('refuses a V1 file whose values contradict themselves', () => {
    const f = v1Backup();
    (f.data.entries[0].snapshot as { nutrients: Record<string, unknown> }).nutrients.fiber = { value: 0, status: 'unknown', missing: 1, estimated: false };
    const r = validateBackup(JSON.stringify(f), V1_NOW);
    expect(r.ok ? [] : r.errors[0]).toMatch(/could not be upgraded: .*fiber.*disagree/);
  });

  it('refuses an entry or tag in a category the backup does not list, so nothing is restored out of sight', () => {
    const r = validateBackup(JSON.stringify(v1Backup()), V1_NOW);
    if (!r.ok) throw new Error('fixture');
    const f = structuredClone(r.backup);
    f.data.entries[0].meal = 'cat-00000001';
    const refused = validateBackup(JSON.stringify(f), V1_NOW);
    expect(refused.ok ? [] : refused.errors).toEqual(['entries[0].meal: is not one of the meal categories in this backup']);
    f.data.settings.categories.push({ id: 'cat-00000001', name: 'Pre-workout', time: null, status: 'archived' });
    expect(validateBackup(JSON.stringify(f), V1_NOW).ok).toBe(true);
  });
});

describe('five years of V1 data', () => {
  it('keeps every entry, portion, value, saved item, goal and day total, on the device and from a backup', { timeout: 120_000 }, async () => {
    const { data } = fiveYears();
    const later = new Date('2026-12-23T12:00:00.000Z');
    const factory = await v1Database(data);
    const ready = await check(factory, undefined, later);
    expect(ready).toMatchObject({ status: 'ready', counts: { entries: data.entries.length }, dateRange: { from: '2021-12-22', to: '2026-12-21' } });
    if (ready.status !== 'ready' || !('text' in ready.backup)) throw new Error('expected a backup');
    const db = await openDatabase({ now: later, indexedDB: factory, IDBKeyRange });
    // The backup made before the update, restored on a new device, gives the same data.
    const restored = await freshDb();
    await restoreBackup(restored.db, validateBackup(ready.backup.text, later), { confirmed: true, expectedStamp: await currentStamp(restored.db), now: later });

    const totals = fiveYearsTotals();
    for (const source of [db, restored.db]) {
      // Compared field by field here, not by the app's own check.
      const entries = new Map((await source.entries.toArray()).map((e) => [e.id, e]));
      expect(entries.size).toBe(data.entries.length);
      const wrong: string[] = [];
      for (const before of data.entries) {
        const after = entries.get(before.id as string);
        if (!after) {
          wrong.push(`${String(before.id)} is missing`);
          continue;
        }
        const { snapshot, ...rest } = before as { snapshot: { nutrients: Record<string, unknown> } };
        const { snapshot: now, mealLabel, ...restNow } = after;
        const label = (data.settings.mealSlots as { id: string; name: string }[]).find((s) => s.id === before.meal)!.name;
        const { nutrients, ...about } = snapshot;
        const { nutrients: nutrientsNow, ...aboutNow } = now;
        const values = Object.fromEntries(Object.entries(nutrientsNow).map(([k, v]) => [k, expandAmount(v)]));
        const same = (a: unknown, b: unknown) => isDeepStrictEqual(a, b);
        if (mealLabel !== label || !same(rest, restNow) || !same(about, aboutNow) || !same(nutrients, values)) wrong.push(String(before.id));
      }
      expect(wrong).toEqual([]);

      const items = await source.menuItems.toArray();
      expect(items).toHaveLength(data.menuItems.length);
      for (const before of data.menuItems as unknown as { id: string; kind: string; data: { nutrients: unknown[] } }[]) {
        const after = items.find((m) => m.id === before.id)!;
        if (before.kind !== 'custom-food') expect(after).toEqual(before);
        else expect(after).toEqual({ ...before, data: { ...before.data, nutrients: [...before.data.nutrients, ...V2_KEYS.map(() => null)] } });
      }
      expect(await getGoals(source)).toMatchObject(data.goals);

      const byDate = new Map<string, EntryRecord[]>();
      for (const e of entries.values()) byDate.set(e.date, [...(byDate.get(e.date) ?? []), e]);
      expect([...byDate.keys()].sort()).toEqual(Object.keys(totals));
      for (const [date, list] of byDate) {
        const nutrition = totalsOf(list, date);
        for (const k of V1_KEYS) if (!isDeepStrictEqual(nutrition[k], totals[date][k])) expect(nutrition[k], `${date} ${k}`).toEqual(totals[date][k]);
      }
    }
  });
});
