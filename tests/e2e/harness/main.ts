// Exposes the storage module to Playwright tests as window.harness. Made-up foods only: no real user data.
import Dexie from 'dexie';
import { resolveAmount } from '../../../src/nutrition/amount.ts';
import { customFood, databaseFood } from '../../../src/nutrition/food.ts';
import { NUTRIENTS, type FoodRecord } from '../../../src/nutrition/foodRecord.ts';
import { localDateKey } from '../../../src/nutrition/dates.ts';
import { createSnapshot, entryNutrition } from '../../../src/nutrition/snapshot.ts';
import { dayTotal } from '../../../src/nutrition/totals.ts';
import * as storage from '../../../src/storage/index.ts';

/** The eight V1 values; the V2 nutrients are unknown. */
const v1 = (...eight: (number | null)[]) => NUTRIENTS.map((_, i) => eight[i] ?? null);

const rice: FoodRecord = {
  id: 'sr:100001', name: 'Test rice', category: 0, dataset: 'sr',
  nutrients: v1(130, 2.7, 28, 0.3, 0.4, 0.1, 0, 1), portions: [{ label: '1 cup', grams: 158 }],
  sources: { addedSugar: 'review' }, reviews: { addedSugar: { status: 'none', reason: 'test' } },
};
const dal: FoodRecord = {
  id: 'fndds:200002', name: 'Test dal', category: 0, dataset: 'fndds',
  nutrients: v1(116, 9, 20, 0.4, null, null, null, 2), portions: [{ label: '1 cup', grams: 198 }],
};

function item(kind: 'rice' | 'dal' | 'bar', quantity = 1): storage.NewEntryItem {
  if (kind === 'rice') {
    const it = databaseFood(rice);
    const amount = resolveAmount(it, { quantity, unit: { kind: 'measure', label: '1 cup', grams: 158 } });
    return { amount, snapshot: createSnapshot(it, amount) };
  }
  if (kind === 'dal') {
    const it = databaseFood(dal);
    const amount = resolveAmount(it, { quantity: 150 * quantity, unit: { kind: 'grams', measured: 'estimated' } });
    return { amount, snapshot: createSnapshot(it, amount) };
  }
  const it = customFood({ id: 'menu:bar-0001', name: 'Test bar', serving: { label: '1 bar', grams: null }, nutrients: v1(190, 4, 29, 7, null, 12, 9, null), estimated: ['addedSugar'] });
  const amount = resolveAmount(it, { quantity, unit: { kind: 'serving' } });
  return { amount, snapshot: createSnapshot(it, amount, { version: 1 }) };
}

/** A test-only next schema version with a new index and a record upgrade. */
const NEXT: storage.SchemaDefinition = {
  version: 3,
  schema: { ...storage.SCHEMA, 3: { ...storage.SCHEMA[2], entries: `${storage.SCHEMA[2].entries}, updatedAt` } },
  upgrades: { ...storage.UPGRADES, 3: { entries: (r) => ({ ...r, upgradedTo3: true }) } },
};
const BROKEN_NEXT: storage.SchemaDefinition = {
  ...NEXT,
  upgrades: { ...storage.UPGRADES, 3: { entries: () => { throw new Error('test migration failure'); } } },
};

async function code(p: Promise<unknown>): Promise<string> {
  try {
    await p;
    return 'no error';
  } catch (e) {
    return e instanceof storage.StorageError ? e.code : `not a StorageError: ${String(e)}`;
  }
}

/** Opens the database and returns it with a write context for this tab. */
async function open(options: storage.OpenOptions = {}) {
  const db = await storage.openDatabase(options);
  const ctx = { epoch: (await storage.readState(db)).epoch, now: new Date() };
  return { db, ctx };
}

type V1Data = { entries: object[]; menuItems: object[]; goals: object; settings: object };

/** Creates a database as the released V1 left it (Dexie version 1), holding `data`. */
async function createV1(data: V1Data, name = storage.DATABASE_NAME) {
  const db = new Dexie(name);
  db.version(1).stores(storage.SCHEMA[1]);
  await db.open();
  await Promise.all([db.table('entries').bulkAdd(data.entries), db.table('menuItems').bulkAdd(data.menuItems), db.table('goals').add(data.goals), db.table('settings').add(data.settings)]);
  await db.table('meta').add({ key: 'state', format: 1, epoch: 'v1-epoch-0001', changeCounter: 42, createdAt: '2026-11-28T08:00:00.000Z', lastBackupSavedAt: null, actionsPrunedBefore: null });
  db.close();
}

/** A database's version and contents, read without upgrading it. */
async function dump(name = storage.DATABASE_NAME) {
  const db = new Dexie(name);
  await db.open();
  const tables = Object.fromEntries(await Promise.all(db.tables.map(async (t) => [t.name, await t.toArray()] as const)));
  const version = db.verno;
  db.close();
  return { version, tables };
}

/** A fingerprint of a database: its version, how many records each table has, and one hash over all of them. */
async function digest(name = storage.DATABASE_NAME) {
  const { version, tables } = await dump(name);
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(tables)));
  return { version, counts: Object.fromEntries(Object.entries(tables).map(([t, r]) => [t, r.length])), hash: Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('') };
}

/** Daily totals by the nutrition engine, by date. */
function dayTotals(entries: storage.EntryRecord[]) {
  const all = entries.map((e) => ({ date: e.date, meal: e.meal, nutrition: entryNutrition(e.snapshot, e.amount) }));
  return Object.fromEntries([...new Set(entries.map((e) => e.date))].map((d) => [d, dayTotal(all, d).nutrition!]));
}

/** V1 data with `times` more copies of its entries (new ids), so an upgrade takes a moment. */
function manyEntries(data: V1Data, times: number): V1Data {
  return { ...data, entries: [...data.entries, ...Array.from({ length: times }, (_, n) => data.entries.map((e) => ({ ...e, id: `${(e as { id: string }).id}-${n}` }))).flat()] };
}

const today = () => localDateKey(new Date());
const harness = { storage, item, NEXT, BROKEN_NEXT, code, open, createV1, manyEntries, dump, digest, dayTotals, today, versionChanges: 0 };
declare global {
  interface Window {
    harness: typeof harness;
  }
}
window.harness = harness;
document.getElementById('status')!.textContent = 'ready';
