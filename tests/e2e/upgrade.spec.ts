// V2 milestone 1: a person's V1 data on this device meets the V2 app, in a real browser and in the built
// app. The V1 data was made by the released V1 code (src/storage/testing/v1-backup.json).
import AxeBuilder from '@axe-core/playwright';
import { mkdirSync, readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const BASE = '/nutrition-app/';
const PREVIEW = '/nutrition-app/pr-preview/pr-1/';
const HARNESS = '/nutrition-app/__storage-harness__/';
const read = (name: string) => JSON.parse(readFileSync(new URL(`../../src/storage/testing/${name}`, import.meta.url), 'utf8'));
const V1 = read('v1-backup.json');
const TOTALS = read('v1-day-totals.json') as Record<string, Record<string, object>>;
const SCREENSHOTS = process.env.V2_SCREENSHOTS ? 'docs/review/v2-m1' : null;

async function harness(page: Page) {
  await page.goto(HARNESS);
  await expect(page.locator('#status')).toHaveText('ready');
}

async function withV1Data(page: Page, data: object = V1.data) {
  await harness(page);
  await page.evaluate((d) => window.harness.createV1(d as never), data);
}

const dump = (page: Page) => page.evaluate(() => window.harness.dump());

/** Without the save dialog the backup is a download, which every engine can run headless. */
const downloadsOnly = (page: Page) => page.addInitScript(() => delete (window as { showSaveFilePicker?: unknown }).showSaveFilePicker);

const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });

