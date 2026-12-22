// @vitest-environment node
// Backup, restore and delete all: round trips, validation, the restore date exception, stamps, epochs,
// confirmation and rollback (approved Milestone 3 decisions 3 and 4 and safeguards).
import { v1Values } from '../nutrition/testing/fixtures.ts';
import { describe, expect, it } from 'vitest';
import {
  BACKUP_SIZE_LIMIT_BYTES,
  currentStamp,
  deleteAllData,
  generateBackup,
  latestDateOnEarth,
  markBackupSaved,
  restoreBackup,
  validateBackup,
  type BackupFile,
} from './backup.ts';
import { readState, SCHEMA, UPGRADES, type NutritionDb, type SchemaDefinition } from './db.ts';
import { addEntries, deleteEntries, undo } from './entries.ts';
import { StorageError } from './errors.ts';
import { createMenuItem } from './menu.ts';
import { getGoals, getSettings, updateGoals, updateSettings } from './profile.ts';
import { dalItem, freshDb, granolaItem, ids, NOW, riceItem, TODAY } from './testing/helpers.ts';

async function code(p: Promise<unknown>): Promise<string> {
  try {
    await p;
    return 'no error';
  } catch (e) {
    return e instanceof StorageError ? e.code : `not a StorageError: ${String(e)}`;
  }
}

async function everything(db: NutritionDb) {
  return {
    entries: await db.entries.orderBy('id').toArray(),
    menuItems: await db.menuItems.orderBy('id').toArray(),
    goals: await getGoals(db),
    settings: await getSettings(db),
  };
}

/** Data with every nutrient state: complete, genuine 0, unknown, partial (recipe), estimated. */
async function populate(db: NutritionDb, ctx: { epoch: string; now: Date }) {
  await createMenuItem(db, ctx, 'menu:bar-0001', {
    kind: 'custom-food',
    name: 'Granola bar',
    data: { serving: { label: '1 bar', grams: null }, nutrients: v1Values(190, 4, 29, 7, null, 12, 9, null), estimated: ['addedSugar'], labelMeasures: [], personalUnits: [] },
  });
  // A recipe that still points to an ingredient the person deleted before the backup.
  await createMenuItem(db, ctx, 'menu:rec-0001', {
    kind: 'recipe',
    name: 'Rice bowl',
    data: {
      servings: 2,
      servingLabel: '1 bowl',
      cookedWeightGrams: null,
      ingredients: [
        { name: 'Rice', ref: 'sr:100001', amount: { quantity: 200, unit: { kind: 'grams' } } },
        { name: 'Pickle', ref: 'menu:deleted-0001', amount: { quantity: 1, unit: { kind: 'serving' } } },
        { name: 'Curry leaves', ref: null, amount: null, missingData: 'No data for this ingredient.' },
      ],
      personalUnits: [],
    },
  });
  await addEntries(db, ctx, { createdAt: ctx.now.toISOString(), actionId: 'action-0001', date: TODAY, meal: 'lunch', items: [riceItem(), dalItem(150, 'estimated')] }, ids('a'));
  await addEntries(db, ctx, { createdAt: ctx.now.toISOString(), actionId: 'action-0002', date: '2026-12-17', meal: 'snacks', items: [granolaItem('menu:bar-0001', 1.5)] }, ids('b'));
  // An entry whose source custom food was later deleted: its snapshot is self-contained.
  await addEntries(db, ctx, { createdAt: ctx.now.toISOString(), actionId: 'action-0003', date: '2025-06-01', meal: 'breakfast', items: [granolaItem('menu:gone-0001')] }, ids('c'));
  await updateGoals(db, ctx, 1, { goal: 'eat-healthier', nutrients: ['fiber', 'addedSugar'], targets: { addedSugar: { type: 'maximum', max: 25 } } });
  await updateSettings(db, ctx, 1, { calorieVisibility: false, onboardingComplete: true });
}

