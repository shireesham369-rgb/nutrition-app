import { describe, expect, it } from 'vitest';
import { outdatedOwnCaches, precacheNameFor, servesNavigation } from './scope.ts';

const PROD = 'https://example.github.io/nutrition-app/';
const PR8 = 'https://example.github.io/nutrition-app/pr-preview/pr-8/';

describe('servesNavigation', () => {
  it('serves in-app addresses inside the scope', () => {
    expect(servesNavigation('/nutrition-app/', '/nutrition-app/')).toBe(true);
    expect(servesNavigation('/nutrition-app/progress', '/nutrition-app/')).toBe(true);
    expect(servesNavigation('/nutrition-app/log/2026-12-18', '/nutrition-app/')).toBe(true);
  });
  it('leaves previews, the showcase, the test harness and files to the network', () => {
    expect(servesNavigation('/nutrition-app/pr-preview/pr-8/', '/nutrition-app/')).toBe(false);
    expect(servesNavigation('/nutrition-app/pr-preview/pr-8/progress', '/nutrition-app/')).toBe(false);
    expect(servesNavigation('/nutrition-app/showcase/', '/nutrition-app/')).toBe(false);
    expect(servesNavigation('/nutrition-app/__storage-harness__/', '/nutrition-app/')).toBe(false);
    expect(servesNavigation('/nutrition-app/data/missing.json', '/nutrition-app/')).toBe(false);
    expect(servesNavigation('/other/', '/nutrition-app/')).toBe(false);
  });
  it('a preview serves its own addresses', () => {
    expect(servesNavigation('/nutrition-app/pr-preview/pr-8/progress', '/nutrition-app/pr-preview/pr-8/')).toBe(true);
    expect(servesNavigation('/nutrition-app/progress', '/nutrition-app/pr-preview/pr-8/')).toBe(false);
  });
});

describe('outdatedOwnCaches', () => {
  const all = [precacheNameFor(PROD), precacheNameFor(PR8), `workbox-precache-${PROD}`, `workbox-precache-${PR8}`, 'other-cache'];
  it('production never deletes a preview cache', () => {
    expect(outdatedOwnCaches(all, PROD)).toEqual([`workbox-precache-${PROD}`]);
  });
  it('a preview never deletes the production cache', () => {
    expect(outdatedOwnCaches(all, PR8)).toEqual([`workbox-precache-${PR8}`]);
  });
  it('never deletes the current cache', () => {
    expect(outdatedOwnCaches([precacheNameFor(PROD)], PROD)).toEqual([]);
  });
});
