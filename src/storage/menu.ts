// My Menu: custom foods, recipes and saved meals. Edits raise the version; archive and restore change
// only the status; permanent delete removes the item. Entries are never touched: they keep snapshots.
import type { LoggableItem } from '../nutrition/amount.ts';
import { customFood, databaseFood } from '../nutrition/food.ts';
import type { FoodRecord, Recipe } from '../nutrition/foodRecord.ts';
import { calculateRecipe, recipeItem, referenceRecipeInput, type RecipeInput, type RecipeResult } from '../nutrition/recipe.ts';
import { writeTransaction, type NutritionDb, type WriteContext } from './db.ts';
import { StorageError } from './errors.ts';
import { validateMenuItem, type CustomFoodData, type MealData, type MenuItemRecord, type RecipeData } from './records.ts';

export type MenuDraft =
  | { kind: 'custom-food'; name: string; data: CustomFoodData }
  | { kind: 'recipe'; name: string; data: RecipeData }
  | { kind: 'meal'; name: string; data: MealData };

function check(record: MenuItemRecord) {
  const problems = validateMenuItem(record).list;
  if (problems.length) throw new StorageError('InvalidRecord', 'The item could not be saved', problems);
}

/**
 * Saves a new My Menu item under an id made before the write. Saving the same id again (a double tap
 * or a retry) keeps the first save; a different item under the same id is refused.
 */
export async function createMenuItem(db: NutritionDb, ctx: WriteContext, id: string, draft: MenuDraft): Promise<{ item: MenuItemRecord; duplicate: boolean }> {
  const at = ctx.now.toISOString();
  const record = { id, kind: draft.kind, name: draft.name, status: 'active', version: 1, createdAt: at, updatedAt: at, data: draft.data } as MenuItemRecord;
  check(record);
  return writeTransaction(db, ctx, 'Saving to My Menu', [db.menuItems], async () => {
    const existing = await db.menuItems.get(id);
    if (existing) {
      const same = existing.kind === record.kind && existing.name === record.name && JSON.stringify(existing.data) === JSON.stringify(record.data);
      if (existing.version === 1 && same) return { item: existing, duplicate: true };
      throw new StorageError('ConflictingAction', 'An item with this id already exists. Nothing was changed.');
    }
    await db.menuItems.add(record);
    return { item: record, duplicate: false };
  });
}

/** Edits an item. `expectedVersion` is the version the screen read; a newer change in another tab wins. */
export async function updateMenuItem(db: NutritionDb, ctx: WriteContext, id: string, expectedVersion: number, changes: { name?: string; data?: MenuDraft['data'] }): Promise<MenuItemRecord> {
  return writeTransaction(db, ctx, 'Saving the change', [db.menuItems], async () => {
    const current = await db.menuItems.get(id);
    if (!current) throw new StorageError('NotFound', 'This item was deleted, perhaps in another tab.');
    if (current.version !== expectedVersion) throw new StorageError('StaleEdit', 'This item was changed in another tab. Reload it to see the latest version.');
    const next = { ...current, name: changes.name ?? current.name, data: changes.data ?? current.data, version: current.version + 1, updatedAt: ctx.now.toISOString() } as MenuItemRecord;
    check(next);
    await db.menuItems.put(next);
    return next;
  });
}

/** Archive or restore: only the status changes (and the version, so other tabs see the change). */
export async function setMenuItemStatus(db: NutritionDb, ctx: WriteContext, id: string, expectedVersion: number, status: 'active' | 'archived'): Promise<MenuItemRecord> {
  return writeTransaction(db, ctx, status === 'archived' ? 'Archiving' : 'Restoring', [db.menuItems], async () => {
    const current = await db.menuItems.get(id);
    if (!current) throw new StorageError('NotFound', 'This item was deleted, perhaps in another tab.');
    if (current.version !== expectedVersion) throw new StorageError('StaleEdit', 'This item was changed in another tab. Reload it to see the latest version.');
    const next = { ...current, status, version: current.version + 1, updatedAt: ctx.now.toISOString() } as MenuItemRecord;
    await db.menuItems.put(next);
    return next;
  });
}

/**
 * Permanently deletes an item. Past entries keep their snapshots. Recipes and saved meals that use it
 * keep their reference, which then resolves as missing (never silently removed or replaced).
 */
