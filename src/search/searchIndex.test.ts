// @vitest-environment node
// Search relevance on the committed, prebuilt index. Each case checks the top result (or the top few),
// not just whether a food appears somewhere in the list.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { FoodsFile, RecipesFile } from '../nutrition/foodRecord.ts';
import { buildSearchIndex, loadSearchIndex, normalizeName, searchFoods, type MatchType } from './searchIndex.ts';

const read = (p: string) => readFileSync(new URL(`../../public/data/${p}`, import.meta.url), 'utf8');
const indexJson = read('search-index.json');
const index = loadSearchIndex(indexJson);
const foods = (JSON.parse(read('foods.json')) as FoodsFile).foods;
const recipes = (JSON.parse(read('recipes.json')) as RecipesFile).recipes;
const label = new Map<string, string>([
  ...foods.map((f) => [f.id, f.alias?.displayName ?? f.name] as [string, string]),
  ...recipes.map((r) => [r.id, r.name] as [string, string]),
]);
const top = (q: string, n = 1) => searchFoods(index, q).slice(0, n);
const topIds = (q: string, n = 1) => top(q, n).map((r) => r.id);

interface Case {
  query: string;
  kind: string;
  /** Expected first result. */
  first?: string;
  /** Expected first-result match type. */
  match?: MatchType;
  /** Every one of the top N results must satisfy this. */
  topN?: [number, RegExp];
}

const cases: Case[] = [
  // Common American foods
  { query: 'banana', kind: 'American', first: 'fndds:63107010', match: 'exact-name' },
  { query: 'apple', kind: 'American', first: 'sr:171688', match: 'exact-name' }, // raw apple above apple juice
  { query: 'milk', kind: 'American', first: 'sr:171265', match: 'exact-name' },
  { query: 'coffee', kind: 'American', first: 'fndds:92101000' },
  { query: 'pizza', kind: 'American', first: 'fndds:58106225' },
  { query: 'hamburger', kind: 'American', first: 'fndds:27510521' },
  { query: 'big mac', kind: 'American (restaurant)', topN: [3, /big mac/i] },
  { query: 'peanut butter', kind: 'American', first: 'fndds:42202000' },
  { query: 'oatmeal', kind: 'American', first: 'fndds:56203056' },
  // Common Indian foods
  { query: 'roti', kind: 'Indian', first: 'fndds:51300175', match: 'exact-name' },
  { query: 'idli', kind: 'Indian', first: 'fndds:55702000' },
  { query: 'dosa', kind: 'Indian', first: 'fndds:55702100' },
  { query: 'dal', kind: 'Indian', first: 'fndds:41305050' },
  { query: 'paneer', kind: 'Indian', first: 'fndds:14110050' }, // paneer above palak paneer
  { query: 'sambar', kind: 'Indian', first: 'fndds:41311020' },
  { query: 'chicken biryani', kind: 'Indian', first: 'fndds:27243100' },
  { query: 'ghee', kind: 'Indian', first: 'sr:171314' },
  // Hindi and Telugu aliases
  { query: 'dahi', kind: 'Hindi alias', first: 'sr:171284' },
  { query: 'haldi', kind: 'Hindi alias', first: 'sr:172231' },
  { query: 'jeera', kind: 'Hindi alias', first: 'sr:170923' },
  { query: 'chapati', kind: 'English alias', first: 'fndds:51300175' },
  { query: 'coke', kind: 'English alias', first: 'fndds:92410310' },
  { query: 'curd', kind: 'Indian English', first: 'sr:171284' },
  // Approximate alternatives: ranked first, but reported as closest
  { query: 'toor dal', kind: 'Approximate', first: 'sr:172436', match: 'closest-name' },
  { query: 'kandi pappu', kind: 'Telugu, approximate', match: 'closest-name', topN: [2, /^Pigeon peas \(toor\), whole/] },
  { query: 'moong dal', kind: 'Approximate', first: 'sr:174256', match: 'closest-name' },
  { query: 'mutton', kind: 'Approximate', topN: [2, /^Goat meat/] },
  { query: 'majjiga', kind: 'Telugu, approximate', first: 'fndds:11115300', match: 'closest-name' },
  { query: 'red chili powder', kind: 'Approximate', first: 'sr:170932', match: 'closest-name' },
  // Spelling mistakes
  { query: 'bananna', kind: 'Typo', first: 'fndds:63107010' },
  { query: 'brocoli', kind: 'Typo', first: 'fndds:72201100' },
  { query: 'spinich', kind: 'Typo', topN: [2, /^Spinach/] },
  { query: 'chiken', kind: 'Typo', topN: [5, /chicken/i] },
  // Multiword and preparation states
  { query: 'chicken breast', kind: 'Multiword', topN: [2, /^Chicken breast, skinless/] },
  { query: 'brown rice cooked', kind: 'Preparation', first: 'sr:169704' },
  { query: 'boiled potato', kind: 'Preparation', first: 'sr:170440' },
  { query: 'egg boiled', kind: 'Preparation', first: 'sr:173424' },
  { query: 'raw onion', kind: 'Preparation', first: 'sr:170000' },
  { query: 'greek yogurt', kind: 'Multiword', topN: [2, /^Greek yogurt, plain/] },
  { query: 'orange juice', kind: 'Multiword', first: 'fndds:61210000' }, // juice, not the fruit
  // Reference recipes in search
  { query: 'masala dosa', kind: 'Recipe', first: 'recipe:masala-dosa' },
  { query: 'chai', kind: 'Recipe', first: 'recipe:masala-chai' },
  { query: 'pesarattu', kind: 'Recipe', first: 'recipe:pesarattu' },
];

