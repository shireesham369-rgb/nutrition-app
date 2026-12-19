// Real-browser storage tests (approved decision 2), run against real IndexedDB through the test-only
// harness: in Chromium here, and in Chromium, Firefox and WebKit in GitHub Actions (Milestone 7).
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const HARNESS = '/nutrition-app/__storage-harness__/';

async function openHarness(page: Page) {
  await page.goto(HARNESS);
  await expect(page.locator('#status')).toHaveText('ready');
}

/** Adds one lunch action in the page and returns the stored entries. */
function addLunch(page: Page, actionId: string, kinds: ('rice' | 'dal' | 'bar')[] = ['rice', 'dal', 'bar']) {
  return page.evaluate(
    async ({ actionId, kinds }) => {
      const h = window.harness;
      const { db, ctx } = await h.open();
      const r = await h.storage.addEntries(db, ctx, { createdAt: ctx.now.toISOString(), actionId, date: h.today(), meal: 'lunch', items: kinds.map((k) => h.item(k)) });
      db.close();
      return r.entries;
    },
    { actionId, kinds },
  );
}

function readAll(page: Page) {
  return page.evaluate(async () => {
    const { db } = await window.harness.open();
    const entries = await db.entries.orderBy('id').toArray();
    db.close();
    return entries;
  });
}

