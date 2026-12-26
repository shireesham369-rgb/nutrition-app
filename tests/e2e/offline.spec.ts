// Milestone 7: offline use, recovery and updates in a real browser, with the service worker allowed.
// Each test gets a fresh browser context: a fresh on-device database and no worker or cache yet.
// Failure tests (interrupted caching, low storage) intercept the worker's own requests, which Playwright
// can do only in Chromium; they are skipped in Firefox and WebKit and listed as such in the release report.
import { spawn } from 'node:child_process';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { openMeals } from './today.ts';

test.use({ serviceWorkers: 'allow' });

const BASE = '/nutrition-app/';
const PREVIEW = '/nutrition-app/pr-preview/pr-1/';
const UPDATE = '/nutrition-app/pr-preview/pr-2/';
const ORIGIN = 'http://localhost:4173';
const READY_NOTICE = 'Ready offline. The app now works without a connection.';

async function skipOnboarding(page: Page, base = BASE) {
  await page.goto(base);
  await page.getByRole('button', { name: 'Skip for now' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
}

const offlineStatus = (page: Page) => page.locator('html');
const waitReady = (page: Page) => expect(offlineStatus(page)).toHaveAttribute('data-offline', 'ready', { timeout: 60_000 });

/** Logs a food through search: type, open the first match, Add. Returns to search. */
async function addFromSearch(page: Page, base: string, query: string, name: RegExp, meal = 'lunch') {
  await page.goto(`${base}log-food?meal=${meal}`);
  await page.getByRole('searchbox').fill(query);
  await page.getByRole('button', { name }).first().click();
  await page.getByRole('button', { name: /^Add (again )?to / }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Log food' })).toBeVisible();
}

/**
 * Takes the browser context offline. Chromium and Firefox use Playwright's network emulation. In WebKit
 * that emulation also fails the pages the service worker answers from its cache (page.goto reports
 * "WebKit encountered an internal error"), so there the test server drops the context's connections
 * instead, as a dead network would. navigator.onLine stays true in that case.
 */
async function goOffline(context: BrowserContext, browserName: string) {
  if (browserName === 'webkit') await context.addCookies([{ name: '__test_offline', value: '1', url: ORIGIN }]);
  else await context.setOffline(true);
}

/** Turns the network off and on again, which fires the page's online event. */
async function reconnect(context: BrowserContext) {
  await context.setOffline(true);
  await context.setOffline(false);
}

test.describe('offline use', () => {
  test('a reload keeps the place on the page, and opening it afresh starts at the top', async ({ page }) => {
    await skipOnboarding(page);
    // Until then, GitHub Pages sends a reload through its 404 page, which counts as opening the page afresh.
    await waitReady(page);
    await page.goto(`${BASE}nutrition`);
    await expect(page.getByRole('region', { name: 'Minerals' })).toBeVisible();
    // Measured by where the content sits: when text above it settles by a line, the browser moves scrollY with it.
    const top = async () => (await page.getByRole('region', { name: 'Minerals' }).boundingBox())?.y ?? NaN;
    const unscrolled = await top();
    await page.evaluate(() => window.scrollTo(0, 500));
    await expect.poll(top).toBeLessThan(unscrolled - 400);
    const before = await top();
    await page.reload();
    await expect.poll(async () => Math.abs((await top()) - before)).toBeLessThan(24);
    await page.goto(BASE);
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    await page.goto(`${BASE}nutrition`);
    await expect.poll(async () => Math.abs((await top()) - unscrolled)).toBeLessThan(24);
  });

  test('after one online visit everything works with the network off, including search never opened online', async ({ page, context, browserName }) => {
    const requests: string[] = [];
    context.on('request', (r) => requests.push(r.url()));

    await skipOnboarding(page);
    await waitReady(page);
    // The one-time notice (decision D2).
    await expect(page.getByRole('status').getByText(READY_NOTICE)).toBeVisible();

    await goOffline(context, browserName);
    // A deep link and a reload, offline.
    await page.goto(`${BASE}progress`);
    await expect(page.getByRole('heading', { level: 1, name: 'Progress' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'Progress' })).toBeVisible();

    // Search was never opened online: its food data comes from the offline cache.
    await addFromSearch(page, BASE, 'rice brown', /Rice, brown/);
    // Quick add uses the last portion, then Done.
    await page.getByRole('searchbox').fill('');
    await page.getByRole('button', { name: /^Add Rice, brown.* again/ }).click();
    await expect(page.getByText(/^\d+ added$/)).toHaveText('2 added');
    await page.getByRole('button', { name: 'Done' }).click();

    // Edit, delete and Undo.
    await page.goto(BASE);
    await openMeals(page);
    await expect(page.getByRole('button', { name: /Rice, brown/ })).toHaveCount(2);
    await page.getByRole('button', { name: /Rice, brown/ }).first().click();
    await page.getByRole('dialog', { name: 'Edit entry' }).getByRole('button', { name: 'Delete' }).click();
    await expect(page.getByRole('button', { name: /Rice, brown/ })).toHaveCount(1);
    await page.getByRole('status').getByRole('button', { name: 'Undo' }).click();
    await expect(page.getByRole('button', { name: /Rice, brown/ })).toHaveCount(2);

    // Backup and restore, offline (Repeat offline has its own test below).
    await page.goto(`${BASE}profile`);
    await expect(page.getByTestId('offline-note').getByText(/^Ready offline\./)).toBeVisible();
    await page.evaluate(() => {
      delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker;
    });
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export backup' }).click();
    const file = await (await download).path();
    await addFromSearch(page, BASE, 'egg whole raw', /Egg, whole, raw/);
    await page.goto(`${BASE}profile`);
    await page.getByTestId('restore-file').setInputFiles(file);
    const sheet = page.getByRole('dialog', { name: 'Replace all data with this backup?' });
    await expect(sheet.getByText(/2 entries/)).toBeVisible();
    // The backup date and the logged date name the year. Both entries are on one day, so it shows once.
    await expect(sheet.getByText(/^Backup from \w{3}, \d{1,2} \w+ \d{4}: .*, logged \w{3}, \d{1,2} \w+ \d{4}\.$/)).toBeVisible();
    await sheet.getByRole('button', { name: 'Replace all data' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    await page.goto(BASE);
    await openMeals(page);
    await expect(page.getByRole('button', { name: /Rice, brown/ })).toHaveCount(2);
    await expect(page.getByRole('button', { name: /Egg, whole/ })).toHaveCount(0);

    // A past day refreshes offline too, at the address Today gives it.
    await page.getByRole('button', { name: 'Previous day' }).click();
    await expect(page).toHaveURL(/\/nutrition-app\/\?date=/);
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'Yesterday' })).toBeVisible();
    await page.goto(BASE);

    // The notice is shown once only.
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    await waitReady(page);
    await expect(page.getByText(READY_NOTICE)).toHaveCount(0);

    // No request ever went to another site (M7-20).
    expect(requests.filter((u) => !u.startsWith(ORIGIN) && !u.startsWith('blob:') && !u.startsWith('data:'))).toEqual([]);
  });

  test('repeat a previous meal offline', async ({ page, context, browserName }) => {
    await skipOnboarding(page);
    await waitReady(page);
    // Yesterday's dinner, logged online through Food details.
    const d = new Date();
    d.setDate(d.getDate() - 1);
    const yesterday = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    await page.goto(`${BASE}log-food/food/${encodeURIComponent('sr:169704')}?meal=dinner&date=${yesterday}`);
    await page.getByRole('button', { name: /^Add to / }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Log food' })).toBeVisible();

    await goOffline(context, browserName);
    await page.goto(`${BASE}log-food?meal=dinner`);
    await page.getByRole('button', { name: /^Repeat Dinner from/ }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Repeat', exact: true }).click();
    await expect(page.getByText(/^\d+ added$/)).toHaveText('1 added');
  });

  test('a preview never gets the production app, and the two keep their own workers and caches', async ({ page, context }) => {
    await page.goto(PREVIEW);
    await waitReady(page);
    await skipOnboarding(page);
    await waitReady(page);
    const scopes = await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).map((r) => new URL(r.scope).pathname).sort());
    expect(scopes).toEqual([BASE, PREVIEW]);
    const names = await page.evaluate(async () => (await caches.keys()).sort());
    expect(names).toEqual([`workbox-precache-v2-${ORIGIN}${BASE}`, `workbox-precache-v2-${ORIGIN}${PREVIEW}`]);
    // Production activated after the preview, and its cleanup left the preview's cache whole.
    const previewFiles = await page.evaluate(async (n) => (await (await caches.open(n)).keys()).length, `workbox-precache-v2-${ORIGIN}${PREVIEW}`);
    expect(previewFiles).toBeGreaterThan(10);

    // A preview address that preview never cached is not answered by production's worker.
    await context.setOffline(true);
    await expect(page.goto(`${BASE}pr-preview/pr-9/`)).rejects.toThrow();
  });
});

test.describe('recovery', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'Intercepting service worker requests is Chromium-only in Playwright');

  test('interrupted caching is not called ready, and recovers when the connection returns', async ({ page, context }) => {
    await context.route('**/data/search-index.json*', (route) => route.abort('connectionreset'));
    await skipOnboarding(page);
    await expect(offlineStatus(page)).toHaveAttribute('data-offline', 'not-ready', { timeout: 60_000 });
    await page.goto(`${BASE}profile`);
    await expect(page.getByTestId('offline-note').getByText(/Offline use isn't ready yet/)).toBeVisible();
    await expect(page.getByText(READY_NOTICE)).toHaveCount(0);

    await context.unroute('**/data/search-index.json*');
    await reconnect(context);
    await waitReady(page);
    await expect(page.getByTestId('offline-note').getByText(/^Ready offline\./)).toBeVisible();
  });

  test('a missing file is fetched again, and offline it is reported until the connection returns', async ({ page, context }) => {
    await skipOnboarding(page);
    await waitReady(page);
    const removeFoods = () =>
      page.evaluate(async () => {
        const cache = await caches.open((await caches.keys())[0]);
        const key = (await cache.keys()).find((r) => r.url.includes('/data/foods.json'));
        return key ? cache.delete(key) : false;
      });
    expect(await removeFoods()).toBe(true);
    await page.reload();
    await waitReady(page); // repaired online
    expect(await removeFoods()).toBe(true);
    await context.setOffline(true);
    await page.reload();
    await expect(offlineStatus(page)).toHaveAttribute('data-offline', 'not-ready');
    await context.setOffline(false);
    await waitReady(page);
  });

  test('too little storage is not called ready, then recovers', async ({ page, context }) => {
    const cdp = await context.newCDPSession(page);
    await cdp.send('Storage.overrideQuotaForOrigin', { origin: ORIGIN, quotaSize: 2 * 1024 * 1024 });
    await skipOnboarding(page);
    await expect(offlineStatus(page)).toHaveAttribute('data-offline', 'not-ready', { timeout: 60_000 });
    await cdp.send('Storage.overrideQuotaForOrigin', { origin: ORIGIN });
    await reconnect(context);
    await waitReady(page);
  });
});

test.describe('storage limits', () => {
  test('a full disk while logging gives the out-of-space message and nothing is shown as saved', async ({ page }) => {
    await skipOnboarding(page);
    await page.goto(`${BASE}log-food/food/${encodeURIComponent('sr:169704')}?meal=lunch`);
    await expect(page.getByRole('button', { name: /^Add to / })).toBeEnabled();
    // Caching finishes first, so its one-time notice does not appear, and move the button, during the click.
    await waitReady(page);
    // Simulated: every engine's IndexedDB refuses new records as a full device would.
    await page.evaluate(() => {
      const full = () => {
        throw new DOMException('The device is full.', 'QuotaExceededError');
      };
      IDBObjectStore.prototype.add = full;
      IDBObjectStore.prototype.put = full;
    });
    await page.getByRole('button', { name: /^Add to / }).click();
    await expect(page.getByRole('alert').getByText(/Not saved: this device is out of storage space/)).toBeVisible();
    await expect(page.getByText(/^Added Rice/)).toHaveCount(0);
    await page.reload();
    await page.goto(BASE);
    await openMeals(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Rice, brown/ })).toHaveCount(0);
  });
});