describe('food search relevance', () => {
  it(`covers at least 25 representative queries (${cases.length})`, () => {
    expect(cases.length).toBeGreaterThanOrEqual(25);
  });

  it.each(cases)('"$query" ($kind)', ({ query, first, match, topN }) => {
    const results = searchFoods(index, query);
    expect(results.length).toBeGreaterThan(0);
    if (first) expect(`${results[0].id} ${label.get(results[0].id)}`).toBe(`${first} ${label.get(first)}`);
    if (match) expect(results[0].match).toBe(match);
    if (topN) for (const r of results.slice(0, topN[0])) expect(label.get(r.id)).toMatch(topN[1]);
  });
});

describe('approximate matches are never presented as exact', () => {
  it('reports exact for the record itself and closest for the related food it stands in for', () => {
    expect(top('pigeon peas')[0]).toMatchObject({ id: 'sr:172436', match: 'exact-name' });
    expect(top('toor dal')[0]).toMatchObject({ id: 'sr:172436', match: 'closest-name' });
  });

  it('ranks an exact food above a closest food for the same name', () => {
    // "tea with milk" is an exact name of FNDDS tea with milk; "chai" is only closest to it.
    expect(top('tea with milk')[0]).toMatchObject({ id: 'fndds:92306800', match: 'exact-name' });
    const chai = searchFoods(index, 'chai').find((r) => r.id === 'fndds:92306800');
    expect(chai?.match).toBe('closest-name');
  });
});

describe('no-result and limited cases', () => {
  it('returns nothing for nonsense or empty queries', () => {
    expect(searchFoods(index, 'xyzzy')).toEqual([]);
    expect(searchFoods(index, 'qwertyuiop')).toEqual([]);
    expect(searchFoods(index, '   ')).toEqual([]);
  });

  it('finds no flattened rice for "poha": only the unrelated groundcherry record, which shares the word', () => {
    expect(topIds('poha', 5)).toEqual(['sr:173043']);
  });

  it('matches every word of a multiword query', () => {
    expect(searchFoods(index, 'paneer pizza burrito')).toEqual([]);
  });
});

describe('index build', () => {
  it('is reproducible from the committed foods and recipes', () => {
    const rebuilt = JSON.stringify(buildSearchIndex(foods, recipes)) + '\n';
    expect(rebuilt === indexJson).toBe(true); // compared as a whole; the file is too large to diff in a report
  });

  it('normalizes punctuation and case the same way for queries and names', () => {
    expect(normalizeName('  Stir-Fry,  CHICKEN ')).toBe('stir fry chicken');
  });
});