describe('backup round trip', () => {
  it('restores into a new database exactly, preserving null, 0, partial and estimated states', async () => {
    const source = await freshDb();
    await populate(source.db, source.ctx);
    const backup = await generateBackup(source.db, NOW, '0.0.0-test');
    expect(backup.fileName).toBe('nutrition-backup-2026-12-18.json');
    expect(backup.counts).toEqual({ entries: 4, menuItems: 2, customFoods: 1, recipes: 1, meals: 0 });
    expect(backup.bytes).toBe(new TextEncoder().encode(backup.text).length);

    const validated = validateBackup(backup.text, NOW);
    if (!validated.ok) throw new Error(validated.errors.join('\n'));
    expect(validated.preview.dateRange).toEqual({ from: '2025-06-01', to: TODAY });
    expect(validated.preview.warnings).toEqual(['“Rice bowl” uses a saved item that is not in this backup; it will show as missing data.']);

    const target = await freshDb();
    await addEntries(target.db, target.ctx, { createdAt: target.ctx.now.toISOString(), actionId: 'action-9999', date: TODAY, meal: 'dinner', items: [riceItem(3)] });
    await restoreBackup(target.db, validated, { confirmed: true, expectedStamp: await currentStamp(target.db), now: NOW });
    expect(await everything(target.db)).toEqual(await everything(source.db));

    const restored = await everything(target.db);
    const dal = restored.entries.find((e) => e.foodKey === 'fndds:200002')!;
    expect(dal.snapshot.nutrients.fiber).toBeNull();
    expect(dal.amount.estimated).toBe(true);
    const rice = restored.entries.find((e) => e.foodKey === 'sr:100001')!;
    expect(rice.snapshot.nutrients.addedSugar).toBe(0);
    expect(restored.entries.find((e) => e.foodKey === 'menu:gone-0001')).toBeDefined();
    expect(restored.settings.calorieVisibility).toBe(false);

    // A second round trip gives the same data.
    const again = await generateBackup(target.db, NOW, '0.0.0-test');
    expect(JSON.parse(again.text).data).toEqual(JSON.parse(backup.text).data);
  });

  it('generating a backup is not saving it; only a confirmed save is recorded, without a data change', async () => {
    const { db } = await freshDb();
    const before = await readState(db);
    await generateBackup(db, NOW, 'test');
    expect((await readState(db)).lastBackupSavedAt).toBeNull();
    await markBackupSaved(db, NOW);
    const after = await readState(db);
    expect(after.lastBackupSavedAt).toBe(NOW.toISOString());
    expect(after.changeCounter).toBe(before.changeCounter);
  });
});

describe('restore safety', () => {
  async function setup() {
    const source = await freshDb();
    await populate(source.db, source.ctx);
    const validated = validateBackup((await generateBackup(source.db, NOW, 'test')).text, NOW);
    const target = await freshDb();
    await addEntries(target.db, target.ctx, { createdAt: target.ctx.now.toISOString(), actionId: 'action-0001', date: TODAY, meal: 'dinner', items: [riceItem(3)] }, ids('t'));
    return { validated, target };
  }

  it('needs explicit confirmation', async () => {
    const { validated, target } = await setup();
    const before = await everything(target.db);
    expect(await code(restoreBackup(target.db, validated, { confirmed: false, expectedStamp: await currentStamp(target.db), now: NOW }))).toBe('NotConfirmed');
    expect(await everything(target.db)).toEqual(before);
  });

  it('refuses if data changed after the preview or the safety backup', async () => {
    const { validated, target } = await setup();
    const stamp = (await generateBackup(target.db, NOW, 'test')).stamp; // safety backup of current data
    await addEntries(target.db, target.ctx, { createdAt: target.ctx.now.toISOString(), actionId: 'action-0002', date: TODAY, meal: 'snacks', items: [riceItem()] }, ids('late'));
    const before = await everything(target.db);
    expect(await code(restoreBackup(target.db, validated, { confirmed: true, expectedStamp: stamp, now: NOW }))).toBe('StaleRestore');
    expect(await everything(target.db)).toEqual(before);
  });

  it('a failure during replacement rolls back and keeps the original data', async () => {
    const { validated, target } = await setup();
    const before = await everything(target.db);
    const beforeState = await readState(target.db);
    let n = 0;
    target.db.entries.hook('creating', () => {
      if (++n === 3) throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
    });
    expect(await code(restoreBackup(target.db, validated, { confirmed: true, expectedStamp: await currentStamp(target.db), now: NOW }))).toBe('QuotaExceeded');
    expect(await everything(target.db)).toEqual(before);
    expect(await readState(target.db)).toEqual(beforeState);
  });

  it('after a restore, earlier Undo actions and pending writes are refused', async () => {
    const { validated, target } = await setup();
    const add = await addEntries(target.db, target.ctx, { createdAt: target.ctx.now.toISOString(), actionId: 'action-0003', date: TODAY, meal: 'lunch', items: [dalItem()] });
    const del = await deleteEntries(target.db, target.ctx, ['t-000001']);
    await restoreBackup(target.db, validated, { confirmed: true, expectedStamp: await currentStamp(target.db), now: NOW });
    const before = await everything(target.db);
    expect(await code(undo(target.db, target.ctx, add.undo))).toBe('StaleSession');
    expect(await code(undo(target.db, target.ctx, del.undo))).toBe('StaleSession');
    expect(await code(addEntries(target.db, target.ctx, { createdAt: target.ctx.now.toISOString(), actionId: 'action-0004', date: TODAY, meal: 'lunch', items: [riceItem()] }))).toBe('StaleSession');
    expect(await code(updateSettings(target.db, target.ctx, 2, { calorieVisibility: true }))).toBe('StaleSession');
    expect(await everything(target.db)).toEqual(before);
  });

  it('refuses a file that did not pass validation', async () => {
    const { target } = await setup();
    const bad = validateBackup('{}', NOW);
    expect(await code(restoreBackup(target.db, bad, { confirmed: true, expectedStamp: await currentStamp(target.db), now: NOW }))).toBe('InvalidBackup');
  });
});

