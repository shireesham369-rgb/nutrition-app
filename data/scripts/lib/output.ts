import { NUTRIENTS, type FoodRecord, type FoodsFile } from '../../../src/nutrition/foodRecord.ts';

/** One food per line, so changes show up clearly in pull request diffs. Deterministic output. */
export function serializeFoods(file: FoodsFile): string {
  const { foods, ...head } = file;
  const headJson = JSON.stringify(head);
  return `${headJson.slice(0, -1)},"foods":[\n${foods.map((f) => JSON.stringify(f)).join(',\n')}\n]}\n`;
}

/** Per dataset and nutrient: how many foods have a value, a genuine zero, or no value. */
export function completeness(foods: FoodRecord[]) {
  const out: Record<string, Record<string, { known: number; zero: number; unknown: number; knownPercent: number }>> = {};
  for (const dataset of ['sr', 'fndds', 'all'] as const) {
    const set = dataset === 'all' ? foods : foods.filter((f) => f.dataset === dataset);
    out[dataset] = {};
    NUTRIENTS.forEach((n, i) => {
      const known = set.filter((f) => f.nutrients[i] !== null).length;
      const zero = set.filter((f) => f.nutrients[i] === 0).length;
      out[dataset][n.key] = {
        known,
        zero,
        unknown: set.length - known,
        knownPercent: Math.round((known / set.length) * 1000) / 10,
      };
    });
  }
  return out;
}
