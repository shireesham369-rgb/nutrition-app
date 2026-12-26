// Milestone 7 performance measurements (decision D6) in Chromium with 4× CPU slowdown, the usual stand-in
// for a mid-range phone, and slow 4G for the first visit. The numbers are written to
// test-results/performance.json and printed. They are measurements, not proof for real phones: the
// real-device pass (docs/release/device-checklist.md) times the same steps on phones.
// Set PERF_ENFORCE=1 to fail on a missed budget; by default a miss is reported, not hidden.
import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { openMeals } from './today.ts';

test.use({ serviceWorkers: 'allow' });
test.skip(({ browserName }) => browserName !== 'chromium', 'CPU and network throttling need Chromium');
test.describe.configure({ mode: 'serial' });

const BASE = '/nutrition-app/';
const BUDGETS_MS = {
  firstVisitUsable: 5000,
  repeatLaunch: 2000,
  offlineLaunch: 2000,
  searchReady: 3000,
  keystroke: 100,
  homeWith5Years: 1000,
  logWith5Years: 1000,
  progressWeekWith5Years: 1000,
  progressMonthWith5Years: 1000,
};
type Key = keyof typeof BUDGETS_MS;
const results: Partial<Record<Key, number>> & { downloadKB?: number; precacheKB?: number } = {};

test.afterAll(() => {
  mkdirSync('test-results', { recursive: true });
  const rows = (Object.keys(BUDGETS_MS) as Key[]).map((k) => ({ measure: k, ms: results[k] === undefined ? null : Math.round(results[k]!), budget: BUDGETS_MS[k], met: results[k] === undefined ? null : results[k]! <= BUDGETS_MS[k] }));
  writeFileSync('test-results/performance.json', JSON.stringify({ measuredAt: new Date().toISOString(), cpuSlowdown: 4, rows, downloadKB: results.downloadKB, precacheKB: results.precacheKB }, null, 2));
  console.log(rows.map((r) => `${r.measure}: ${r.ms} ms (budget ${r.budget}) ${r.met ? 'met' : 'MISSED'}`).join('\n'));
  console.log(`First-visit download before Home is usable: ${results.downloadKB} KB; offline cache: ${results.precacheKB} KB`);
});

function record(key: Key, ms: number) {
  results[key] = ms;
  if (process.env.PERF_ENFORCE === '1') expect.soft(ms, key).toBeLessThanOrEqual(BUDGETS_MS[key]);
}

async function throttle(context: BrowserContext, page: Page, network: boolean) {
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  if (network) {
    await cdp.send('Network.enable');
    // Lighthouse's slow 4G: 150 ms round trip, 1.6 Mbit/s down, 750 kbit/s up.
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
  }
  return cdp;
}

async function timed(fn: () => Promise<unknown>) {
  const t0 = Date.now();
  await fn();
  return Date.now() - t0;
}

const waitReady = (page: Page) => expect(page.locator('html')).toHaveAttribute('data-offline', 'ready', { timeout: 120_000 });

/** Adds `days` of heavy use (15 entries a day) straight into the app's database, from one logged entry. */
async function seedYears(page: Page, days: number) {
  return page.evaluate(async (days) => {
    const open = indexedDB.open('nutrition-app');
    const db: IDBDatabase = await new Promise((res, rej) => {
      open.onsuccess = () => res(open.result);
      open.onerror = () => rej(open.error);
    });
    const read = db.transaction('entries').objectStore('entries').getAll();
    const [template] = await new Promise<Record<string, unknown>[]>((res) => (read.onsuccess = () => res(read.result)));
    const meals = ['breakfast', 'lunch', 'dinner', 'snacks'];
    const tx = db.transaction('entries', 'readwrite');
    const store = tx.objectStore('entries');
    for (let d = 1; d <= days; d++) {
      const date = new Date(Date.now() - d * 86_400_000);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
      for (let i = 0; i < 15; i++) store.put({ ...template, id: crypto.randomUUID(), actionId: crypto.randomUUID(), date: key, meal: meals[i % 4], createdAt: new Date(date.getTime() + i * 60_000).toISOString() });
    }
    await new Promise((res, rej) => {
      tx.oncomplete = res;
      tx.onerror = () => rej(tx.error);
    });
    db.close();
    return days * 15;
  }, days);
}