describe('backup validation', () => {
  async function file(): Promise<BackupFile> {
    const { db, ctx } = await freshDb();
    await populate(db, ctx);
    return JSON.parse((await generateBackup(db, NOW, 'test')).text) as BackupFile;
  }
  const errors = (f: unknown, now = NOW, schema?: SchemaDefinition) => {
    const r = validateBackup(typeof f === 'string' ? f : JSON.stringify(f), now, schema);
    return r.ok ? [] : r.errors;
  };

  it('rejects files that are not backups of this app, or from a newer version', async () => {
    const f = await file();
    expect(errors('not json')).toEqual(['The file is not a valid backup (it is not JSON).']);
    expect(errors([])).toEqual(['The file is not a backup from this app.']);
    expect(errors({ ...f, app: 'other' })).toEqual(['The file is not a backup from this app.']);
    expect(errors({ ...f, format: 3 })).toEqual(['This backup was made by a newer version of the app. Update the app first.']);
    expect(errors({ ...f, format: 0 })).toEqual(['The backup format is not recognised.']);
  });

  it('rejects unknown fields, wrong types, duplicate ids and bad numbers anywhere', async () => {
    const f = await file();
    const e0 = f.data.entries[0];
    expect(errors({ ...f, extra: 1 })).toContain('backup: unknown field "extra"');
    expect(errors({ ...f, data: { ...f.data, entries: [...f.data.entries, e0] } }).some((m) => m.includes('is used twice'))).toBe(true);
    expect(errors({ ...f, data: { ...f.data, entries: [{ ...e0, rev: 0 }] } }).some((m) => m.includes('rev'))).toBe(true);
    expect(errors({ ...f, data: { ...f.data, entries: [{ ...e0, meal: 'brunch' }] } }).some((m) => m.includes('meal'))).toBe(true);
    expect(errors({ ...f, data: { ...f.data, entries: [{ ...e0, secret: 'x' }] } }).some((m) => m.includes('unknown field "secret"'))).toBe(true);
    const negative = structuredClone(e0);
    (negative.snapshot.nutrients as Record<string, unknown>).protein = -1;
    expect(errors({ ...f, data: { ...f.data, entries: [negative] } }).some((m) => m.includes('nutrients.protein'))).toBe(true);
    const badAmount = structuredClone(e0);
    (badAmount.amount as { grams: number | null }).grams = 9;
    expect(errors({ ...f, data: { ...f.data, entries: [badAmount] } }).some((m) => m.includes('quantity × grams per unit'))).toBe(true);
    expect(errors({ ...f, data: { ...f.data, settings: undefined } }).length).toBeGreaterThan(0);
    expect(errors({ ...f, data: { ...f.data, goals: { ...f.data.goals, targets: { energy: { type: 'maximum', max: -5 } } } } }).length).toBeGreaterThan(0);
  });

  it('keeps null and 0 apart: both are accepted as they are, and contradictory or missing values are refused', async () => {
    const f = await file();
    const zero = f.data.entries.find((e) => e.foodKey === 'sr:100001')!;
    expect(zero.snapshot.nutrients.addedSugar).toBe(0);
    expect(errors(f)).toEqual([]);
    const withFiber = (fiber: unknown) => {
      const e = structuredClone(f.data.entries.find((x) => x.foodKey === 'fndds:200002')!);
      (e.snapshot.nutrients as Record<string, unknown>).fiber = fiber;
      return errors({ ...f, data: { ...f.data, entries: [e] } });
    };
    expect(withFiber(null)).toEqual([]);
    expect(withFiber(0)).toEqual([]);
    expect(withFiber([null, 0, 0]).some((m) => m.includes('nutrients.fiber'))).toBe(true); // unknown with nothing missing
    expect(withFiber([0, 0, 0]).some((m) => m.includes('nutrients.fiber'))).toBe(true); // which of the two forms?
    expect(withFiber('').some((m) => m.includes('nutrients.fiber'))).toBe(true);
    const noEnergy = structuredClone(zero);
    delete (noEnergy.snapshot.nutrients as Record<string, unknown>).energy;
    expect(errors({ ...f, data: { ...f.data, entries: [noEnergy] } })).toContain('entries[0].snapshot.nutrients: missing field "energy"');
  });

  it('accepts entries with or without a position (backups made before M6), and refuses a bad position', async () => {
    const f = await file();
    expect(f.data.entries.every((e) => typeof e.position === 'number')).toBe(true);
    const old = f.data.entries.map(({ position: _p, ...e }) => e);
    expect(errors({ ...f, data: { ...f.data, entries: old } })).toEqual([]);
    const e0 = f.data.entries[0];
    expect(errors({ ...f, data: { ...f.data, entries: [{ ...e0, position: -1 }] } }).some((m) => m.includes('position'))).toBe(true);
    expect(errors({ ...f, data: { ...f.data, entries: [{ ...e0, position: 1.5 }] } }).some((m) => m.includes('position'))).toBe(true);
  });

  it('accepts entries whose source item no longer exists', async () => {
    const f = await file();
    const orphan = f.data.entries.find((e) => e.foodKey === 'menu:gone-0001')!;
    expect(errors({ ...f, data: { ...f.data, entries: [orphan], menuItems: [] } })).toEqual([]);
  });

  it('refuses a recipe whose ingredient is a recipe or a meal (no nested recipes)', async () => {
    const f = await file();
    const rec = structuredClone(f.data.menuItems.find((m) => m.kind === 'recipe')!);
    if (rec.kind !== 'recipe') throw new Error('fixture');
    const inner = { ...structuredClone(rec), id: 'menu:rec-0002', name: 'Inner' };
    rec.data.ingredients[1].ref = 'menu:rec-0002';
    expect(errors({ ...f, data: { ...f.data, menuItems: [rec, inner] } })).toContain('menuItems.menu:rec-0001: a recipe ingredient must be a food, not a recipe or meal');
  });

  it('upgrades an older format in memory with the same functions as the database', async () => {
    const f = await file();
    const NEXT: SchemaDefinition = {
      version: 3,
      schema: { ...SCHEMA, 3: SCHEMA[2] },
      upgrades: { ...UPGRADES, 3: { settings: (r) => ({ ...r, categories: (r.categories as { name: string }[]).map((c) => ({ ...c, name: c.name.toUpperCase() })) }) } },
    };
    const r = validateBackup(JSON.stringify(f), NOW, NEXT);
    if (!r.ok) throw new Error(r.errors.join('\n'));
    expect(r.backup.format).toBe(3);
    expect(r.preview.format).toBe(2);
    expect(r.backup.data.settings.categories[0].name).toBe('BREAKFAST');
    expect(f.data.settings.categories[0].name).toBe('Breakfast'); // the parsed file is not changed
  });
});

