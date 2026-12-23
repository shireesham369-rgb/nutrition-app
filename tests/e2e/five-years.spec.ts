// Before merging V2 milestone 1 (product owner, 23 Dec): five years of V1 data, written by the released V1 code
// (src/storage/testing/make-five-years.ts), updated and interrupted in a real browser, in a preview; and the test
// tools themselves, which must stay in previews and away from the live app's data.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expect, test, type Page } from '@playwright/test';

const BASE = '/nutrition-app/';
const PREVIEW = '/nutrition-app/pr-preview/pr-1/';
const PREVIEW_DB = 'nutrition-app-preview-pr-1';
const HOLD = 'nutrition-app:preview-hold-update';
const root = new URL('../../', import.meta.url);
const testing = new URL('src/storage/testing/', root);
const V1 = JSON.parse(readFileSync(new URL('v1-backup.json', testing), 'utf8'));
const FIVE = JSON.parse(gunzipSync(readFileSync(new URL('v1-five-years.json.gz', testing))).toString()).data as { entries: { date: string }[]; menuItems: object[] };
const COUNT = FIVE.entries.length.toLocaleString('en');
const DAYS = new Set(FIVE.entries.map((e) => e.date)).size.toLocaleString('en');

const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });
async function harness(page: Page) {
  await page.goto('/nutrition-app/__storage-harness__/');
  await expect(page.locator('#status')).toHaveText('ready');
}
const digest = async (page: Page, name: string) => {
  await harness(page);
  return page.evaluate((n) => window.harness.digest(n), name);
};
async function openPreviewProfile(page: Page) {
  await page.goto(PREVIEW);
  await page.getByRole('button', { name: 'Skip for now' }).first().click();
  await expect(heading(page, 'Today')).toBeVisible();
  await page.goto(`${PREVIEW}profile`);
}

