// The bundled food database, reference recipes and search index, loaded once and only when a screen
// needs them (Food search, Food details, meal and recipe editors). Home, Log and Progress never wait
// for them: entries carry their own nutrition snapshots.
import type MiniSearch from 'minisearch';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { FoodRecord, FoodsFile, Recipe, RecipesFile } from '../nutrition/foodRecord.ts';
import { loadSearchIndex, type SearchDoc, type SearchNote } from '../search/searchIndex.ts';
import type { Catalog, MenuItemRecord } from '../storage/index.ts';

export interface FoodData {
  foods: ReadonlyMap<string, FoodRecord>;
  recipes: ReadonlyMap<string, Recipe>;
  datasets: FoodsFile['datasets'];
  index: MiniSearch<SearchDoc>;
  notes: SearchNote[];
}

export type FoodDataState = { status: 'idle' | 'loading' } | { status: 'ready'; data: FoodData } | { status: 'failed'; mismatch?: boolean };

interface Loader {
  state: FoodDataState;
  load: () => void;
}

const Context = createContext<Loader | null>(null);

/** The SHA-256 of each bundled food data file this build was made with (vite.config.ts). */
declare const __DATA_VERSIONS__: Record<string, string>;

/** The food data that arrived is not the version this app was built with (a mixed release). */
export class DataVersionMismatch extends Error {
  constructor(file: string) {
    super(`${file} is from a different release of the app.`);
    this.name = 'DataVersionMismatch';
  }
}

async function sha256Hex(bytes: ArrayBuffer): Promise<string | null> {
  // crypto.subtle exists only on secure origins (https, localhost); elsewhere the check is skipped.
  if (typeof crypto === 'undefined' || !crypto.subtle) return null;
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Fetches one food data file at exactly the version this build expects and checks its hash, so app code
 * and food data from two releases are never used together (Milestone 7 safeguard 4).
 */
export async function fetchDataFile(base: string, name: string, versions: Record<string, string> = __DATA_VERSIONS__, fetcher: typeof fetch = fetch): Promise<string> {
  const version = versions[name];
  const url = `${base}data/${name}${version ? `?v=${version.slice(0, 16)}` : ''}`;
  const res = await fetcher(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const bytes = await res.arrayBuffer();
  if (version) {
    const hash = await sha256Hex(bytes);
    if (hash !== null && hash !== version) throw new DataVersionMismatch(name);
  }
  return new TextDecoder().decode(bytes);
}

export async function loadFoodData(base: string): Promise<FoodData> {
  const [foods, recipes, index, notes] = await Promise.all([
    fetchDataFile(base, 'foods.json'),
    fetchDataFile(base, 'recipes.json'),
    fetchDataFile(base, 'search-index.json'),
    fetchDataFile(base, 'search-notes.json'),
  ]);
  const foodsFile = JSON.parse(foods) as FoodsFile;
  const recipesFile = JSON.parse(recipes) as RecipesFile;
  return {
    foods: new Map(foodsFile.foods.map((f) => [f.id, f])),
    recipes: new Map(recipesFile.recipes.map((r) => [r.id, r])),
    datasets: foodsFile.datasets,
    index: loadSearchIndex(index),
    notes: (JSON.parse(notes) as { notes: SearchNote[] }).notes,
  };
}

export function FoodDataProvider({ children, load: loader }: { children: ReactNode; load: () => Promise<FoodData> }) {
  const [state, setState] = useState<FoodDataState>({ status: 'idle' });
  const load = useCallback(() => {
    setState((s) => {
      if (s.status === 'loading' || s.status === 'ready') return s;
      loader().then(
        (data) => setState({ status: 'ready', data }),
        (e: unknown) => setState({ status: 'failed', mismatch: e instanceof DataVersionMismatch }),
      );
      return { status: 'loading' };
    });
  }, [loader]);
  const value = useMemo(() => ({ state, load }), [state, load]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

/** Starts loading the food data on first use and returns its state. Retry by calling `retry`. */
export function useFoodData(): FoodDataState & { retry: () => void } {
  const ctx = useContext(Context);
  if (!ctx) throw new Error('useFoodData needs <FoodDataProvider>');
  const { state, load } = ctx;
  useEffect(() => {
    if (state.status === 'idle') load();
  }, [state.status, load]);
  return { ...state, retry: load };
}

/** The catalogue the storage resolver needs: bundled foods and recipes plus the person's My Menu. */
export function catalogOf(data: FoodData, menu: readonly MenuItemRecord[]): Catalog {
  return {
    foods: data.foods,
    recipes: data.recipes,
    menu: new Map(menu.map((m) => [m.id, m])),
    datasetRelease: (food) => data.datasets[food.dataset].release,
  };
}
