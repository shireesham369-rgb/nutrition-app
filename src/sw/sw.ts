/// <reference lib="webworker" />
// The service worker (Milestone 7): keeps every app file and all bundled food data on the device, so the
// app opens and works with no connection. Built by vite-plugin-pwa (injectManifest), which fills in
// self.__WB_MANIFEST with each file's URL, revision and SHA-256 integrity.
//
// Updates: a new worker installs its files beside the old ones and then waits. It takes over only once
// every tab of the app is closed (no skipWaiting, no clientsClaim), so an open tab never mixes the app
// of one release with the food data of another, and a logging session is never interrupted.
import { PrecacheController, PrecacheRoute, type PrecacheEntry } from 'workbox-precaching';
import { registerRoute } from 'workbox-routing';
import { outdatedOwnCaches, precacheNameFor, servesNavigation, type OfflineReport } from './scope.ts';

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: Array<PrecacheEntry | string> };
declare const __BUILD_VARIANT__: string;

const scope = self.registration.scope;
const scopePath = new URL(scope).pathname;
const controller = new PrecacheController({ cacheName: precacheNameFor(scope) });
controller.addToCacheList(self.__WB_MANIFEST);

self.addEventListener('install', (event) => {
  // If any file fails (offline, missing, changed mid-deploy, out of space), the install fails and the
  // browser keeps the previous worker; the page retries when the connection returns.
  event.waitUntil(controller.install(event));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      await controller.activate(event);
      for (const name of outdatedOwnCaches(await caches.keys(), scope)) await caches.delete(name);
    })(),
  );
});

// Precached files. The app asks for food data as data/foods.json?v=<hash>; the hash is checked by the app.
registerRoute(new PrecacheRoute(controller, { ignoreURLParametersMatching: [/^v$/, /^utm_/, /^fbclid$/] }));

// Any in-app address opened offline (a deep link, a reload) gets the cached app page. Previews, other
// foreign folders and file addresses are left to the network (servesNavigation).
const appPage = controller.createHandlerBoundToURL(new URL('index.html', scope).href);
registerRoute(({ request, url }) => request.mode === 'navigate' && url.origin === self.location.origin && servesNavigation(url.pathname, scopePath), appPage);

/** Counts the cached files and, when asked, fetches missing ones again (with their integrity). */
async function offlineReport(repair: boolean): Promise<OfflineReport> {
  const cache = await caches.open(controller.strategy.cacheName);
  const keys = [...controller.getURLsToCacheKeys().values()];
  let cached = 0;
  let repaired = 0;
  for (const key of keys) {
    if (await cache.match(key)) {
      cached++;
      continue;
    }
    if (!repair) continue;
    try {
      const integrity = controller.getIntegrityForCacheKey(key);
      const res = await fetch(new Request(key, { cache: 'reload', ...(integrity ? { integrity } : {}) }));
      if (res.ok) {
        await cache.put(key, res);
        cached++;
        repaired++;
      }
    } catch {
      // Still missing: reported as not ready.
    }
  }
  return { type: 'OFFLINE_STATUS', total: keys.length, cached, repaired, variant: __BUILD_VARIANT__ };
}

self.addEventListener('message', (event) => {
  const data = event.data as { type?: string; repair?: boolean } | null;
  if (data?.type !== 'OFFLINE_STATUS') return;
  const port = event.ports[0];
  event.waitUntil(offlineReport(data.repair === true).then((r) => port?.postMessage(r)));
});

