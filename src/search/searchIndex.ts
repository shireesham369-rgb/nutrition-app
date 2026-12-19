// The prepared food search index, shared by the data build (which saves it) and the app (which loads it).
// Ranking is relevance first. A person's logging history (withHistory) only re-orders results of the
// same match type and similar relevance, so it never lifts a weaker match above a better one.
import MiniSearch, { type Options, type SearchOptions, type SearchResult } from 'minisearch';
import type { FoodRecord, Recipe } from '../nutrition/foodRecord.ts';

export interface SearchDoc {
  /** A food id (sr:…, fndds:…) or a recipe id (recipe:…). */
  id: string;
  kind: 'food' | 'recipe';
  /** Curated name for aliased foods and recipes; empty otherwise. */
  displayName: string;
  /** Exact aliases in English, Hindi and Telugu, each word once. */
  terms: string;
  /** Names of related foods for which this is only the closest record. A match here must show the alias note. */
  closestTerms: string;
  /** USDA description. */
  name: string;
  /** 1 for curated common foods and reference recipes, 0 otherwise. */
  curated: 0 | 1;
  /** Whole names that mean exactly this food: the curated base name and each exact alias. */
  exactNames: string[];
  /** Whole names for which this food is only the closest record. */
  closestNames: string[];
  /** The generic food a USDA description starts with: "Chicken, broilers or fryers, …" → "chicken". */
  usdaBase: string;
  /** Preparation state, used only to vary the first results of a broad query. */
  state: 'raw' | 'cooked' | 'other';
}

/** How a search result was matched, so the screen can label approximate matches. */
export type MatchType = 'exact-name' | 'closest-name' | 'usda-base' | 'text';

/** A curated explanation shown for a query the data cannot answer well, such as "poha". */
export interface SearchNote {
  terms: string[];
  note: string;
}

export interface FoodSearchResult {
  id: string;
  kind: 'food' | 'recipe';
  score: number;
  match: MatchType;
}

const tokenize = (text: string): string[] => text.split(/[\s\p{P}\p{S}]+/u).filter(Boolean);
const processTerm = (term: string): string => term.toLowerCase();

/** Lower-case words joined by single spaces: how whole names are compared. */
export function normalizeName(text: string): string {
  return tokenize(text).map(processTerm).join(' ');
}

/** "Dal (lentil dish, type not specified)" → "dal"; "Apple, raw, with skin" → "apple". */
function baseName(displayName: string): string {
  return normalizeName(displayName.replace(/\([^)]*\)/g, '').split(',')[0]);
}

/** Edit distance, for telling a typo correction ("chiken" → "chicken") from a prefix completion ("egg" → "eggplant"). */
function editDistance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = row;
  }
  return prev[b.length];
}

/** Preparation state from a display name, used only to vary the first results of a broad query. */
function stateOf(name: string): 'raw' | 'cooked' | 'other' {
  const n = normalizeName(name);
  if (/\b(raw|dry|uncooked|fresh)\b/.test(n)) return 'raw';
  if (/\b(cooked|boiled|roasted|baked|fried|broiled|steamed|scrambled|omelet|hard boiled|brewed|grilled)\b/.test(n)) return 'cooked';
  return 'other';
}

export const INDEX_OPTIONS: Options<SearchDoc> = {
  fields: ['displayName', 'terms', 'closestTerms', 'name'],
  storeFields: ['kind', 'curated', 'exactNames', 'closestNames', 'usdaBase', 'state'],
  // Treat hyphens, slashes and apostrophes as separators so "stir-fry" matches "stir fry".
  tokenize,
  processTerm,
};

export const SEARCH_OPTIONS: SearchOptions = {
  combineWith: 'AND',
  prefix: (term) => term.length >= 2,
  // About one typo per five letters ("bananna", "chiken"); short words must match exactly or by prefix.
  fuzzy: (term) => (term.length >= 5 ? 0.2 : false),
  boost: { displayName: 3, terms: 3, closestTerms: 1.5, name: 1 },
  boostDocument: (_id, _term, stored) => (stored?.curated === 1 ? 1.5 : 1),
};

/**
 * A query that is a whole name of a food ("apple", "toor dal", "kandi pappu") is the strongest
 * evidence of relevance, above any partial text match ("apple juice"). A whole closest name
 * ("mutton" for goat) is equally strong evidence of what the person is looking for, but the result
 * is reported as closest so it is never shown as exact. Between an exact and a closest food for the
 * same name, the exact food still ranks first, because closest terms carry a lower field boost.
 */
const NAME_MATCH_FACTOR = 3;
/**
 * USDA descriptions start with the generic food ("Chicken, broilers or fryers, breast, …"), while dishes
 * start with their own name ("Chicken curry"). A query that is that generic food ranks its kinds above dishes.
 */
const USDA_BASE_FACTOR = 2;
/** Results within this share of the best score count as similarly relevant and may be re-ordered for variety. */
const SIMILAR_RELEVANCE = 0.75;
/** Each earlier result in the same preparation state lowers a similar result's place by this factor. */
const SAME_STATE_PENALTY = 0.85;
const DIVERSIFIED_RESULTS = 5;

/**
 * Alias lists are sets of names, not prose: a word repeated across languages ("paneer" in English,
 * Hindi and Telugu) must not count as stronger evidence, so each word is indexed once per field.
 */
function uniqueWords(terms: string[]): string {
  return [...new Set(terms.flatMap((t) => tokenize(t)).map(processTerm))].join(' ');
}

