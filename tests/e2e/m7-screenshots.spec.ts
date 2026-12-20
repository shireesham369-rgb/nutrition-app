// Review screenshots for Milestone 7 (not a check): run with M7_SCREENSHOTS=1. 393 CSS px viewport,
// deviceScaleFactor 2. Saved in docs/review/m7/. The Profile "Data on this device" card in each offline,
// install and storage state, and the one-time ready-offline notice.
import { expect, test, type Browser, type Page } from '@playwright/test';

test.skip(!process.env.M7_SCREENSHOTS, 'screenshots only on request');
test.skip(({ browserName }) => browserName !== 'chromium', 'Chromium renders');

const BASE = '/nutrition-app/';
const OUT = 'docs/review/m7';
const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1';

async function start(page: Page) {
  await page.goto(BASE);
  await page.getByRole('button', { name: 'Skip for now' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
}

/** The "Data on this device" section only. */
async function card(page: Page, name: string) {
  await page.goto(`${BASE}profile`);
  const section = page.getByRole('region', { name: 'Data on this device' }).or(page.locator('section[aria-labelledby="profile-data"]')).first();
  await expect(page.getByTestId('storage-note')).toBeVisible();
  for (const b of await page.getByRole('button', { name: 'Dismiss' }).all()) await b.click();
  await shotSection(page, section, name);
}

/** Stretches the viewport to the page first, so the sticky header never covers the section. */
async function shotSection(page: Page, section: ReturnType<Page['locator']>, name: string) {
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  await page.setViewportSize({ width: 393, height });
  await page.waitForTimeout(300);
  await section.screenshot({ path: `${OUT}/${name}.png`, animations: 'disabled' });
}

async function context(browser: Browser, options: Parameters<Browser['newContext']>[0] = {}) {
  return browser.newContext({ baseURL: 'http://localhost:4173', viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, ...options });
}

test('ready offline, with the one-time notice', async ({ browser }) => {
  const ctx = await context(browser, { serviceWorkers: 'allow' });
  const page = await ctx.newPage();
  await start(page);
  await expect(page.locator('html')).toHaveAttribute('data-offline', 'ready', { timeout: 60_000 });
  await expect(page.getByText('Ready offline. The app now works without a connection.')).toBeVisible();
  await page.screenshot({ path: `${OUT}/home-ready-offline-notice.png`, animations: 'disabled' });
  await card(page, 'profile-ready-offline');
  await ctx.close();
});

test('not ready yet (caching interrupted)', async ({ browser }) => {
  const ctx = await context(browser, { serviceWorkers: 'allow' });
  await ctx.route('**/data/search-index.json*', (r) => r.abort());
  const page = await ctx.newPage();
  await start(page);
  await expect(page.locator('html')).toHaveAttribute('data-offline', 'not-ready', { timeout: 60_000 });
  await card(page, 'profile-offline-not-ready');
  await ctx.close();
});

test('preparing', async ({ browser }) => {
  const ctx = await context(browser, { serviceWorkers: 'allow' });
  // Hold the food database so caching stays in progress.
  await ctx.route('**/data/foods.json*', () => new Promise(() => {}));
  const page = await ctx.newPage();
  await start(page);
  await card(page, 'profile-offline-preparing');
  await ctx.close();
});

test('unavailable (no service workers, as in a private window)', async ({ browser }) => {
  const ctx = await context(browser);
  const page = await ctx.newPage();
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'serviceWorker', { get: () => undefined }));
  await start(page);
  await card(page, 'profile-offline-unavailable');
  await ctx.close();
});

test('install help: browser prompt (Chrome, Edge, Android)', async ({ browser }) => {
  const ctx = await context(browser, { serviceWorkers: 'allow' });
  const page = await ctx.newPage();
  await start(page);
  await page.goto(`${BASE}profile`);
  await page.evaluate(() => {
    const e = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt: async () => {}, userChoice: Promise.resolve({ outcome: 'dismissed' }) });
    window.dispatchEvent(e);
  });
  await expect(page.getByRole('button', { name: 'Install app' })).toBeVisible();
  const section = page.locator('section[aria-labelledby="profile-data"]');
  for (const b of await page.getByRole('button', { name: 'Dismiss' }).all()) await b.click();
  await shotSection(page, section, 'profile-install-prompt');
  await ctx.close();
});

test('install help and storage notes on iPhone Safari, and in the installed iPhone app', async ({ browser }) => {
  for (const installed of [false, true]) {
    const ctx = await context(browser, { userAgent: IPHONE_UA, hasTouch: true, isMobile: true, serviceWorkers: 'allow' });
    const page = await ctx.newPage();
    if (installed) await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true }));
    await start(page);
    await expect(page.locator('html')).toHaveAttribute('data-offline', 'ready', { timeout: 60_000 });
    await card(page, installed ? 'profile-iphone-installed' : 'profile-iphone-safari');
    await ctx.close();
  }
});

test('the browser agreed to keep data', async ({ browser }) => {
  const ctx = await context(browser, { serviceWorkers: 'allow' });
  const page = await ctx.newPage();
  await page.addInitScript(() => {
    const s = navigator.storage;
    Object.defineProperty(s, 'persisted', { value: async () => true });
  });
  await start(page);
  await expect(page.locator('html')).toHaveAttribute('data-offline', 'ready', { timeout: 60_000 });
  await card(page, 'profile-storage-kept');
  await ctx.close();
});
