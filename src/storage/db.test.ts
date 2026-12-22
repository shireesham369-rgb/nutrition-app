// @vitest-environment node
// Opening, first-run defaults, schema versions and upgrades, newer data, failed migrations and failed
// transactions (approved Milestone 3 refinements).
import Dexie from 'dexie';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { CURRENT_SCHEMA, NutritionDb, openDatabase, readState, SCHEMA, UPGRADES, type SchemaDefinition } from './db.ts';
import { addEntries, entriesForDate } from './entries.ts';
import { StorageError } from './errors.ts';
import { getGoals, getSettings, updateSettings } from './profile.ts';
import { dalItem, freshDb, ids, NOW, riceItem, TODAY } from './testing/helpers.ts';

async function code(p: Promise<unknown>): Promise<string> {
  try {
    await p;
    return 'no error';
  } catch (e) {
    return e instanceof StorageError ? e.code : `not a StorageError: ${String(e)}`;
  }
}

/** A test-only next version (3): one new index and a record upgrade that adds a field to every entry. */
const NEXT: SchemaDefinition = {
  version: 3,
  schema: { ...SCHEMA, 3: { ...SCHEMA[2], entries: `${SCHEMA[2].entries}, updatedAt` } },
  upgrades: { ...UPGRADES, 3: { entries: (r) => ({ ...r, upgradedTo3: true }) } },
};

describe('opening', () => {
  it('creates the five tables and first-run defaults', async () => {
    const { db } = await freshDb();
    expect(db.tables.map((t) => t.name).sort()).toEqual(['entries', 'goals', 'menuItems', 'meta', 'settings']);
    expect(await getGoals(db)).toMatchObject({ goal: null, nutrients: [], targets: {}, rev: 1 });
    const settings = await getSettings(db);
    expect(settings.calorieVisibility).toBe(true); // approved default
    expect(settings.onboardingComplete).toBe(false);
    expect(await readState(db)).toMatchObject({ format: 2, changeCounter: 0, lastBackupSavedAt: null });
  });

  it('has every approved index, and generated entry ids are unique', async () => {
    const { db, ctx } = await freshDb();
    expect(db.entries.schema.indexes.map((i) => i.name).sort()).toEqual(['[date+meal]', '[foodKey+createdAt]', '[meal+date]', 'actionId', 'createdAt', 'date'].sort());
    expect(db.menuItems.schema.indexes.map((i) => i.name).sort()).toEqual(['[kind+status]', 'kind', 'updatedAt']);
    expect(db.entries.schema.primKey.name).toBe('id');
    expect(db.meta.schema.primKey.name).toBe('key');
    const items = Array.from({ length: 200 }, () => riceItem());
    const r = await addEntries(db, ctx, { actionId: 'action-0001', createdAt: NOW.toISOString(), date: TODAY, meal: 'lunch', items });
    expect(new Set(r.entries.map((e) => e.id)).size).toBe(200);
  });

  it('keeps existing data and the epoch when opened again', async () => {
    const { db, ctx, factory } = await freshDb();
    await addEntries(db, ctx, { createdAt: ctx.now.toISOString(), actionId: 'action-0001', date: TODAY, meal: 'lunch', items: [riceItem()] });
    db.close();
    const again = await freshDb({ factory });
    expect(again.ctx.epoch).toBe(ctx.epoch);
    expect((await entriesForDate(again.db, TODAY)).length).toBe(1);
  });

  it('reports Unavailable when the browser has no IndexedDB', async () => {
    const saved = (globalThis as { indexedDB?: unknown }).indexedDB;
    delete (globalThis as { indexedDB?: unknown }).indexedDB;
    try {
      expect(await code(openDatabase({ name: 'no-idb' }))).toBe('Unavailable');
    } finally {
      if (saved) (globalThis as { indexedDB?: unknown }).indexedDB = saved;
    }
  });
});

describe('newer data is refused (Dexie does not always refuse it)', () => {
  it('verifies the Dexie behaviour: a lower declared version opens a higher installed one silently', async () => {
    const factory = new IDBFactory();
    const v2 = new NutritionDb('probe', NEXT, factory, IDBKeyRange);
    await v2.open();
    v2.close();
    const v1 = new Dexie('probe', { indexedDB: factory, IDBKeyRange });
    v1.version(1).stores(SCHEMA[1]);
    await expect(v1.open()).resolves.toBeDefined(); // no VersionError from Dexie 4
    v1.close();
  });

  it('openDatabase refuses a database upgraded by a newer app version, and leaves it unchanged', async () => {
    const factory = new IDBFactory();
    const newer = await openDatabase({ name: 'n', definition: NEXT, indexedDB: factory, IDBKeyRange, now: NOW });
    const ctx = { epoch: (await readState(newer)).epoch, now: NOW };
    await addEntries(newer, ctx, { createdAt: ctx.now.toISOString(), actionId: 'action-0001', date: TODAY, meal: 'lunch', items: [riceItem()] });
    newer.close();
    expect(await code(openDatabase({ name: 'n', indexedDB: factory, IDBKeyRange, now: NOW }))).toBe('VersionTooNew');
    const check = await openDatabase({ name: 'n', definition: NEXT, indexedDB: factory, IDBKeyRange, now: NOW });
    expect(await check.entries.count()).toBe(1);
    expect(check.verno).toBe(3);
  });

  it('refuses data whose stored format is newer even when the IndexedDB version matches', async () => {
    const { db, factory } = await freshDb();
    await db.meta.put({ ...(await readState(db)), format: 9 });
    db.close();
    expect(await code(freshDb({ factory }))).toBe('VersionTooNew');
  });
});