function uniqueNames(names: string[]): string[] {
  return [...new Set(names.map(normalizeName).filter(Boolean))];
}

export function searchDocs(foods: FoodRecord[], recipes: Recipe[]): SearchDoc[] {
  return [
    ...foods.map((f): SearchDoc => ({
      id: f.id,
      kind: 'food',
      displayName: f.alias?.displayName ?? '',
      terms: uniqueWords(f.alias?.terms ?? []),
      closestTerms: uniqueWords(f.alias?.closest?.terms ?? []),
      name: f.name,
      curated: f.alias ? 1 : 0,
      exactNames: f.alias ? uniqueNames([baseName(f.alias.displayName), ...f.alias.terms]) : [],
      closestNames: uniqueNames(f.alias?.closest?.terms ?? []),
      usdaBase: baseName(f.name),
      state: stateOf(f.alias?.displayName ?? f.name),
    })),
    ...recipes.map((r): SearchDoc => ({
      id: r.id,
      kind: 'recipe',
      displayName: r.name,
      terms: uniqueWords(r.aliases),
      closestTerms: '',
      name: '',
      curated: 1,
      exactNames: uniqueNames([baseName(r.name), r.name, ...r.aliases]),
      closestNames: [],
      usdaBase: '',
      state: 'other',
    })),
  ];
}

export function buildSearchIndex(foods: FoodRecord[], recipes: Recipe[]): object {
  const index = new MiniSearch<SearchDoc>(INDEX_OPTIONS);
  index.addAll(searchDocs(foods, recipes));
  return index.toJSON();
}

export function loadSearchIndex(json: string): MiniSearch<SearchDoc> {
  return MiniSearch.loadJSON<SearchDoc>(json, INDEX_OPTIONS);
}

/**
 * The query as this result understood it: each query word, or the document word it matched as a typo
 * correction. Prefix completions are not corrections, so "egg" never becomes "eggplant".
 */
function interpretedQuery(words: string[], matched: string[]): string {
  return words
    .map((q) => {
      if (matched.includes(q) || q.length < 5) return q;
      const fix = matched.find((t) => Math.abs(t.length - q.length) <= 2 && editDistance(t, q) <= Math.max(1, Math.floor(q.length * 0.2)));
      return fix ?? q;
    })
    .join(' ');
}

export function searchFoods(index: MiniSearch<SearchDoc>, query: string): FoodSearchResult[] {
  const q = normalizeName(query);
  if (!q) return [];
  const words = q.split(' ');
  const scored = index
    .search(q, SEARCH_OPTIONS)
    .map((r: SearchResult) => {
      const asked = interpretedQuery(words, r.terms);
      const exact = (r.exactNames as string[]).includes(asked);
      const closest = !exact && (r.closestNames as string[]).includes(asked);
      const base = !exact && !closest && r.usdaBase === asked;
      const match: MatchType = exact ? 'exact-name' : closest ? 'closest-name' : base ? 'usda-base' : 'text';
      const factor = exact || closest ? NAME_MATCH_FACTOR : base ? USDA_BASE_FACTOR : 1;
      return { id: r.id as string, kind: r.kind as 'food' | 'recipe', score: r.score * factor, match, state: r.state as string };
    })
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  return diversify(scored).map(({ state: _state, ...r }) => r);
}

/**
 * History-based ordering (spec "History-based ordering" 4): among results with the same match type and
 * a score within the similar-relevance band of the first result of that run, foods the person has logged
 * come first. The relative order inside each part is kept. A result outside the band, or of a different
 * match type, is never passed.
 */
export function withHistory<T extends { id: string; score: number; match: MatchType }>(results: readonly T[], hasHistory: (id: string) => boolean): T[] {
  const out: T[] = [];
  let i = 0;
  while (i < results.length) {
    const head = results[i];
    let j = i + 1;
    while (j < results.length && results[j].match === head.match && results[j].score >= head.score * SIMILAR_RELEVANCE) j++;
    const band = results.slice(i, j);
    out.push(...band.filter((r) => hasHistory(r.id)), ...band.filter((r) => !hasHistory(r.id)));
    i = j;
  }
  return out;
}

/**
 * Among similarly relevant results only, the first few avoid repeating one preparation state, so a broad
 * query such as "rice" shows raw and cooked options. A clearly better match is never moved down.
 */
function diversify<T extends FoodSearchResult & { state: string }>(results: T[]): T[] {
  if (results.length < 2) return results;
  const floor = results[0].score * SIMILAR_RELEVANCE;
  const pool = results.filter((r) => r.score >= floor);
  const rest = results.slice(pool.length);
  const picked: T[] = [];
  const counts = new Map<string, number>();
  while (pool.length && picked.length < DIVERSIFIED_RESULTS) {
    let best = 0;
    let bestValue = -1;
    pool.forEach((r, i) => {
      const value = r.score * SAME_STATE_PENALTY ** (counts.get(r.state) ?? 0);
      if (value > bestValue) [best, bestValue] = [i, value];
    });
    const [r] = pool.splice(best, 1);
    picked.push(r);
    counts.set(r.state, (counts.get(r.state) ?? 0) + 1);
  }
  return [...picked, ...pool, ...rest];
}

/** The curated note for a query the data cannot answer well, if any. */
export function searchNote(notes: SearchNote[], query: string): string | null {
  const q = normalizeName(query);
  return notes.find((n) => n.terms.some((t) => normalizeName(t) === q))?.note ?? null;
}