export async function deleteMenuItem(db: NutritionDb, ctx: WriteContext, id: string, expectedVersion: number): Promise<MenuItemRecord> {
  return writeTransaction(db, ctx, 'Deleting', [db.menuItems], async () => {
    const current = await db.menuItems.get(id);
    if (!current) throw new StorageError('NotFound', 'This item was already deleted.');
    if (current.version !== expectedVersion) throw new StorageError('StaleEdit', 'This item was changed in another tab. Reload it to see the latest version.');
    await db.menuItems.delete(id);
    return current;
  });
}

/** Items of one kind, active or archived, by name. */
export async function listMenuItems(db: NutritionDb, kind: MenuItemRecord['kind'], status: 'active' | 'archived' = 'active'): Promise<MenuItemRecord[]> {
  return (await db.menuItems.where('[kind+status]').equals([kind, status]).toArray()).sort((a, b) => a.name.localeCompare(b.name));
}

/** Everything the resolver needs: the bundled foods and reference recipes, plus My Menu. */
export interface Catalog {
  foods: ReadonlyMap<string, FoodRecord>;
  recipes: ReadonlyMap<string, Recipe>;
  menu: ReadonlyMap<string, MenuItemRecord>;
  datasetRelease?: (food: FoodRecord) => string;
}

export type Resolved =
  | { ok: true; item: LoggableItem; recipe?: RecipeResult; version?: number; datasetRelease?: string }
  | { ok: false; reason: string };

/**
 * Resolves a food key to a loggable item at its current version (spec snapshot rule). Recipe
 * ingredients that no longer resolve stay in the recipe as ingredients without data, with the reason,
 * so the recipe's totals become "at least". Nothing is removed or replaced by another food.
 */
export function resolveFoodKey(key: string, catalog: Catalog): Resolved {
  if (key.startsWith('sr:') || key.startsWith('fndds:')) {
    const food = catalog.foods.get(key);
    if (!food) return { ok: false, reason: 'This food is no longer in the food database.' };
    return { ok: true, item: databaseFood(food), datasetRelease: catalog.datasetRelease?.(food) };
  }
  if (key.startsWith('recipe:')) {
    const recipe = catalog.recipes.get(key);
    if (!recipe) return { ok: false, reason: 'This reference recipe is no longer available.' };
    const input = referenceRecipeInput(recipe, catalog.foods);
    const result = calculateRecipe(input);
    return { ok: true, item: recipeItem(input, result), recipe: result };
  }
  const menu = catalog.menu.get(key);
  if (!menu) return { ok: false, reason: 'This saved item was deleted.' };
  if (menu.kind === 'custom-food') {
    return { ok: true, item: customFood({ id: menu.id, name: menu.name, ...menu.data }), version: menu.version };
  }
  if (menu.kind === 'recipe') {
    const input: RecipeInput = {
      id: menu.id,
      name: menu.name,
      servings: menu.data.servings,
      servingLabel: menu.data.servingLabel,
      cookedWeightGrams: menu.data.cookedWeightGrams,
      ingredients: menu.data.ingredients.map((ing) => {
        const base = { name: ing.name, countsAsAddedSugar: ing.countsAsAddedSugar === true, ...(ing.substitution ? { substitution: ing.substitution } : {}) };
        if (ing.ref === null) return { ...base, countsAsAddedSugar: false, item: null, amount: null, missingData: ing.missingData ?? 'No data for this ingredient.' };
        const r = ing.ref.startsWith('menu:') && catalog.menu.get(ing.ref)?.kind !== 'custom-food' && catalog.menu.has(ing.ref)
          ? ({ ok: false, reason: 'Recipes cannot contain recipes or meals.' } as const)
          : resolveFoodKey(ing.ref, catalog);
        if (!r.ok) return { ...base, countsAsAddedSugar: false, item: null, amount: null, missingData: r.reason };
        return { ...base, item: r.item, amount: ing.amount };
      }),
    };
    const result = calculateRecipe(input);
    return { ok: true, item: recipeItem(input, result, menu.data.personalUnits), recipe: result, version: menu.version };
  }
  return { ok: false, reason: 'A saved meal is logged item by item, not as one food.' };
}

/** A saved meal's items, each resolved at its current version, with the items that no longer resolve listed by reason. */
export function resolveMeal(meal: MenuItemRecord, catalog: Catalog) {
  if (meal.kind !== 'meal') throw new StorageError('InvalidRecord', 'Not a saved meal');
  return meal.data.items.map((it) => ({ ref: it.ref, amount: it.amount, resolved: resolveFoodKey(it.ref, catalog) }));
}