describe('restore date exception (original calendar dates kept)', () => {
  async function withDate(date: string, exportedAt: string) {
    const { db, ctx } = await freshDb();
    await addEntries(db, ctx, { createdAt: ctx.now.toISOString(), actionId: 'action-0001', date: TODAY, meal: 'lunch', items: [riceItem()] });
    const f = JSON.parse((await generateBackup(db, NOW, 'test')).text) as BackupFile;
    f.exportedAt = exportedAt;
    f.data.entries[0].date = date;
    return f;
  }

  it('latestDateOnEarth is the date in UTC+14', () => {
    expect(latestDateOnEarth(new Date('2026-12-18T09:59:59Z'))).toBe('2026-12-18');
    expect(latestDateOnEarth(new Date('2026-12-18T10:00:00Z'))).toBe('2026-12-19');
  });

  it('accepts an entry made in UTC+14 that is "tomorrow" for a restoring device in UTC-12', async () => {
    // Logged in Kiribati (UTC+14) at 01:00 on 19 Dec = 11:00 UTC on 18 Dec; restored in Baker Island (UTC-12) at 23:30 local on 17 Dec.
    const f = await withDate('2026-12-19', '2026-12-18T11:00:00.000Z');
    const r = validateBackup(JSON.stringify(f), new Date('2026-12-18T11:30:00Z'));
    if (!r.ok) throw new Error(r.errors.join('\n'));
    expect(r.backup.data.entries[0].date).toBe('2026-12-19'); // never shifted
  });

  it('refuses an entry later than any date on Earth when the backup was made', async () => {
    const f = await withDate('2026-12-20', '2026-12-18T11:00:00.000Z');
    expect(errors2(f, new Date('2026-12-25T00:00:00Z'))).toEqual(['entries[0].date: 2026-12-20 is later than any date on Earth when the backup was made']);
  });

  it('accepts old history, including leap days and dates decades ago', async () => {
    for (const date of ['2024-02-29', '1999-12-31', '1970-01-01']) {
      expect(errors2(await withDate(date, NOW.toISOString()), NOW)).toEqual([]);
    }
  });

  it('uses the earlier of now and the export time, so a file "from the future" cannot add future days', async () => {
    const f = await withDate('2026-12-24', '2026-12-24T00:00:00.000Z'); // exportedAt after now
    expect(errors2(f, NOW).length).toBe(1);
  });

  function errors2(f: BackupFile, now: Date) {
    const r = validateBackup(JSON.stringify(f), now);
    return r.ok ? [] : r.errors;
  }
});

