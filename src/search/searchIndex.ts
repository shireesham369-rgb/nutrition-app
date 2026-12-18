// The prepared food search index, shared by the data build (which saves it) and the app (which loads it).
// Ranking here is relevance only. Ranking by a person's logging history is added in a later milestone,
// and only re-orders results of similar relevance.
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
}

/** How a search result was matched, so the screen can label approximate matches. */
export type MatchType = 'exact-name' | 'closest-name' | 'text';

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

export const INDEX_OPTIONS: Options<SearchDoc> = {
  fields: ['displayName', 'terms', 'closestTerms', 'name'],
  storeFields: ['kind', 'curated', 'exactNames', 'closestNames'],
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

export function searchFoods(index: MiniSearch<SearchDoc>, query: string): FoodSearchResult[] {
  const q = normalizeName(query);
  if (!q) return [];
  return index
    .search(q, SEARCH_OPTIONS)
    .map((r: SearchResult) => {
      const exact = (r.exactNames as string[]).includes(q);
      const closest = !exact && (r.closestNames as string[]).includes(q);
      const match: MatchType = exact ? 'exact-name' : closest ? 'closest-name' : 'text';
      const factor = exact || closest ? NAME_MATCH_FACTOR : 1;
      return { id: r.id as string, kind: r.kind as 'food' | 'recipe', score: r.score * factor, match };
    })
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
}
