// Test helpers for storage (imported by tests only). Every database is a fresh fake IndexedDB, with
// made-up foods: no real user data.
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { resolveAmount, type AmountInput } from '../../nutrition/amount.ts';
import { customFood, databaseFood } from '../../nutrition/food.ts';
import { createSnapshot } from '../../nutrition/snapshot.ts';
import { testFood, values } from '../../nutrition/testing/fixtures.ts';
import { openDatabase, readState, type OpenOptions, type WriteContext } from '../db.ts';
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
  const item = customFood({ id, name: 'Granola bar', serving: { label: '1 bar', grams: null }, nutrients: [190, 4, 29, 7, null, 12, 9, null], estimated: ['addedSugar'] });
  const amount = resolveAmount(item, { quantity: servings, unit: { kind: 'serving' } });
  return { amount, snapshot: createSnapshot(item, amount, { version: 1 }) };
}

/** A counter-based id generator, so tests can predict ids. */
export function ids(prefix = 'entry') {
  let n = 0;
  return () => `${prefix}-${String(++n).padStart(6, '0')}`;
}
