// Test helper (imported by tests only): renders the routed app over a fresh fake IndexedDB with the
// committed food data, at a fixed clock. No real user data.
import { storedValues } from '../../nutrition/index.ts';
import { readFileSync } from 'node:fs';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { resolve } from 'node:path';
import type { FoodsFile, RecipesFile } from '../../nutrition/foodRecord.ts';
import { loadSearchIndex } from '../../search/searchIndex.ts';
import Dexie from 'dexie';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { createMenuItem, getGoals, getSettings, openDatabase, resolveFoodKey, type MealSlot, readState, updateGoals, updateSettings, type NutritionDb, type WriteContext } from '../../storage/index.ts';

type GoalsChanges = Parameters<typeof updateGoals>[3];
type SettingsChanges = Parameters<typeof updateSettings>[3];
import { AppDataProvider } from '../AppData.tsx';
import { catalogOf, FoodDataProvider, type FoodData } from '../FoodData.tsx';
import { entryItem, logItems, newTap } from '../logging.ts';
import { resolveAmount, type AmountInput } from '../../nutrition/amount.ts';
import { ToastProvider } from '../Toasts.tsx';
import { OfflineProvider } from '../OfflineStatus.tsx';
import type { OfflineDeps } from '../offline.ts';
import { AppRoutes } from '../../AppRoutes.tsx';

/** A fixed "now": 18 Dec 2026, midday UTC (the storage tests' clock). */
export const NOW = new Date('2026-12-18T12:00:00.000Z');
export const TODAY = '2026-12-18';

// Dexie's liveQuery reads its default IndexedDB classes, whatever a database was opened with.
Dexie.dependencies.indexedDB = new IDBFactory();
Dexie.dependencies.IDBKeyRange = IDBKeyRange;

// jsdom lacks these browser features; the app uses them only for layout and dialogs.
if (!('ResizeObserver' in globalThis)) {
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}
if (typeof HTMLDialogElement !== 'undefined' && !HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
}
window.scrollTo = () => {};
Element.prototype.scrollIntoView ??= () => {};

// Read from the project root: the committed Milestone 1 data.
const read = (p: string) => readFileSync(resolve(process.cwd(), 'public/data', p), 'utf8');

let cached: FoodData | null = null;
export function testFoodData(): FoodData {
  if (cached) return cached;
  const foodsFile = JSON.parse(read('foods.json')) as FoodsFile;
  const recipesFile = JSON.parse(read('recipes.json')) as RecipesFile;
  cached ??= {
    foods: new Map(foodsFile.foods.map((f) => [f.id, f])),
    recipes: new Map(recipesFile.recipes.map((r) => [r.id, r])),
    datasets: foodsFile.datasets,
    index: loadSearchIndex(read('search-index.json')),
    notes: JSON.parse(read('search-notes.json')).notes,
  };
  return cached;
}

export async function testDb(): Promise<{ db: NutritionDb; ctx: WriteContext }> {
  const db = await openDatabase({ now: NOW, indexedDB: new IDBFactory(), IDBKeyRange });
  return { db, ctx: { epoch: (await readState(db)).epoch, now: NOW } };
}

/** Sets goals and settings, and marks onboarding done unless told otherwise. */
export async function setProfile(db: NutritionDb, ctx: WriteContext, goals: GoalsChanges = {}, settings: SettingsChanges = {}) {
  await updateGoals(db, ctx, (await getGoals(db)).rev, goals);
  await updateSettings(db, ctx, (await getSettings(db)).rev, { onboardingComplete: true, ...settings });
}

export async function renderApp(db: NutritionDb, path: string, options: { offline?: OfflineDeps | null } = {}) {
  const now = () => NOW;
  const data = testFoodData();
  const result = render(
    <MemoryRouter initialEntries={[path]}>
      <AppDataProvider db={db} now={now} fallback={null}>
        <ToastProvider>
          <OfflineProvider deps={options.offline ?? null}>
            <FoodDataProvider load={() => Promise.resolve(data)}>
              <AppRoutes />
            </FoodDataProvider>
          </OfflineProvider>
        </ToastProvider>
      </AppDataProvider>
    </MemoryRouter>,
  );
  await screen.findByRole('main', {}, { timeout: 3000 });
  return result;
}

/** Logs a bundled food or My Menu item as one action. */
export async function logFood(db: NutritionDb, ctx: WriteContext, key: string, amount: AmountInput, meal: MealSlot, date: string) {
  const data = testFoodData();
  const catalog = catalogOf(data, await db.menuItems.toArray());
  const resolved = resolveFoodKey(key, catalog);
  if (!resolved.ok) throw new Error(resolved.reason);
  await logItems(db, ctx, newTap(NOW), meal, date, [entryItem(resolved, resolveAmount(resolved.item, amount))]);
}

/** A custom food with only calories and protein on its label: the rest is unknown, never 0. */
export async function addCustomBar(db: NutritionDb, ctx: WriteContext): Promise<string> {
  const id = 'menu:test-bar';
  await createMenuItem(db, ctx, id, {
    kind: 'custom-food',
    name: 'Test bar',
    data: { serving: { label: '1 bar', grams: 40 }, nutrients: storedValues({ energy: 200, protein: 10 }), estimated: [], labelMeasures: [], personalUnits: [] },
  });
  return id;
}
