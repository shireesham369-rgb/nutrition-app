import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { DataVersionMismatch, fetchDataFile } from './FoodData.tsx';

const body = '{"format":1}';
const hash = createHash('sha256').update(body).digest('hex');
const fetcher = (text: string, seen: string[] = []) =>
  (async (url: string) => {
    seen.push(url);
    return new Response(text);
  }) as unknown as typeof fetch;

describe('fetchDataFile', () => {
  it('asks for exactly the version this build was made with', async () => {
    const seen: string[] = [];
    expect(await fetchDataFile('/nutrition-app/', 'foods.json', { 'foods.json': hash }, fetcher(body, seen))).toBe(body);
    expect(seen).toEqual([`/nutrition-app/data/foods.json?v=${hash.slice(0, 16)}`]);
  });
  it('refuses food data from another release, so versions never mix', async () => {
    await expect(fetchDataFile('/nutrition-app/', 'foods.json', { 'foods.json': hash }, fetcher('{"format":2}'))).rejects.toBeInstanceOf(DataVersionMismatch);
  });
  it('the build knows a version for every bundled file', () => {
    expect(Object.keys(__DATA_VERSIONS__).sort()).toEqual(['foods.json', 'recipes.json', 'search-index.json', 'search-notes.json']);
  });
});

declare const __DATA_VERSIONS__: Record<string, string>;