test.describe('storage in a real browser', () => {
  test('the harness is not part of the production build', () => {
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const f of readdirSync(dir)) {
        const p = join(dir, f);
        if (statSync(p).isDirectory()) walk(p);
        else files.push(p);
      }
    };
    for (const dir of ['dist', 'dist-pr-sim']) walk(dir);
    expect(files.some((f) => f.includes('harness'))).toBe(false);
    for (const f of files.filter((f) => /\.(js|html)$/.test(f))) {
      const text = readFileSync(f, 'utf8');
      expect(text, f).not.toContain('__storage-harness__');
      expect(text, f).not.toContain('window.harness');
    }
  });

  test('entries persist across a reload, with null, 0 and estimated values intact', async ({ page }) => {
    await openHarness(page);
    const saved = await addLunch(page, 'action-0001');
    await page.reload();
    await expect(page.locator('#status')).toHaveText('ready');
    const after = await readAll(page);
    expect(after).toEqual([...saved].sort((a, b) => (a.id < b.id ? -1 : 1)));
    const dal = after.find((e) => e.foodKey === 'fndds:200002')!;
    expect(dal.snapshot.nutrients.fiber.value).toBeNull();
    expect(dal.amount.estimated).toBe(true);
    expect(after.find((e) => e.foodKey === 'sr:100001')!.snapshot.nutrients.addedSugar.value).toBe(0);
  });

  test('entries persist after the browser is closed and opened again', async ({ baseURL, playwright, browserName }) => {
    const engine = playwright[browserName];
    const profile = mkdtempSync(join(tmpdir(), 'nutrition-profile-'));
    try {
      let context = await engine.launchPersistentContext(profile, { baseURL });
      let page = context.pages()[0] ?? (await context.newPage());
      await openHarness(page);
      const saved = await addLunch(page, 'action-0001', ['rice', 'bar']);
      await context.close();

      context = await engine.launchPersistentContext(profile, { baseURL });
      page = context.pages()[0] ?? (await context.newPage());
      await openHarness(page);
      expect((await readAll(page)).map((e) => e.id).sort()).toEqual(saved.map((e) => e.id).sort());
      await context.close();
    } finally {
      rmSync(profile, { recursive: true, force: true });
    }
  });

  test('the persistence request and storage estimate work, best effort', async ({ page }) => {
    await openHarness(page);
    await addLunch(page, 'action-0001');
    const r = await page.evaluate(async () => {
      const s = window.harness.storage;
      return { granted: await s.requestPersistence(), status: await s.storageStatus() };
    });
    expect(typeof r.granted).toBe('boolean'); // the browser decides; never assumed
    expect(typeof r.status.persisted).toBe('boolean');
    expect(r.status.usageBytes).toBeGreaterThan(0);
    expect(r.status.quotaBytes).toBeGreaterThan(r.status.usageBytes!);
  });

  test('two tabs submitting the same action at once save it once', async ({ context }) => {
    const [a, b] = [await context.newPage(), await context.newPage()];
    await Promise.all([openHarness(a), openHarness(b)]);
    const results = await Promise.all([a, b, a, b].map((p) => addLunch(p, 'action-0001', ['rice', 'dal'])));
    expect(new Set(results.map((r) => JSON.stringify(r.map((e) => e.id).sort()))).size).toBe(1);
    expect((await readAll(a)).length).toBe(2);
  });

  test('a stale edit from another tab is refused and the newer change is kept', async ({ context }) => {
    const [a, b] = [await context.newPage(), await context.newPage()];
    await Promise.all([openHarness(a), openHarness(b)]);
    const [entry] = await addLunch(a, 'action-0001', ['rice']);
    const edit = (p: Page, quantity: number) =>
      p.evaluate(
        async ({ id, quantity }) => {
          const h = window.harness;
          const { db, ctx } = await h.open();
          const result = await h.code(h.storage.updateEntry(db, ctx, id, 1, { quantity })); // both tabs read rev 1
          db.close();
          return result;
        },
        { id: entry.id, quantity },
      );
    expect(await edit(a, 2)).toBe('no error');
    expect(await edit(b, 3)).toBe('StaleEdit');
    expect((await readAll(b))[0].amount.quantity).toBe(2);
  });

  test('a database upgrade from another tab: the old tab steps aside, data is upgraded, and the old version refuses newer data', async ({ context }) => {
    const [oldTab, newTab] = [await context.newPage(), await context.newPage()];
    await Promise.all([openHarness(oldTab), openHarness(newTab)]);
    await addLunch(oldTab, 'action-0001', ['rice', 'dal']);
    // The old tab keeps a connection open, as a running app would.
    await oldTab.evaluate(async () => {
      const h = window.harness;
      (window as unknown as { keep: unknown }).keep = (await h.open({ onVersionChange: () => h.versionChanges++ })).db;
    });
    const upgraded = await newTab.evaluate(async () => {
      const h = window.harness;
      const { db } = await h.open({ definition: h.V2 });
      const entries = await db.entries.toArray();
      const state = await h.storage.readState(db);
      db.close();
      return { count: entries.length, all: entries.every((e) => (e as unknown as { upgradedTo2?: boolean }).upgradedTo2), format: state.format };
    });
    expect(upgraded).toEqual({ count: 2, all: true, format: 2 });
    expect(await oldTab.evaluate(() => window.harness.versionChanges)).toBe(1);
    expect(await oldTab.evaluate(() => window.harness.code(window.harness.open()))).toBe('VersionTooNew');
  });

  test('a failed migration keeps the existing data and version', async ({ page }) => {
    await openHarness(page);
    await addLunch(page, 'action-0001', ['rice', 'dal']);
    const result = await page.evaluate(async () => {
      const h = window.harness;
      const failure = await h.code(h.open({ definition: h.BROKEN_V2 }));
      const { db } = await h.open();
      const out = { failure, version: db.backendDB().version, count: await db.entries.count() };
      db.close();
      return out;
    });
    expect(result).toEqual({ failure: 'UpgradeFailed', version: 10, count: 2 });
  });

  test('backup, restore and delete all in a real browser', async ({ page }) => {
    await openHarness(page);
    await addLunch(page, 'action-0001');
    const result = await page.evaluate(async () => {
      const h = window.harness;
      const s = h.storage;
      const { db, ctx } = await h.open();
      const before = await db.entries.orderBy('id').toArray();
      const backup = await s.generateBackup(db, new Date(), 'e2e');
      // Changes after the backup, then a restore that replaces them.
      const extra = await s.addEntries(db, ctx, { createdAt: ctx.now.toISOString(), actionId: 'action-0002', date: h.today(), meal: 'dinner', items: [h.item('rice', 2)] });
      const staleStamp = await h.code(s.restoreBackup(db, s.validateBackup(backup.text, new Date()), { confirmed: true, expectedStamp: backup.stamp, now: new Date() }));
      await s.restoreBackup(db, s.validateBackup(backup.text, new Date()), { confirmed: true, expectedStamp: await s.currentStamp(db), now: new Date() });
      const restored = await db.entries.orderBy('id').toArray();
      const oldUndo = await h.code(s.undo(db, ctx, extra.undo));
      await s.deleteAllData(db, { confirmed: true, expectedStamp: await s.currentStamp(db), now: new Date() });
      const afterDelete = { entries: await db.entries.count(), settings: await s.getSettings(db) };
      db.close();
      return { same: JSON.stringify(before) === JSON.stringify(restored), staleStamp, oldUndo, afterDelete, bytes: backup.bytes };
    });
    expect(result.same).toBe(true);
    expect(result.staleStamp).toBe('StaleRestore');
    expect(result.oldUndo).toBe('StaleSession');
    expect(result.afterDelete.entries).toBe(0);
    expect(result.afterDelete.settings).toMatchObject({ calorieVisibility: true, onboardingComplete: false });
  });

  test('a failed transaction in a real browser rolls back completely', async ({ page }) => {
    await openHarness(page);
    await addLunch(page, 'action-0001', ['rice']);
    const result = await page.evaluate(async () => {
      const h = window.harness;
      const { db, ctx } = await h.open();
      const before = await h.storage.readState(db);
      db.meta.hook('creating', (key) => {
        if (String(key).startsWith('action:')) throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
      });
      const failure = await h.code(h.storage.addEntries(db, ctx, { createdAt: ctx.now.toISOString(), actionId: 'action-0002', date: h.today(), meal: 'dinner', items: [h.item('rice'), h.item('dal')] }));
      const out = { failure, count: await db.entries.count(), unchanged: JSON.stringify(before) === JSON.stringify(await h.storage.readState(db)) };
      db.close();
      return out;
    });
    expect(result).toEqual({ failure: 'QuotaExceeded', count: 1, unchanged: true });
  });

  for (const [label, days] of [['1 year', 365], ['5 years', 5 * 365]] as const) test(`${label} of heavy use: backup size and timing`, async ({ page, browserName }) => {
    test.setTimeout(120_000);
    await openHarness(page);
    const m = await page.evaluate(async (days) => {
      const h = window.harness;
      const s = h.storage;
      const { db, ctx } = await h.open();
      const templates = (await s.addEntries(db, ctx, { createdAt: ctx.now.toISOString(), actionId: 'action-seed', date: h.today(), meal: 'lunch', items: [h.item('rice'), h.item('dal'), h.item('bar')] })).entries;
      const meals = ['breakfast', 'lunch', 'dinner', 'snacks'] as const;
      const records = [];
      for (let d = 1; d <= days; d++) {
        const date = new Date(Date.now() - d * 86_400_000).toISOString().slice(0, 10);
        for (let i = 0; i < 15; i++) records.push({ ...templates[i % 3], id: crypto.randomUUID(), actionId: crypto.randomUUID(), date, meal: meals[i % 4] });
      }
      await db.entries.bulkAdd(records);
      const t0 = performance.now();
      const backup = await s.generateBackup(db, new Date(), 'e2e');
      const t1 = performance.now();
      const v = s.validateBackup(backup.text, new Date());
      const t2 = performance.now();
      await s.restoreBackup(db, v, { confirmed: true, expectedStamp: await s.currentStamp(db), now: new Date() });
      const t3 = performance.now();
      const count = await db.entries.count();
      db.close();
      const heapMb = ((performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? 0) / 1048576;
      return { count, mb: backup.bytes / 1048576, generate: t1 - t0, validate: t2 - t1, restore: t3 - t2, heapMb };
    }, days);
    console.log(`${browserName}, ${label} (15 a day): ${m.count} entries, ${m.mb.toFixed(1)} MB; generate ${Math.round(m.generate)} ms, validate ${Math.round(m.validate)} ms, restore ${Math.round(m.restore)} ms; JS heap after ${Math.round(m.heapMb)} MB`);
    expect(m.count).toBe(days * 15 + 3);
    expect(m.mb).toBeLessThan(50);
  });
});

test('the harness build exists for these tests', () => {
  expect(existsSync('dist-harness/index.html')).toBe(true);
});
