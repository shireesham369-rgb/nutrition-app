// V2 milestone 1: a person's V1 data on this device meets the V2 app, in a real browser and in the built
// app. The V1 data was made by the released V1 code (src/storage/testing/v1-backup.json).
import AxeBuilder from '@axe-core/playwright';
import { mkdirSync, readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { openMeals, sheetGone } from './today.ts';

const BASE = '/nutrition-app/';
const PREVIEW = '/nutrition-app/pr-preview/pr-1/';
const PREVIEW_DB = 'nutrition-app-preview-pr-1';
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

async function shot(page: Page, name: string, fullPage = false) {
  if (!SCREENSHOTS || test.info().project.name !== 'chromium') return;
  mkdirSync(SCREENSHOTS, { recursive: true });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${SCREENSHOTS}/${name}.png`, fullPage, animations: 'disabled' });
}

/** The upgraded data against V1's own: entries and day totals, saved items, goals, targets and settings. */
async function expectUpgraded(page: Page, name = 'nutrition-app') {
  await harness(page);
  const after = await page.evaluate(async (name) => {
    const { db } = await window.harness.open({ name });
    const [menuItems, goals, settings] = [await db.menuItems.toArray(), await db.goals.get('current'), await db.settings.get('current')];
    const entries = await db.entries.toArray();
    const version = db.verno;
    db.close();
    const nutrition = window.harness.dayTotals(entries);
    return { version, ids: entries.map((e) => e.id), entries, menuItems, goals, settings, nutrition };
  }, name);
  expect(after.version).toBe(2);
  expect(after.ids.sort()).toEqual(V1.data.entries.map((e: { id: string }) => e.id).sort());
  for (const [date, total] of Object.entries(TOTALS)) expect(after.nutrition[date], date).toMatchObject(total);
  for (const e of V1.data.entries) {
    const { snapshot, ...rest } = e;
    expect(after.entries.find((x) => x.id === e.id)).toMatchObject({ ...rest, snapshot: { source: snapshot.source } });
  }
  for (const m of V1.data.menuItems) {
    const now = after.menuItems.find((x) => x.id === m.id)!;
    if (m.kind !== 'custom-food') expect(now).toEqual(m);
    else {
      expect(now).toMatchObject({ ...m, data: { ...m.data, nutrients: expect.any(Array) } });
      expect((now.data as { nutrients: unknown[] }).nutrients).toEqual([...m.data.nutrients, ...Array(21).fill(null)]);
    }
  }
  expect(after.menuItems).toHaveLength(V1.data.menuItems.length);
  expect(after.goals).toMatchObject(V1.data.goals);
  const { mealSlots, ...settings } = V1.data.settings;
  expect(after.settings).toMatchObject({ ...settings, categories: mealSlots.map((s: object) => ({ ...s, status: 'active' })) });
}

/** Opens Profile and waits for the notes that load above the preview tools: they move the buttons down. */
async function openPreviewProfile(page: Page) {
  await page.goto(`${PREVIEW}profile`);
  await expect(page.getByTestId('offline-note')).toBeVisible();
  await expect(page.getByTestId('storage-note')).toBeVisible();
}

test.describe('V1 data on this device', () => {
  test('is offered a backup first, then updates with every total unchanged', async ({ page }) => {
    await downloadsOnly(page);
    await withV1Data(page);
    const before = await dump(page);

    await page.goto(BASE);
    await expect(heading(page, 'Update your saved data')).toBeVisible();
    await expect(page.getByText('15 entries, 1 saved meal, 1 recipe, 1 custom food')).toBeVisible();
    await shot(page, '01-update-offer');
    const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(axe.violations.map((v) => v.id)).toEqual([]);

    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /^Save backup/ }).click()]);
    const file = JSON.parse(readFileSync(await download.path(), 'utf8'));
    expect(file.format).toBe(1);
    expect(file.data).toEqual(V1.data);
    await expect(page.getByRole('status')).toContainText('Download started');
    await shot(page, '02-backup-download-started');

    // Showing the screen and saving the backup changed nothing.
    await harness(page);
    expect(await dump(page)).toEqual(before);

    await page.goto(BASE);
    await page.getByRole('button', { name: 'Update without a backup' }).click();
    await expect(heading(page, 'Today')).toBeVisible();
    await page.goto(`${BASE}log?date=2026-11-28`); // a V1 link still opens the same day
    await openMeals(page);
    await expect(page.locator('[data-meal="breakfast"]')).toContainText('Morning');
    await expect(page.locator('[data-meal="dinner"]')).toContainText('Family dal');
    await shot(page, '14-log-after-update');
    await page.reload();
    await expect(page.locator('[data-meal="dinner"]')).toContainText('Family dal'); // asked once only
    await page.goto(`${BASE}menu`);
    await expect(page.getByText('Usual breakfast')).toBeVisible();
    await shot(page, '15-my-menu-after-update');
    await page.goto(`${BASE}profile`);
    await expect(heading(page, 'Your goals and settings').or(page.getByText('Your goals and settings')).first()).toBeVisible();
    await shot(page, '16-goals-and-targets-after-update', true);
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
    await shot(page, '03-backup-saved');
    await page.getByRole('button', { name: 'Update now' }).click();
    await expect(heading(page, 'Today')).toBeVisible();
    await harness(page);
    const state = (await dump(page)).tables.meta.find((m: { key: string }) => m.key === 'state');
    expect(state).toMatchObject({ format: 2, epoch: 'v1-epoch-0001' });
    expect((state as { lastBackupSavedAt: string | null }).lastBackupSavedAt).not.toBeNull();
  });

  test('is kept exactly as it was when it cannot be updated safely', async ({ page }) => {
    const data = structuredClone(V1.data);
    await downloadsOnly(page);
    data.entries.at(-1).snapshot.nutrients.fiber = { value: 0, status: 'unknown', missing: 1, estimated: false };
    await withV1Data(page, data);
    const before = await dump(page);
    await page.goto(BASE);
    await expect(heading(page, 'Your data was not updated')).toBeVisible();
    await expect(page.getByText('15 entries, 3 My Menu items')).toBeVisible();
    await shot(page, '07-damaged-data');
    const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(axe.violations.map((v) => v.id)).toEqual([]);
    // The person can take everything with them, damage included.
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /^Save a copy/ }).click()]);
    expect(JSON.parse(readFileSync(await download.path(), 'utf8')).data).toEqual(data);
    await expect(page.getByRole('status')).toContainText('Download started: nutrition-data-copy-');
    await shot(page, '08-damaged-data-copy-started');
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
    await shot(page, '09-changed-in-another-tab');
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
    await openPreviewProfile(page);
    await page.getByTestId('restore-file').setInputFiles({ name: 'v1.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(V1)) });
    const dialog = page.getByRole('dialog', { name: 'Replace all data with this backup?' });
    await expect(dialog).toContainText('15 entries');
    await shot(page, '13-restore-v1-backup');
    await dialog.getByRole('button', { name: 'Replace all data' }).click();
    await expect(dialog).toBeHidden();
    await sheetGone(page);
    await page.goto(`${PREVIEW}?date=2026-11-28`);
    await openMeals(page);
    await expect(page.locator('[data-meal="dinner"]')).toContainText('Family dal');
    await expectUpgraded(page, PREVIEW_DB);
  });

  test('a preview can try the update with V1 data in its own database', async ({ page }) => {
    await withV1Data(page); // the live app's data, which must stay as it is
    const live = await dump(page);
    const start = async (button: string) => {
      await openPreviewProfile(page);
      await page.getByRole('button', { name: button }).click();
      await page.getByRole('button', { name: 'Replace with V1 data' }).click();
    };
    await page.goto(PREVIEW);
    await page.getByRole('button', { name: 'Skip for now' }).first().click();
    await expect(heading(page, 'Today')).toBeVisible();
    await start('Try with sample V1 data');
    await expect(heading(page, 'Update your saved data')).toBeVisible();
    await page.getByRole('button', { name: 'Update without a backup' }).click();
    await expect(heading(page, 'Today')).toBeVisible();
    await expectUpgraded(page, PREVIEW_DB);
    // A person's own V1 backup.
    await openPreviewProfile(page);
    await page.getByTestId('v1-file').setInputFiles({ name: 'v1.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(V1)) });
    await page.getByRole('button', { name: 'Replace with V1 data' }).click();
    await expect(page.getByText(/^15 entries/)).toBeVisible();
    await page.getByRole('button', { name: 'Update without a backup' }).click();
    await expect(heading(page, 'Today')).toBeVisible();
    await start('Try with damaged V1 data');
    await expect(heading(page, 'Your data was not updated')).toBeVisible();
    await page.getByRole('button', { name: 'Preview only: start over' }).click();
    await expect(heading(page, 'Your goal')).toBeVisible();
    await harness(page);
    expect(await dump(page)).toEqual(live);
  });

  test('a preview can be closed in the middle of the update: the V1 data is still there', async ({ page, context }) => {
    await page.goto(PREVIEW);
    await page.getByRole('button', { name: 'Skip for now' }).first().click();
    await expect(heading(page, 'Today')).toBeVisible();
    await openPreviewProfile(page);
    await page.getByRole('button', { name: 'Try an interrupted update' }).click();
    await page.getByRole('button', { name: 'Replace with V1 data' }).click();
    await expect(heading(page, 'Update your saved data')).toBeVisible();
    await page.getByRole('button', { name: 'Update without a backup' }).click();
    await expect(page.getByText(/^Preview only: the update is stopped halfway/)).toBeVisible();
    await page.close();

    const again = await context.newPage();
    await again.goto(PREVIEW);
    await expect(heading(again, 'Update your saved data')).toBeVisible(); // still V1 data
    await expect(again.getByText('15 entries, 1 saved meal, 1 recipe, 1 custom food')).toBeVisible();
    await again.getByRole('button', { name: 'Update without a backup' }).click();
    await expect(heading(again, 'Today')).toBeVisible();
    await expectUpgraded(again, PREVIEW_DB);
  });

  test('a file that is not a V1 backup gives one message, however often it is chosen', async ({ page }) => {
    await page.goto(PREVIEW);
    await page.getByRole('button', { name: 'Skip for now' }).first().click();
    await expect(heading(page, 'Today')).toBeVisible();
    await openPreviewProfile(page);
    const message = page.getByText('Choose a backup exported from the live app (V1).');
    for (let i = 0; i < 3; i++) {
      await page.getByTestId('v1-file').setInputFiles({ name: 'other.json', mimeType: 'application/json', buffer: Buffer.from('{}') });
      await expect(message).toHaveCount(1);
      await page.waitForTimeout(200);
    }
    await expect(message).toHaveCount(1);
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('entries of a single day show its date once', async ({ page }) => {
    const data = structuredClone(V1.data);
    data.entries = data.entries.filter((e: { date: string }) => e.date === '2026-11-28');
    await withV1Data(page, data);
    await page.goto(BASE);
    await expect(page.getByText('Sat, 28 November 2026', { exact: true })).toBeVisible();
    await shot(page, '20-update-offer-single-day');
  });

  test('the backup saved before the update restores after it, over newer data', async ({ page }) => {
    await downloadsOnly(page);
    await withV1Data(page);
    await page.goto(BASE);
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /^Save backup/ }).click()]);
    const file = await download.path();
    await page.getByRole('button', { name: 'Update now' }).click();
    await expect(heading(page, 'Today')).toBeVisible();
    // Everything is deleted after the update: the file alone must bring it back.
    await harness(page);
    await page.evaluate(async () => {
      const { db, ctx } = await window.harness.open();
      const { currentStamp, deleteAllData } = window.harness.storage;
      await deleteAllData(db, { confirmed: true, expectedStamp: await currentStamp(db), now: ctx.now });
      db.close();
    });
    await page.goto(BASE);
    await page.getByRole('button', { name: 'Skip for now' }).first().click();
    await expect(heading(page, 'Today')).toBeVisible();
    await page.goto(`${BASE}profile`);
    await page.getByTestId('restore-file').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: readFileSync(file) });
    const dialog = page.getByRole('dialog', { name: 'Replace all data with this backup?' });
    await dialog.getByRole('button', { name: 'Replace all data' }).click();
    await expect(dialog).toBeHidden();
    await sheetGone(page);
    await expectUpgraded(page);
  });
});

test.describe('other states around the update', () => {
  test('says why no backup can be made when entries are dated ahead of the device clock, and still updates', async ({ page }) => {
    const data = structuredClone(V1.data);
    data.entries.at(-1).date = '2099-01-01';
    await withV1Data(page, data);
    await page.goto(BASE);
    await expect(page.getByRole('status')).toContainText('dated later than today');
    await shot(page, '10-no-backup-possible');
    await page.getByRole('button', { name: 'Update now' }).click();
    await expect(heading(page, 'Today')).toBeVisible();
    await harness(page);
    const after = await dump(page);
    expect([after.version, after.tables.entries.length]).toEqual([2, 15]);
  });

  test('says that data is being opened when checking it takes more than a second', async ({ page }) => {
    await withV1Data(page);
    await page.addInitScript(() => {
      const open = IDBFactory.prototype.open;
      IDBFactory.prototype.open = function (this: IDBFactory, ...args: Parameters<typeof open>) {
        const until = performance.now() + 2500;
        const request = open.apply(this, args);
        // Keeps the answer waiting without blocking the page.
        request.addEventListener('success', (e) => {
          if (performance.now() >= until) return;
          e.stopImmediatePropagation();
          setTimeout(() => request.dispatchEvent(new Event('success')), until - performance.now());
        });
        return request;
      } as typeof open;
    });
    await page.goto(BASE);
    await expect(heading(page, 'Opening your data')).toBeVisible();
    await shot(page, '04-opening-a-large-log');
    await expect(heading(page, 'Update your saved data')).toBeVisible({ timeout: 20_000 });
  });

  test('a tab left open on the older version asks to reload, and an older version never opens newer data', async ({ page, context }) => {
    await harness(page);
    await page.goto(BASE);
    await page.getByRole('button', { name: 'Skip for now' }).first().click();
    await expect(heading(page, 'Today')).toBeVisible();
    const newer = await context.newPage();
    await harness(newer);
    await newer.evaluate(async () => (await window.harness.open({ definition: window.harness.NEXT })).db.close());
    await expect(heading(page, 'A newer version is open')).toBeVisible();
    await shot(page, '11-old-tab-after-an-update');
    await page.reload();
    await expect(heading(page, 'Get the latest version')).toBeVisible();
    await expect(page.getByText('saved by a newer version')).toBeVisible();
    await shot(page, '12-older-version-opened');
  });
});

test.describe('an interrupted update', () => {
  /**
   * Holds the first transaction that writes `after` entries open: every write is made, but it cannot commit, so
   * whatever happens next is certain to happen in the middle. 'fail' aborts it instead, as a full device would.
   */
  const interrupt = (page: Page, mode: 'hold' | 'fail', after = 100) =>
    page.addInitScript(
      ({ mode, after }) => {
        const put = IDBObjectStore.prototype.put;
        let puts = 0;
        IDBObjectStore.prototype.put = function (this: IDBObjectStore, ...args: Parameters<typeof put>) {
          const request = put.apply(this, args);
          if (this.name === 'entries' && ++puts === after) {
            if (mode === 'fail') this.transaction.abort();
            else {
              const spin = () => {
                this.count().onsuccess = spin;
              };
              spin();
              document.documentElement.dataset.midUpdate = 'true';
            }
          }
          return request;
        } as typeof put;
      },
      { mode, after },
    );
  const midUpdate = (page: Page) => expect(page.locator('html[data-mid-update]')).toHaveCount(1);
  const many = async (page: Page) => {
    await harness(page);
    await page.evaluate((d) => window.harness.createV1(window.harness.manyEntries(d as never, 60)), V1.data);
    return dump(page);
  };

  test('closing the app in the middle leaves the V1 data as it was, and the update can start over', async ({ page, context }) => {
    const before = await many(page);
    const app = await context.newPage();
    await interrupt(app, 'hold');
    await app.goto(BASE);
    await app.getByRole('button', { name: 'Update without a backup' }).click();
    await midUpdate(app);
    await expect(app.getByRole('status')).toContainText('nothing is lost');
    await shot(app, '05-updating');
    await app.close();

    expect(await dump(page)).toEqual(before);
    expect(before.version).toBe(1);
    await page.goto(BASE);
    await page.getByRole('button', { name: 'Update without a backup' }).click();
    await expect(heading(page, 'Today')).toBeVisible();
    await harness(page);
    const after = await dump(page);
    expect([after.version, after.tables.entries.length]).toEqual([2, before.tables.entries.length]);
  });

  test('a device that runs out of space in the middle: nothing changes, and trying again works', async ({ page, context }) => {
    const before = await many(page);
    const app = await context.newPage();
    await interrupt(app, 'fail');
    await app.goto(BASE);
    await app.getByRole('button', { name: 'Update without a backup' }).click();
    await expect(heading(app, 'Your data was not updated')).toBeVisible();
    await expect(app.getByRole('button', { name: 'Try again' })).toBeVisible();
    await shot(app, '06-update-stopped');
    await app.close();
    expect(await dump(page)).toEqual(before);
    await page.goto(BASE);
    await page.getByRole('button', { name: 'Update without a backup' }).click();
    await expect(heading(page, 'Today')).toBeVisible();
  });

  test('two open tabs: updating one, then the other, updates once', async ({ page, context }) => {
    await withV1Data(page);
    const other = await context.newPage();
    for (const p of [page, other]) {
      await p.goto(BASE);
      await expect(heading(p, 'Update your saved data')).toBeVisible();
    }
    await page.getByRole('button', { name: 'Update without a backup' }).click();
    await expect(heading(page, 'Today')).toBeVisible();
    await other.getByRole('button', { name: 'Update without a backup' }).click();
    await expect(heading(other, 'Today')).toBeVisible();
    await other.close();
    await expectUpgraded(page);
  });

  test('closing the app in the middle of a restore keeps the data that was there', async ({ page, context }) => {
    const before = await many(page);
    await page.goto(BASE);
    await page.getByRole('button', { name: 'Update without a backup' }).click();
    await expect(heading(page, 'Today')).toBeVisible();
    await harness(page);
    const upgraded = await dump(page);
    expect(upgraded.tables.entries).toHaveLength(before.tables.entries.length);

    const app = await context.newPage();
    await interrupt(app, 'hold', 1);
    // A restore adds its entries with add, not put.
    await app.addInitScript(() => {
      IDBObjectStore.prototype.add = function (this: IDBObjectStore, value: unknown, key?: IDBValidKey) {
        return key === undefined ? this.put(value) : this.put(value, key);
      };
    });
    await app.goto(`${BASE}profile`);
    await app.getByTestId('restore-file').setInputFiles({ name: 'v1.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(V1)) });
    await app.getByRole('dialog').getByRole('button', { name: 'Replace all data' }).click();
    await midUpdate(app);
    await app.close();
    expect((await dump(page)).tables.entries).toEqual(upgraded.tables.entries);
  });
});
