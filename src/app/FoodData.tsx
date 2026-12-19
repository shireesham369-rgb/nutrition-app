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

export type FoodDataState = { status: 'idle' | 'loading' } | { status: 'ready'; data: FoodData } | { status: 'failed' };

interface Loader {
  state: FoodDataState;
  load: () => void;
}

const Context = createContext<Loader | null>(null);

async function fetchText(url: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.text();
}

export async function loadFoodData(base: string): Promise<FoodData> {
  const [foods, recipes, index, notes] = await Promise.all([
    fetchText(`${base}data/foods.json`),
    fetchText(`${base}data/recipes.json`),
    fetchText(`${base}data/search-index.json`),
    fetchText(`${base}data/search-notes.json`),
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
        () => setState({ status: 'failed' }),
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