test.describe('five years of V1 data, in a preview', () => {
  test('three interruptions change nothing, then the update keeps every record and every day', async ({ page, context }) => {
    test.setTimeout(300_000);
    // The live app's V1 data on the same device, which must stay as it is throughout.
    await harness(page);
    await page.evaluate((d) => window.harness.createV1(d), V1.data);
    const live = await digest(page, 'nutrition-app');

    await openPreviewProfile(page);
    await page.getByRole('button', { name: 'Interrupt five years of data' }).click();
    await page.getByRole('button', { name: 'Replace with V1 data' }).click();
    await expect(heading(page, 'Update your saved data')).toBeVisible({ timeout: 120_000 });
    await expect(page.getByText(`${FIVE.entries.length} entries, 5 saved meals, 4 recipes, 6 custom foods`)).toBeVisible();

    const reader = await context.newPage();
    const before = await digest(reader, PREVIEW_DB);
    expect(before).toMatchObject({ version: 1, counts: { entries: FIVE.entries.length, menuItems: FIVE.menuItems.length } });

    // Closed after the first write, halfway (the button's own choice) and after the last one, before it is saved.
    let app = page;
    for (const after of [null, 1, FIVE.entries.length]) {
      if (after !== null) {
        app = await context.newPage();
        await app.addInitScript(([key, value]) => window.sessionStorage.setItem(key, value), [HOLD, String(after)]);
        await app.goto(PREVIEW);
      }
      await app.getByRole('button', { name: 'Update without a backup' }).click({ timeout: 120_000 });
      await expect(app.getByText(/^Preview only: the update is stopped halfway/)).toBeVisible({ timeout: 120_000 });
      await app.close();
      expect(await digest(reader, PREVIEW_DB), `interrupted after ${after ?? 'half of the'} entries`).toEqual(before);
    }

    app = await context.newPage();
    await app.goto(PREVIEW);
    await app.getByRole('button', { name: 'Update without a backup' }).click({ timeout: 120_000 });
    await expect(heading(app, 'Today')).toBeVisible({ timeout: 120_000 });
    await app.goto(`${PREVIEW}profile`);
    await app.getByRole('button', { name: 'Check the five years of data' }).click();
    await expect(app.getByText(`Everything matches the V1 data. ${COUNT} of ${COUNT} entries, ${DAYS} of ${DAYS} days with the same totals, 5 saved meals, 4 recipes, 6 custom foods.`)).toBeVisible({ timeout: 120_000 });

    // Progress, month by month: back to the first month and forward again, across years and leap days.
    const logged = new Map<string, number>();
    for (const date of new Set(FIVE.entries.map((e) => e.date))) logged.set(date.slice(0, 7), (logged.get(date.slice(0, 7)) ?? 0) + 1);
    const now = new Date();
    const months = Array.from({ length: (now.getFullYear() - 2021) * 12 + now.getMonth() - 11 + 1 }, (_, i) => new Date(now.getFullYear(), now.getMonth() - i, 1));
    const shown = async (m: Date, i: number) => {
      await expect(app.getByText(m.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }), { exact: true })).toBeVisible();
      if (i === 0) return; // this month: days still to come are not counted
      const key = `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}`;
      const length = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
      await expect(app.getByText(new RegExp(`^${logged.get(key) ?? 0} of ${length} days ha(s|ve) entries$`)), key).toBeVisible();
    };
    await app.goto(`${PREVIEW}progress`);
    await app.getByRole('radio', { name: 'Month' }).click();
    const next = app.getByRole('button', { name: 'Next month' });
    await expect(next).toBeDisabled();
    for (const [i, m] of months.entries()) {
      if (i > 0) await app.getByRole('button', { name: 'Previous month' }).click();
      await shown(m, i);
    }
    for (let i = months.length - 2; i >= 0; i--) {
      await next.click();
      await shown(months[i], i);
    }
    await expect(next).toBeDisabled();

    expect(await digest(reader, 'nutrition-app')).toEqual(live);
  });

  test('the check says so when a record is missing or changed', async ({ page }) => {
    test.setTimeout(180_000);
    await openPreviewProfile(page);
    await page.getByRole('button', { name: 'Try with five years of data' }).click();
    await page.getByRole('button', { name: 'Replace with V1 data' }).click();
    await page.getByRole('button', { name: 'Update without a backup' }).click({ timeout: 120_000 });
    await expect(heading(page, 'Today')).toBeVisible({ timeout: 120_000 });
    await harness(page);
    await page.evaluate(async (name) => {
      const { db } = await window.harness.open({ name });
      const [first, second] = await db.entries.limit(2).toArray();
      await db.entries.delete(first.id);
      await db.entries.put({ ...second, amount: { ...second.amount, quantity: second.amount.quantity + 1 } });
      db.close();
    }, PREVIEW_DB);
    await page.goto(`${PREVIEW}profile`);
    await page.getByRole('button', { name: 'Check the five years of data' }).click();
    await expect(page.getByText(new RegExp(`^Something differs from the V1 data\\. ${(FIVE.entries.length - 1).toLocaleString('en')} of ${COUNT} entries`))).toBeVisible({ timeout: 120_000 });
  });
});

test('the production app holds none of the test tools', async ({ page }) => {
  const files = readdirSync(new URL('dist/', root), { recursive: true, encoding: 'utf8' }).filter((f) => statSync(new URL(`dist/${f}`, root)).isFile());
  expect(files.filter((f) => f.endsWith('.gz') || /tryUpdate|showcase/i.test(f))).toEqual([]);
  const code = files.filter((f) => /\.(js|html|css)$/.test(f)).map((f) => readFileSync(new URL(`dist/${f}`, root), 'utf8'));
  for (const text of ['Preview only', 'Replace with V1 data', 'Load sample data', 'Homemade granola bar', HOLD, 'v1-entry-00001']) expect(code.some((c) => c.includes(text)), text).toBe(false);
  // The same words are in the preview, so the check above looks for the right ones.
  const preview = readdirSync(new URL('dist-pr-sim/', root), { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.js')).map((f) => readFileSync(new URL(`dist-pr-sim/${f}`, root), 'utf8'));
  for (const text of ['Preview only', 'Replace with V1 data', 'Load sample data', 'Homemade granola bar', HOLD, 'v1-entry-00001']) expect(preview.some((c) => c.includes(text)), text).toBe(true);

  // A flag left behind by a preview in the same tab does nothing to the live app's update.
  await harness(page);
  await page.evaluate((d) => window.harness.createV1(d), V1.data);
  await page.evaluate((key) => window.sessionStorage.setItem(key, '1'), HOLD);
  await page.goto(BASE);
  await page.getByRole('button', { name: 'Update without a backup' }).click();
  await expect(heading(page, 'Today')).toBeVisible();
  await page.goto(`${BASE}profile`);
  await expect(heading(page, 'Profile')).toBeVisible();
  await expect(page.getByText('Preview only')).toHaveCount(0);
});
