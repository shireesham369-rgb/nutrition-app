// Review tool, in pull request previews only: turns this preview's database back into one saved by V1, so
// the update from V1 can be tried on a real device. Production builds leave this file out (vite.config.ts,
// __PREVIEW_BUILD__), and it refuses any database that is not a preview's.
import Dexie from 'dexie';
import sample from '../storage/testing/v1-backup.json';
import fiveYearsUrl from '../storage/testing/v1-five-years.json.gz?url';
import fiveYearsTotalsUrl from '../storage/testing/v1-five-years-totals.json.gz?url';
import { dayTotal, entryNutrition } from '../nutrition/index.ts';
import { DATABASE_NAME, newState, SCHEMA, type NutritionDb } from '../storage/index.ts';
import { upgradeDifferences, V1_KEYS } from '../storage/upgradeV1.ts';

/** `interrupt`: the next update stops halfway, to be closed there. */
export type V1Source = ({ kind: 'sample' } | { kind: 'damaged' } | { kind: 'five-years' } | { kind: 'file'; text: string }) & { interrupt?: boolean };
interface V1File {
  app: string;
  format: number;
  data: { entries: { snapshot: { nutrients: Record<string, unknown> } }[]; menuItems: object[]; goals: object; settings: object };
}

/** Reads a gzipped JSON file of this preview. */
async function unpack(url: string): Promise<unknown> {
  const response = await fetch(url);
  if (!response.ok || !response.body) throw new Error('The test data could not be downloaded. Check the connection and try again.');
  return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).json();
}

/** The V1 data to put on the device. Throws when a chosen file is not a V1 backup. */
export async function v1Data(source: V1Source): Promise<V1File['data']> {
  if (source.kind === 'five-years') return ((await unpack(fiveYearsUrl)) as V1File).data;
  if (source.kind === 'file') {
    let file: V1File | null = null;
    try {
      file = JSON.parse(source.text) as V1File;
    } catch {
      // Reported below.
    }
    if (file?.app !== sample.app || file.format !== 1 || !Array.isArray(file.data?.entries)) throw new Error('Choose a backup exported from the live app (V1).');
    return file.data;
  }
  const data = structuredClone(sample.data) as unknown as V1File['data'];
  // An unknown value stored as 0: the update must refuse it rather than believe it.
  if (source.kind === 'damaged') data.entries[data.entries.length - 1].snapshot.nutrients.fiber = { value: 0, status: 'unknown', missing: 1, estimated: false };
  return data;
}

/** Deletes a preview's own database, and no other. */
export async function deletePreviewData(name: string): Promise<void> {
  if (!name.startsWith(`${DATABASE_NAME}-preview-`)) throw new Error('Only a preview can do this.');
  await Dexie.delete(name);
}

/** Replaces the preview's database `name` with a V1 one. Every connection of this tab must be closed first. */
export async function putV1Data(name: string, data: V1File['data'], now: Date): Promise<void> {
  await deletePreviewData(name);
  const db = new Dexie(name);
  db.version(1).stores(SCHEMA[1]);
  try {
    await db.open();
    await db.transaction('rw', db.tables, async () => {
      await db.table('entries').bulkAdd(data.entries);
      await db.table('menuItems').bulkAdd(data.menuItems);
      await db.table('goals').add(data.goals);
      await db.table('settings').add(data.settings);
      await db.table('meta').add(newState(now, 1));
    });
  } finally {
    db.close();
  }
}

const HOLD_KEY = 'nutrition-app:preview-hold-update';
export const HELD_EVENT = 'nutrition-app:preview-update-held';

/** The next start of this preview stops its update after half of `entries` (see holdUpdateIfAsked). */
export function holdNextUpdate(entries: number): void {
  window.sessionStorage.setItem(HOLD_KEY, String(Math.max(1, Math.ceil(entries / 2))));
}

/**
 * Once, when asked: after half the entries are written the update waits forever, with its transaction
 * open. Nothing can be committed, so closing the app is a genuine interruption in the middle.
 */
export function holdUpdateIfAsked(): void {
  const after = Number(window.sessionStorage.getItem(HOLD_KEY));
  if (!after) return;
  window.sessionStorage.removeItem(HOLD_KEY);
  const put = IDBObjectStore.prototype.put;
  let writes = 0;
  IDBObjectStore.prototype.put = function (this: IDBObjectStore, ...args: Parameters<typeof put>) {
    const request = put.apply(this, args);
    if (this.name === 'entries' && ++writes === after) {
      const wait = () => {
        this.count().onsuccess = wait;
      };
      wait();
      window.dispatchEvent(new Event(HELD_EVENT));
    }
    return request;
  } as typeof put;
}

export interface FiveYearsReport {
  entries: { expected: number; found: number };
  days: { expected: number; sameTotals: number };
  meals: number;
  recipes: number;
  customFoods: number;
  /** Records that differ from the V1 file. Empty when every record is there and unchanged. */
  differences: string[];
}

/**
 * Compares this preview's updated data with the five-year V1 file it came from: every entry, saved meal, recipe,
 * custom food, goal and setting, and every day's totals against the ones V1 calculated.
 */
export async function checkFiveYears(db: NutritionDb): Promise<FiveYearsReport> {
  const [before, totals, entries, menuItems, goals, settings] = await Promise.all([
    v1Data({ kind: 'five-years' }),
    unpack(fiveYearsTotalsUrl) as Promise<Record<string, Record<string, unknown>>>,
    db.entries.toArray(),
    db.menuItems.toArray(),
    db.goals.get('current'),
    db.settings.get('current'),
  ]);
  const byDate = new Map<string, typeof entries>();
  for (const e of entries) byDate.get(e.date)?.push(e) ?? byDate.set(e.date, [e]);
  const sameTotals = Object.entries(totals).filter(([date, expected]) => {
    const { nutrition } = dayTotal((byDate.get(date) ?? []).map((e) => ({ date, meal: e.meal, nutrition: entryNutrition(e.snapshot, e.amount) })), date);
    return nutrition && V1_KEYS.every((k) => JSON.stringify(nutrition[k]) === JSON.stringify(expected[k]));
  }).length;
  return {
    entries: { expected: before.entries.length, found: entries.length },
    days: { expected: Object.keys(totals).length, sameTotals },
    meals: menuItems.filter((m) => m.kind === 'meal').length,
    recipes: menuItems.filter((m) => m.kind === 'recipe').length,
    customFoods: menuItems.filter((m) => m.kind === 'custom-food').length,
    differences: upgradeDifferences(before, { entries, menuItems, goals, settings }),
  };
}
