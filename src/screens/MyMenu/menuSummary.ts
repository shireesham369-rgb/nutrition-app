// What a saved meal card shows: its foods, calories (when shown) and up to two priority nutrients,
// totalled from each item at its current version. Items that no longer resolve count as unknown.
import type { NutrientPart } from '../../components/shared/nutrientText.ts';
import { resolveAmount } from '../../nutrition/amount.ts';
import { itemNutrition } from '../../nutrition/amount.ts';
import { nutritionFrom, sumNutrition, unknown, type Nutrition } from '../../nutrition/index.ts';
import type { NutrientKey } from '../../nutrition/foodRecord.ts';
import { resolveMeal, type Catalog, type MenuItemRecord, type SettingsRecord } from '../../storage/index.ts';
import { mealName } from '../../app/meals.ts';
import { nutrientPart } from '../../app/nutrients.ts';

const UNKNOWN: Nutrition = nutritionFrom(() => unknown());

export function mealTotalOf(meal: MenuItemRecord, catalog: Catalog): { total: Nutrition | null; names: string[] } {
  if (meal.kind !== 'meal') return { total: null, names: [] };
  const items = resolveMeal(meal, catalog);
  const names: string[] = [];
  const parts = items.map((it) => {
    if (!it.resolved.ok) return UNKNOWN;
    names.push(it.resolved.item.name);
    try {
      return itemNutrition(it.resolved.item, resolveAmount(it.resolved.item, it.amount));
    } catch {
      return UNKNOWN;
    }
  });
  return { total: parts.length ? sumNutrition(parts) : null, names };
}

export function mealSummary(meal: MenuItemRecord, catalog: Catalog, priorities: readonly NutrientKey[], settings: Pick<SettingsRecord, 'categories'>) {
  const { total, names } = mealTotalOf(meal, catalog);
  const calories: NutrientPart | undefined = total ? nutrientPart('energy', total.energy) : undefined;
  const nutrients = priorities.filter((k) => k !== 'energy').slice(0, 2).map((k) => nutrientPart(k, total ? total[k] : null));
  const tags = meal.kind === 'meal' ? meal.data.tags.filter((t) => settings.categories.some((c) => c.id === t && c.status !== 'deleted')).map((t) => mealName(settings, t)) : [];
  return { foods: names.join(', '), calories, nutrients, tags };
}
