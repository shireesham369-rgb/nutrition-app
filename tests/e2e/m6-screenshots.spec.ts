// Review screenshots for Milestone 6 (not a check): run with M6_SCREENSHOTS=1. 393 CSS px viewport,
// deviceScaleFactor 2 (playwright.config.ts). Saved in docs/review/m6/.
import { expect, test, type Page } from '@playwright/test';

test.skip(!process.env.M6_SCREENSHOTS, 'screenshots only on request');

const PREVIEW = '/nutrition-app/pr-preview/pr-1/';
const BASE = '/nutrition-app/';
const OUT = 'docs/review/m6';

const localDate = (offset = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Full height: the viewport is stretched to the page, so the tab bar and action bars sit at the bottom (as in M5). */
async function shot(page: Page, name: string, fullPage = true) {
  await page.mouse.move(0, 0);
  await page.waitForTimeout(400);
  if (fullPage) {
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    await page.setViewportSize({ width: 393, height: Math.max(852, height) });
    await page.waitForTimeout(200);
  }
  await page.screenshot({ path: `${OUT}/${name}.png`, animations: 'disabled' });
  await page.setViewportSize({ width: 393, height: 852 });
}

async function sample(page: Page) {
  await page.goto(PREVIEW);
  await page.getByRole('button', { name: 'Skip for now' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
  await page.goto(`${PREVIEW}profile`);
  await page.getByRole('button', { name: 'Load sample data' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
  // Follow protein and calories, as on the frames.
}

test('sample-data states', async ({ page }) => {
  test.setTimeout(120_000);
  await sample(page);
  await page.goto(`${PREVIEW}log`);
  await expect(page.getByRole('button', { name: /^Repeat Dinner from/ })).toBeVisible();
  await shot(page, 'log-empty-meals-repeat');

  await page.getByRole('button', { name: 'Add food to Dinner' }).click();
  await expect(page.getByRole('heading', { name: 'Recent in Dinner' })).toBeVisible();
  await shot(page, 'search-repeat-recent-in-meal');

  await page.getByRole('button', { name: /^Quick add / }).first().click();
  await expect(page.getByText(/^1 added$/)).toBeVisible();
  await shot(page, 'search-session-counter-done', false);
  await shot(page, 'search-session-already-logged');

  await page.getByRole('button', { name: /^Repeat Dinner from/ }).click();
  await expect(page.getByRole('dialog').getByRole('button', { name: /^(Repeat|Add again)$/ })).toBeEnabled();
  await shot(page, 'sheet-repeat-review', false);
  await page.keyboard.press('Escape');

  await page.goto(`${PREVIEW}log-food/food/${encodeURIComponent('sr:171477')}?meal=lunch`);
  await expect(page.getByRole('button', { name: /^Add again to Lunch/ })).toBeVisible();
  await shot(page, 'food-details-already-logged');
});

test('Repeat review notes: Updated since, Values from, Choose a portion', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto(BASE);
  await page.getByRole('button', { name: 'Skip for now' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
  const y = localDate(-1);
  for (const [name, protein] of [
    ['Granola bar', '5'],
    ['Protein shake', '24'],
  ]) {
    await page.goto(`${BASE}menu/custom/new?log=1&meal=lunch&date=${y}`);
    await page.getByLabel('Name').fill(name);
    await page.getByLabel('One serving is').fill('1 serving');
    await page.getByLabel(/^Protein/).fill(protein);
    await page.getByRole('button', { name: 'Save and log' }).click();
    await page.getByRole('button', { name: /^Add to / }).click();
    await expect(page.getByRole('status').getByText(/^Added /)).toBeVisible();
  }
  await page.goto(`${BASE}log-food/food/${encodeURIComponent('sr:169704')}?meal=lunch&date=${y}`);
  await page.getByRole('button', { name: /^Add to / }).click();
  await expect(page.getByRole('status').getByText(/^Added /)).toBeVisible();
  // Edit the granola bar (Updated since), delete the shake permanently (Values from), and give the rice
  // entry a unit that no longer exists, with no gram weight (Choose a portion). Seeded directly in the
  // on-device database for this screenshot only.
  await page.evaluate(async () => {
    const db: IDBDatabase = await new Promise((res, rej) => {
      const r = indexedDB.open('nutrition-app');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    const all = <T,>(store: IDBObjectStore) => new Promise<T[]>((res) => (store.getAll().onsuccess = (e) => res((e.target as IDBRequest<T[]>).result)));
    const tx = db.transaction(['menuItems', 'entries'], 'readwrite');
    const items = await all<{ id: string; name: string; version: number; data: { nutrients: (number | null)[] } }>(tx.objectStore('menuItems'));
    for (const it of items) {
      if (it.name === 'Granola bar') tx.objectStore('menuItems').put({ ...it, version: it.version + 1, data: { ...it.data, nutrients: it.data.nutrients.map((v, i) => (i === 1 ? 7 : v)) } });
      if (it.name === 'Protein shake') tx.objectStore('menuItems').delete(it.id);
    }
    const entries = await all<{ foodKey: string; amount: Record<string, unknown> }>(tx.objectStore('entries'));
    for (const e of entries) {
      if (e.foodKey === 'sr:169704') tx.objectStore('entries').put({ ...e, amount: { ...e.amount, unit: { kind: 'personal', label: 'scoop' }, unitLabel: 'scoop', basis: 'personal-unit', gramsPerUnit: null, grams: null } });
    }
    await new Promise((res) => (tx.oncomplete = res));
    db.close();
  });
  await page.goto(`${BASE}log`);
  await page.getByRole('button', { name: /^Repeat Lunch from/ }).click();
  await expect(page.getByRole('dialog').getByText(/Updated since/)).toBeVisible();
  await expect(page.getByRole('dialog').getByText(/Values from/)).toBeVisible();
  await shot(page, 'sheet-repeat-review-notes', false);
});

test('error toast with Try again', async ({ page }) => {
  await page.goto(BASE);
  await page.getByRole('button', { name: 'Skip for now' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
  await page.goto(`${BASE}log-food/food/${encodeURIComponent('sr:169704')}?meal=lunch&date=${localDate(-1)}`);
  await page.getByRole('button', { name: /^Add to / }).click();
  await expect(page.getByRole('status').getByText(/^Added /)).toBeVisible();
  await page.goto(`${BASE}log-food?meal=lunch`);
  await page.evaluate(() => {
    const digest = crypto.subtle.digest.bind(crypto.subtle);
    let first = true;
    crypto.subtle.digest = ((a: AlgorithmIdentifier, d: BufferSource) => {
      if (first) {
        first = false;
        return Promise.reject(new Error('simulated storage failure'));
      }
      return digest(a, d);
    }) as typeof crypto.subtle.digest;
  });
  await page.getByRole('button', { name: /^Quick add Rice, brown/ }).click();
  await expect(page.getByRole('alert').getByRole('button', { name: 'Try again' })).toBeVisible();
  await shot(page, 'toast-error-try-again', false);
});