async function shot(page: Page, name: string) {
  if (!SCREENSHOTS || test.info().project.name !== 'chromium') return;
  mkdirSync(SCREENSHOTS, { recursive: true });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${SCREENSHOTS}/${name}.png`, fullPage: true, animations: 'disabled' });
}

async function expectUpgraded(page: Page) {
  await harness(page);
  const after = await page.evaluate(async () => {
    const { db } = await window.harness.open();
    const entries = await db.entries.toArray();
    const version = db.verno;
    db.close();
    const nutrition = window.harness.dayTotals(entries);
    return { version, ids: entries.map((e) => e.id), nutrition };
  });
  expect(after.version).toBe(2);
  expect(after.ids.sort()).toEqual(V1.data.entries.map((e: { id: string }) => e.id).sort());
  for (const [date, total] of Object.entries(TOTALS)) expect(after.nutrition[date], date).toMatchObject(total);
}

test.describe('V1 data on this device', () => {
  test('is offered a backup first, then updates with every total unchanged', async ({ page }) => {
    await downloadsOnly(page);
    await withV1Data(page);
    const before = await dump(page);

    await page.goto(BASE);
    await expect(heading(page, 'Update your saved data')).toBeVisible();
    await expect(page.getByText('15 entries, 1 saved meal, 1 recipe, 1 custom food')).toBeVisible();
    await shot(page, '1-update-offer');
    const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(axe.violations.map((v) => v.id)).toEqual([]);

    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /^Save backup/ }).click()]);
    const file = JSON.parse(readFileSync(await download.path(), 'utf8'));
    expect(file.format).toBe(1);
    expect(file.data).toEqual(V1.data);
    await expect(page.getByRole('status')).toContainText('Download started');
    await shot(page, '2-backup-download-started');

    // Showing the screen and saving the backup changed nothing.
    await harness(page);
    expect(await dump(page)).toEqual(before);

    await page.goto(BASE);
    await page.getByRole('button', { name: 'Update without a backup' }).click();
    await expect(heading(page, 'Today')).toBeVisible();
    await page.goto(`${BASE}log?date=2026-11-28`);
    await expect(page.getByRole('region', { name: 'Morning' }).or(page.locator('[data-meal="breakfast"]')).first()).toBeVisible();
    await expect(page.locator('[data-meal="breakfast"]')).toContainText('Morning');
    await expect(page.locator('[data-meal="dinner"]')).toContainText('Family dal');
    await shot(page, '3-log-after-update');
    await page.reload();
    await expect(heading(page, 'Log')).toBeVisible(); // asked once only
    await expectUpgraded(page);
  });

  test('records the backup only when the browser confirms the save', async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as Record<string, unknown>;
      w.showSaveFilePicker = async () => ({ createWritable: async () => ({ write: async (b: Blob) => void (w.savedText = await b.text()), close: async () => undefined }) });
    });
    await withV1Data(page);
    await page.goto(BASE);
    await page.getByRole('button', { name: /^Save backup/ }).click();
    await expect(page.getByRole('status')).toContainText('Backup saved: nutrition-backup-before-update-');
    await page.getByRole('button', { name: 'Update now' }).click();
    await expect(heading(page, 'Today')).toBeVisible();
    await harness(page);
    const state = (await dump(page)).tables.meta.find((m: { key: string }) => m.key === 'state');
    expect(state).toMatchObject({ format: 2, epoch: 'v1-epoch-0001' });
    expect((state as { lastBackupSavedAt: string | null }).lastBackupSavedAt).not.toBeNull();
  });

  test('is kept exactly as it was when it cannot be updated safely', async ({ page }) => {
    const data = structuredClone(V1.data);
    data.entries.at(-1).snapshot.nutrients.fiber = { value: 0, status: 'unknown', missing: 1, estimated: false };
    await withV1Data(page, data);
    const before = await dump(page);
    await page.goto(BASE);
    await expect(heading(page, 'Your data was not updated')).toBeVisible();
    await expect(page.getByText('It was kept exactly as it was.')).toBeVisible();
    await shot(page, '4-update-refused');
    await harness(page);
    expect(await dump(page)).toEqual(before);
    expect(before.version).toBe(1);
  });

  test('a change made in another tab after the check asks for a new backup', async ({ page, context }) => {
    await downloadsOnly(page);
    await withV1Data(page);
    await page.goto(BASE);
    await expect(heading(page, 'Update your saved data')).toBeVisible();
    const other = await context.newPage();
    await harness(other);
    await other.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const r = indexedDB.open('nutrition-app');
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
      });
      await new Promise<void>((resolve) => {
        const tx = db.transaction(['entries', 'meta'], 'readwrite');
        tx.objectStore('entries').delete('v1-entry-00001');
        const meta = tx.objectStore('meta');
        const get = meta.get('state');
        get.onsuccess = () => meta.put({ ...get.result, changeCounter: 43 });
        tx.oncomplete = () => resolve();
      });
      db.close();
    });
    await page.getByRole('button', { name: 'Update without a backup' }).click();
    await expect(page.getByRole('status')).toContainText('Your data changed in another tab');
    await expect(page.getByText(/^14 entries/)).toBeVisible();
    await page.getByRole('button', { name: 'Update without a backup' }).click();
    await expect(heading(page, 'Today')).toBeVisible();
  });

  test('is never opened, read or changed by a preview build', async ({ page }) => {
    await withV1Data(page);
    const before = await dump(page);
    await page.goto(PREVIEW);
    await page.getByRole('button', { name: 'Skip for now' }).first().click(); // the preview starts empty
    await expect(heading(page, 'Today')).toBeVisible();
    await harness(page);
    expect(await dump(page)).toEqual(before);
    expect(before.version).toBe(1);
  });

  test('a V1 backup file restores in Profile', async ({ page }) => {
    await page.goto(PREVIEW);
    await page.getByRole('button', { name: 'Skip for now' }).first().click();
    await expect(heading(page, 'Today')).toBeVisible();
    await page.goto(`${PREVIEW}profile`);
    await page.locator('input[type="file"]').setInputFiles({ name: 'v1.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(V1)) });
    const dialog = page.getByRole('dialog', { name: 'Replace all data with this backup?' });
    await expect(dialog).toContainText('15 entries');
    await shot(page, '5-restore-v1-backup');
    await dialog.getByRole('button', { name: 'Replace all data' }).click();
    await expect(dialog).toBeHidden();
    await page.goto(`${PREVIEW}log?date=2026-11-28`);
    await expect(page.locator('[data-meal="dinner"]')).toContainText('Family dal');
  });
});