describe('upgrades', () => {
  it('upgrades data to a test version 3 in place, keeping every record', async () => {
    const { db, ctx, factory } = await freshDb();
    await addEntries(db, ctx, { createdAt: ctx.now.toISOString(), actionId: 'action-0001', date: TODAY, meal: 'lunch', items: [riceItem(), dalItem()] }, ids());
    db.close();
    const next = await openDatabase({ definition: NEXT, indexedDB: factory, IDBKeyRange, now: NOW });
    const entries = await next.entries.toArray();
    expect(entries.length).toBe(2);
    expect(entries.every((e) => (e as unknown as { upgradedTo3: boolean }).upgradedTo3)).toBe(true);
    expect((await readState(next)).format).toBe(3);
    expect((await readState(next)).epoch).toBe(ctx.epoch);
    expect(await next.entries.where('updatedAt').above('').count()).toBe(2); // the new index works
  });

  it('a failed migration keeps the existing data and version', async () => {
    const { db, ctx, factory } = await freshDb();
    await addEntries(db, ctx, { createdAt: ctx.now.toISOString(), actionId: 'action-0001', date: TODAY, meal: 'lunch', items: [riceItem(), dalItem()] }, ids());
    db.close();
    const broken: SchemaDefinition = {
      ...NEXT,
      upgrades: {
        ...UPGRADES,
        3: {
          entries: (r) => {
            if (r.id === 'entry-000002') throw new Error('test migration failure');
            return { ...r, upgradedTo3: true };
          },
        },
      },
    };
    const failure = await code(openDatabase({ definition: broken, indexedDB: factory, IDBKeyRange, now: NOW }));
    expect(failure).toBe('UpgradeFailed');
    const after = await freshDb({ factory });
    expect(after.db.verno).toBe(2);
    expect(after.db.backendDB().version).toBe(20);
    const entries = await after.db.entries.toArray();
    expect(entries.length).toBe(2);
    expect(entries.some((e) => 'upgradedTo3' in e)).toBe(false);
  });

  it('another tab opening a newer version closes this connection instead of blocking the upgrade', async () => {
    let told = false;
    const factory = new IDBFactory();
    const old = await openDatabase({ indexedDB: factory, IDBKeyRange, now: NOW, onVersionChange: () => (told = true) });
    const next = await openDatabase({ definition: NEXT, indexedDB: factory, IDBKeyRange, now: NOW });
    expect(told).toBe(true);
    expect(old.isOpen()).toBe(false);
    expect(next.verno).toBe(3);
  });
});

describe('failed transactions keep existing data', () => {
  it('a quota error part-way through an add rolls back every entry of the action', async () => {
    const { db, ctx } = await freshDb();
    await addEntries(db, ctx, { createdAt: ctx.now.toISOString(), actionId: 'action-0001', date: TODAY, meal: 'lunch', items: [riceItem()] }, ids('kept'));
    const before = await readState(db);
    // The entries are written first; the browser then refuses the action record for lack of space.
    db.meta.hook('creating', (key) => {
      if (String(key).startsWith('action:')) throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
    });
    expect(await code(addEntries(db, ctx, { createdAt: ctx.now.toISOString(), actionId: 'action-0002', date: TODAY, meal: 'dinner', items: [riceItem(), dalItem()] }, ids('lost')))).toBe('QuotaExceeded');
    expect((await entriesForDate(db, TODAY)).map((e) => e.id)).toEqual(['kept-000001']);
    expect(await readState(db)).toEqual(before);
  });

  it('any other failure inside a write is WriteFailed and rolls back', async () => {
    const { db, ctx } = await freshDb();
    const settings = await getSettings(db);
    db.meta.hook('updating', () => {
      throw new Error('disk error');
    });
    expect(await code(updateSettings(db, ctx, settings.rev, { calorieVisibility: false }))).toBe('WriteFailed');
    expect((await getSettings(db)).calorieVisibility).toBe(true);
  });

  it('the current schema is version 2', () => {
    expect(CURRENT_SCHEMA.version).toBe(2);
  });
});