/**
 * A test server of the update test's own, on its own port (and so its own origin), started for each
 * browser engine. Its simulated deploy (GET /__test__/deploy?build=a|b, see scripts/serve-pages.mjs)
 * then reaches only that engine's run, even when engines run at the same time.
 */
async function ownServer(port: number): Promise<{ origin: string; stop: () => void }> {
  const server = spawn(process.execPath, ['scripts/serve-pages.mjs'], { env: { ...process.env, PORT: String(port) }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise<void>((done, fail) => {
    server.stdout.on('data', (d: Buffer) => d.toString().includes('Pages simulator') && done());
    server.on('exit', (code) => fail(new Error(`Test server stopped (${code})`)));
  });
  return { origin: `http://localhost:${port}`, stop: () => server.kill() };
}

test.describe('updates', () => {
  let server: Awaited<ReturnType<typeof ownServer>>;
  test.beforeAll(async ({}, info) => {
    server = await ownServer(4300 + info.parallelIndex);
  });
  test.afterAll(() => server.stop());

  test('a new version waits while the app is open, keeps every entry, and applies on the next open', async ({ page, context }) => {
    test.setTimeout(90_000);
    const app = `${server.origin}${UPDATE}`;
    await skipOnboarding(page, app);
    await waitReady(page);
    await addFromSearch(page, app, 'rice brown', /Rice, brown/);
    await expect(offlineStatus(page)).toHaveAttribute('data-build', 'a');

    // Deploy build B, and let the open app find it.
    await page.request.get(`${server.origin}/__test__/deploy?build=b`);
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.update());
    await expect.poll(() => page.evaluate(async () => Boolean((await navigator.serviceWorker.getRegistration())?.waiting)), { timeout: 60_000 }).toBe(true);

    // The open session carries on with build A's app and food data: nothing is interrupted or mixed.
    await page.getByRole('searchbox').fill('egg whole raw');
    await page.getByRole('button', { name: /Egg, whole, raw/ }).first().click();
    await page.getByRole('button', { name: /^Add (again )?to / }).click();
    await expect(page.getByText(/^\d+ added$/)).toHaveText('2 added');
    await page.reload();
    await expect(offlineStatus(page)).toHaveAttribute('data-build', 'a');

    // Close every tab, then open the app again: build B, with both entries.
    await page.close();
    // With no tab of the app open, the browser activates the waiting version. Watch it from a page
    // outside the app (which is not one of its tabs), then open the app again.
    const next = await context.newPage();
    await next.goto(`${server.origin}/__test__/blank`);
    await expect
      .poll(() => next.evaluate(async (scope) => {
        const reg = await navigator.serviceWorker.getRegistration(scope);
        return reg?.active && !reg.waiting && !reg.installing ? reg.active.state : 'waiting';
      }, UPDATE), { timeout: 30_000 })
      .toBe('activated');
    await next.goto(app);
    await openMeals(next);
    await expect(offlineStatus(next)).toHaveAttribute('data-build', 'b');
    await expect(next.getByRole('button', { name: /Rice, brown|Egg, whole/ })).toHaveCount(2);
    await waitReady(next);
    // Search works on the new version (its own food data, checked against its own versions).
    await next.goto(`${app}log-food?meal=lunch`);
    await next.getByRole('searchbox').fill('chicken breast roasted');
    await expect(next.getByRole('button', { name: /Chicken breast/ }).first()).toBeVisible();
  });
});