describe('delete all data', () => {
  it('needs confirmation, then clears all personal data and resets to first run in one transaction', async () => {
    const { db, ctx } = await freshDb();
    await populate(db, ctx);
    const add = await addEntries(db, ctx, { createdAt: ctx.now.toISOString(), actionId: 'action-0009', date: TODAY, meal: 'lunch', items: [riceItem()] });
    expect(await code(deleteAllData(db, { confirmed: false, expectedStamp: await currentStamp(db), now: NOW }))).toBe('NotConfirmed');
    expect(await db.entries.count()).toBe(5);

    const { epoch } = await deleteAllData(db, { confirmed: true, expectedStamp: await currentStamp(db), now: NOW });
    expect(epoch).not.toBe(ctx.epoch);
    expect(await db.entries.count()).toBe(0);
    expect(await db.menuItems.count()).toBe(0);
    expect(await getGoals(db)).toMatchObject({ goal: null, nutrients: [], targets: {} });
    expect(await getSettings(db)).toMatchObject({ calorieVisibility: true, onboardingComplete: false });
    expect(await db.meta.count()).toBe(1); // only the new state; action records are gone
    expect(await code(undo(db, ctx, add.undo))).toBe('StaleSession');
    // A retry of an old action from a screen opened before the deletion cannot bring data back.
    expect(await code(addEntries(db, ctx, { createdAt: ctx.now.toISOString(), actionId: 'action-0009', date: TODAY, meal: 'lunch', items: [riceItem()] }))).toBe('StaleSession');
  });

  it('refuses if data changed after the confirmation screen read it', async () => {
    const { db, ctx } = await freshDb();
    const stamp = await currentStamp(db);
    await addEntries(db, ctx, { createdAt: ctx.now.toISOString(), actionId: 'action-0001', date: TODAY, meal: 'lunch', items: [riceItem()] });
    expect(await code(deleteAllData(db, { confirmed: true, expectedStamp: stamp, now: NOW }))).toBe('StaleRestore');
    expect(await db.entries.count()).toBe(1);
  });

  it('a failure part-way keeps all data', async () => {
    const { db, ctx } = await freshDb();
    await populate(db, ctx);
    const before = await everything(db);
    db.settings.hook('creating', () => {
      throw new Error('disk error');
    });
    expect(await code(deleteAllData(db, { confirmed: true, expectedStamp: await currentStamp(db), now: NOW }))).toBe('WriteFailed');
    expect(await everything(db)).toEqual(before);
  });
});

describe('size limit', () => {
  it('refuses to generate a backup over the limit with a clear error, changing nothing and never truncating', async () => {
    const { db, ctx } = await freshDb();
    await populate(db, ctx);
    const before = await everything(db);
    const beforeState = await readState(db);
    const full = await generateBackup(db, NOW, 'test');
    let error: unknown;
    try {
      await generateBackup(db, NOW, 'test', full.bytes - 1); // the same data against a limit just below its size
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(StorageError);
    const e = error as StorageError;
    expect(e.code).toBe('BackupTooLarge');
    expect(e.message).toMatch(/^No backup was made: it would be \d+\.\d MB, and backups over \d+\.\d MB cannot be restored\. Your data is unchanged and still on this device\.$/);
    expect(e.details).toEqual([`size: ${full.bytes} bytes`, `limit: ${full.bytes - 1} bytes`]);
    expect(await everything(db)).toEqual(before);
    expect(await readState(db)).toEqual(beforeState);
    expect((await generateBackup(db, NOW, 'test', full.bytes)).text).toBe(full.text); // at the limit: whole file
  });

  it('refuses to read files over the limit', () => {
    const r = validateBackup(' '.repeat(BACKUP_SIZE_LIMIT_BYTES + 1), NOW);
    expect(r.ok).toBe(false);
  });
});