test('first visit, repeat and offline launch, search', async ({ page, context }) => {
  test.setTimeout(300_000);
  let bytes = 0;
  let counting = true;
  page.on('requestfinished', async (r) => {
    if (!counting) return;
    bytes += (await r.sizes()).responseBodySize;
  });
  const cdp = await throttle(context, page, true);
  results.firstVisitUsable = await timed(async () => {
    await page.goto(BASE);
    await expect(page.getByRole('button', { name: 'Skip for now' }).first()).toBeVisible({ timeout: 60_000 });
  });
  record('firstVisitUsable', results.firstVisitUsable);
  counting = false;
  results.downloadKB = Math.round(bytes / 1024);
  await page.getByRole('button', { name: 'Skip for now' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await waitReady(page);
  results.precacheKB = await page.evaluate(async () => {
    const cache = await caches.open((await caches.keys())[0]);
    let total = 0;
    for (const req of await cache.keys()) total += (await (await cache.match(req))!.arrayBuffer()).byteLength;
    return Math.round(total / 1024);
  });

  // Repeat launch (online, files from the offline cache) and offline launch, in a new tab.
  const next = await context.newPage();
  await throttle(context, next, false);
  record('repeatLaunch', await timed(async () => {
    await next.goto(BASE);
    await expect(next.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
  }));
  await context.setOffline(true);
  record('offlineLaunch', await timed(async () => {
    await next.goto(BASE);
    await expect(next.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
  }));

  // Search: from opening it to results for a typed query (food data parsed, checked and indexed).
  record('searchReady', await timed(async () => {
    await next.goto(`${BASE}log-food?meal=lunch`);
    await next.getByRole('searchbox').fill('dal');
    await expect(next.getByRole('heading', { name: 'Foods and recipes' })).toBeVisible({ timeout: 60_000 });
  }));

  // Keystrokes: from a key press to the results changing, median of several.
  const times: number[] = [];
  const box = next.getByRole('searchbox');
  for (const q of ['r', 'ri', 'ric', 'rice', 'rice ', 'rice b', 'rice br', 'rice bro', 'chi', 'chick', 'pane', 'paneer']) {
    await box.fill(q.slice(0, -1));
    await next.waitForTimeout(150);
    const ms = await next.evaluate(async (last) => {
      const input = document.querySelector<HTMLInputElement>('input[type="search"]')!;
      const list = document.querySelector('main')!;
      const t0 = performance.now();
      const changed = new Promise<number>((res) => {
        const mo = new MutationObserver(() => {
          mo.disconnect();
          requestAnimationFrame(() => res(performance.now() - t0));
        });
        mo.observe(list, { childList: true, subtree: true, characterData: true });
        setTimeout(() => res(Number.NaN), 2000);
      });
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
      setter.call(input, input.value + last);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      return changed;
    }, q.slice(-1));
    if (!Number.isNaN(ms)) times.push(ms);
  }
  times.sort((a, b) => a - b);
  record('keystroke', times[Math.floor(times.length / 2)] ?? Number.POSITIVE_INFINITY);
  await context.setOffline(false);
});

test('Today, a past day and Progress with 5 years of heavy use', async ({ page, context }) => {
  test.setTimeout(300_000);
  await page.goto(BASE);
  await page.getByRole('button', { name: 'Skip for now' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
  await page.goto(`${BASE}log-food/food/${encodeURIComponent('sr:169704')}?meal=lunch`);
  await page.getByRole('button', { name: /^Add to / }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Log food' })).toBeVisible();
  expect(await seedYears(page, 5 * 365)).toBe(27_375);
  await waitReady(page);
  await throttle(context, page, false);
  record('homeWith5Years', await timed(async () => {
    await page.goto(BASE);
    await expect(page.getByRole('region', { name: 'Meals', exact: true }).getByText(/^[\d,]+ kcal$/).first()).toBeVisible({ timeout: 30_000 });
  }));
  record('logWith5Years', await timed(async () => {
    await page.goto(BASE);
    await openMeals(page);
    await expect(page.getByRole('button', { name: /Rice, brown/ }).first()).toBeVisible({ timeout: 30_000 });
  }));
  record('progressWeekWith5Years', await timed(async () => {
    await page.goto(`${BASE}progress`);
    await expect(page.getByText(/Averages use logged intake/).first()).toBeVisible({ timeout: 30_000 });
  }));
  record('progressMonthWith5Years', await timed(async () => {
    await page.goto(`${BASE}progress?view=month`);
    await expect(page.getByText(/Averages use logged intake/).first()).toBeVisible({ timeout: 30_000 });
  }));
});
