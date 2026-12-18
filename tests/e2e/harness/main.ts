// Exposes the storage module to Playwright tests as window.harness. Made-up foods only: no real user data.
import { resolveAmount } from '../../../src/nutrition/amount.ts';
import { customFood, databaseFood } from '../../../src/nutrition/food.ts';
import type { FoodRecord } from '../../../src/nutrition/foodRecord.ts';
import { localDateKey } from '../../../src/nutrition/dates.ts';
import { createSnapshot } from '../../../src/nutrition/snapshot.ts';
import * as storage from '../../../src/storage/index.ts';

const rice: FoodRecord = {
  id: 'sr:100001', name: 'Test rice', category: 0, dataset: 'sr',
  nutrients: [130, 2.7, 28, 0.3, 0.4, 0.1, 0, 1], portions: [{ label: '1 cup', grams: 158 }],
  sources: { addedSugar: 'review' }, reviews: { addedSugar: { status: 'none', reason: 'test' } },
};
const dal: FoodRecord = {
  id: 'fndds:200002', name: 'Test dal', category: 0, dataset: 'fndds',
  nutrients: [116, 9, 20, 0.4, null, null, null, 2], portions: [{ label: '1 cup', grams: 198 }],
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
  const it = customFood({ id: 'menu:bar-0001', name: 'Test bar', serving: { label: '1 bar', grams: null }, nutrients: [190, 4, 29, 7, null, 12, 9, null], estimated: ['addedSugar'] });
  const amount = resolveAmount(it, { quantity, unit: { kind: 'serving' } });
  return { amount, snapshot: createSnapshot(it, amount, { version: 1 }) };
}

/** A test-only schema version 2 with a new index and a record upgrade. */
const V2: storage.SchemaDefinition = {
  version: 2,
  schema: { ...storage.SCHEMA, 2: { ...storage.SCHEMA[1], entries: `${storage.SCHEMA[1].entries}, updatedAt` } },
  upgrades: { 2: { entries: (r) => ({ ...r, upgradedTo2: true }) } },
};
const BROKEN_V2: storage.SchemaDefinition = {
  ...V2,
  upgrades: { 2: { entries: () => { throw new Error('test migration failure'); } } },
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

const today = () => localDateKey(new Date());
const harness = { storage, item, V2, BROKEN_V2, code, open, today, versionChanges: 0 };
declare global {
  interface Window {
    harness: typeof harness;
  }
}
window.harness = harness;
document.getElementById('status')!.textContent = 'ready';
