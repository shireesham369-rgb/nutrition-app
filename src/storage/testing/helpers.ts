// Test helpers for storage (imported by tests only). Every database is a fresh fake IndexedDB, with
// made-up foods: no real user data.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import Dexie from 'dexie';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { resolveAmount, type AmountInput } from '../../nutrition/amount.ts';
import { customFood, databaseFood } from '../../nutrition/food.ts';
import { createSnapshot } from '../../nutrition/snapshot.ts';
import { testFood, values, v1Values } from '../../nutrition/testing/fixtures.ts';
import { openDatabase, readState, SCHEMA, type OpenOptions, type WriteContext } from '../db.ts';
import type { NewEntryItem } from '../entries.ts';
import type { NutritionDb } from '../db.ts';

/** A fixed "now": 18 Dec 2026, midday UTC. Local today in the test time zone (UTC) is 2026-12-18. */
export const NOW = new Date('2026-12-18T12:00:00.000Z');
export const TODAY = '2026-12-18';

export async function freshDb(options: OpenOptions & { factory?: IDBFactory } = {}): Promise<{ db: NutritionDb; ctx: WriteContext; factory: IDBFactory }> {
  const factory = options.factory ?? new IDBFactory();
  const db = await openDatabase({ now: NOW, ...options, indexedDB: factory, IDBKeyRange });
  const ctx = { epoch: (await readState(db)).epoch, now: NOW };
  return { db, ctx, factory };
}

export { IDBKeyRange };

/** A complete food: every nutrient known (with a genuine 0 for added sugar). */
export const rice = testFood('sr:100001', values({ energy: 130, protein: 2.7, carbs: 28, fat: 0.3, fiber: 0.4, sugar: 0.1, addedSugar: 0, sodium: 1 }), [{ label: '1 cup', grams: 158 }]);
/** A food with unknown fibre, sugar and added sugar: null, never 0. */
export const dal = testFood('fndds:200002', values({ energy: 116, protein: 9, carbs: 20, fat: 0.4, sodium: 2 }), [{ label: '1 cup', grams: 198 }]);

export function riceItem(quantity = 1, unit: AmountInput['unit'] = { kind: 'measure', label: '1 cup', grams: 158 }): NewEntryItem {
  const item = databaseFood(rice);
  const amount = resolveAmount(item, { quantity, unit });
  return { amount, snapshot: createSnapshot(item, amount, { datasetRelease: 'SR Legacy 2018' }) };
}

export function dalItem(grams = 150, measured: 'weighed' | 'estimated' = 'estimated'): NewEntryItem {
  const item = databaseFood(dal);
  const amount = resolveAmount(item, { quantity: grams, unit: { kind: 'grams', measured } });
  return { amount, snapshot: createSnapshot(item, amount, { datasetRelease: 'FNDDS 2021-2023' }) };
}

/** A custom food logged by servings, with an estimated nutrient and unknown values. */
export function granolaItem(id = 'menu:granola-0001', servings = 1): NewEntryItem {
  const item = customFood({ id, name: 'Granola bar', serving: { label: '1 bar', grams: null }, nutrients: v1Values(190, 4, 29, 7, null, 12, 9, null), estimated: ['addedSugar'] });
  const amount = resolveAmount(item, { quantity: servings, unit: { kind: 'serving' } });
  return { amount, snapshot: createSnapshot(item, amount, { version: 1 }) };
}

/** A counter-based id generator, so tests can predict ids. */
export function ids(prefix = 'entry') {
  let n = 0;
  return () => `${prefix}-${String(++n).padStart(6, '0')}`;
}

/**
 * A backup made by the released V1 code (1.0.0) from made-up data that covers what V1 could store: every
 * kind of source and unit, known zeros, unknowns, partial recipes, estimates, renamed meals (two with the
 * same name), an edited entry, a deleted source, a repeat of it, and entries without a position. The totals
 * were calculated by V1's own engine, so they check the upgrade independently of this code.
 */
const v1File = (name: string) => readFileSync(new URL(`./${name}`, import.meta.url), 'utf8');
export const V1_NOW = new Date('2026-12-01T12:00:00.000Z');
export const v1Backup = () => JSON.parse(v1File('v1-backup.json')) as { app: string; format: number; exportedAt: string; appVersion: string; data: V1Data };
export const v1DayTotals = () => JSON.parse(v1File('v1-day-totals.json')) as Record<string, Record<string, { value: number | null; status: string; missing: number; estimated: boolean }>>;
/** Five years of made-up V1 data, written by the released V1 code (make-five-years.ts), and V1's day totals. */
const unzipped = (name: string) => JSON.parse(gunzipSync(readFileSync(new URL(`./${name}.json.gz`, import.meta.url))).toString());
export const fiveYears = () => unzipped('v1-five-years') as { data: V1Data };
export const fiveYearsTotals = () => unzipped('v1-five-years-totals') as ReturnType<typeof v1DayTotals>;
export interface V1Data {
  entries: Record<string, unknown>[];
  menuItems: Record<string, unknown>[];
  goals: Record<string, unknown>;
  settings: Record<string, unknown>;
}

/** Creates a V1 database (Dexie version 1) holding `data`, as V1 left it on the device. */
export async function v1Database(data: V1Data = v1Backup().data, name = 'nutrition-app', factory = new IDBFactory()) {
  const db = new Dexie(name, { indexedDB: factory, IDBKeyRange });
  db.version(1).stores(SCHEMA[1]);
  await db.open();
  await db.table('entries').bulkAdd(data.entries);
  await db.table('menuItems').bulkAdd(data.menuItems);
  await db.table('goals').add(data.goals);
  await db.table('settings').add(data.settings);
  await db.table('meta').bulkAdd([
    { key: 'state', format: 1, epoch: 'v1-epoch-0001', changeCounter: 42, createdAt: '2026-11-28T08:00:00.000Z', lastBackupSavedAt: null, actionsPrunedBefore: null },
    { key: 'action:v1-action-repeat', actionId: 'v1-action-repeat', fingerprint: 'x', entryIds: [], status: 'applied', createdAt: '2026-12-01T09:00:00.000Z' },
  ]);
  db.close();
  return factory;
}

/** Everything in a database at whatever version is installed, read without upgrading it. */
export async function rawDump(factory: IDBFactory, name = 'nutrition-app') {
  const db = new Dexie(name, { indexedDB: factory, IDBKeyRange });
  await db.open();
  const tables = Object.fromEntries(await Promise.all(db.tables.map(async (t) => [t.name, await t.toArray()] as const)));
  const version = db.verno;
  db.close();
  return { version, tables };
}
