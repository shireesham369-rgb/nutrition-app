// Pure rules for the service worker, kept apart so they can be unit tested. Production
// (/nutrition-app/) and each pull request preview (/nutrition-app/pr-preview/pr-<n>/) share one
// GitHub Pages origin, and production's scope contains every preview's folder. These rules keep them apart.

/**
 * Folders inside a scope that belong to someone else: previews and the review showcase. Folders whose
 * names start with "__" are reserved for local test tools and are never served either.
 */
const FOREIGN_FOLDERS = ['pr-preview/', 'showcase/', '__'];

/**
 * Whether a navigation to this path should get this app's cached page: only addresses inside the scope,
 * not inside a preview or other foreign folder, and not a file (a missing file stays a 404).
 */
export function servesNavigation(pathname: string, scopePath: string): boolean {
  if (!pathname.startsWith(scopePath)) return false;
  const rest = pathname.slice(scopePath.length);
  if (FOREIGN_FOLDERS.some((f) => rest.startsWith(f))) return false;
  const last = rest.split('/').pop() ?? '';
  return !/\.[a-z0-9]+$/i.test(last);
}

/** The precache name for a scope: Workbox's own default name, which ends with the full scope URL. */
export function precacheNameFor(scope: string): string {
  return `workbox-precache-v2-${scope}`;
}

/**
 * Which of the origin's caches this worker may delete when it activates: only earlier precaches of
 * exactly this scope. Workbox's own `cleanupOutdatedCaches` matches the scope as a substring, so
 * production would delete every preview's cache; it is never used.
 */
export function outdatedOwnCaches(cacheNames: readonly string[], scope: string): string[] {
  const current = precacheNameFor(scope);
  return cacheNames.filter((n) => n !== current && /-precache-/.test(n) && n.endsWith(`-${scope}`));
}

export interface OfflineReport {
  type: 'OFFLINE_STATUS';
  total: number;
  cached: number;
  /** Files that were missing and fetched again during this check. */
  repaired: number;
  variant: string;
}
