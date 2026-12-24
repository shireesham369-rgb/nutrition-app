// JSON backup and restore, and delete all data (approved restore decision and Milestone 3 refinements).
// Export validates its own output, so the app never produces a backup it cannot restore. Restore accepts
// only a validated file, an explicit confirmation and the data stamp from the preview or safety backup.
import { isValidDateKey } from '../nutrition/dates.ts';
import { CURRENT_SCHEMA, newState, readState, type NutritionDb, type SchemaDefinition } from './db.ts';
import { StorageError, toStorageError } from './errors.ts';
import {
  defaultGoals,
  defaultSettings,
  Problems,
  validateEntry,
  validateGoals,
  validateMenuItem,
  validateSettings,
  type EntryRecord,
  type GoalsRecord,
  type MenuItemRecord,
  type SettingsRecord,
  type StateMeta,
} from './records.ts';

export const BACKUP_APP = 'nutrition-app';
/** Provisional limit (approved 18 Dec): files above it are refused before they are read. */
export const BACKUP_SIZE_LIMIT_BYTES = 50 * 1024 * 1024;

export interface BackupFile {
  app: typeof BACKUP_APP;
  format: number;
  exportedAt: string;
  appVersion: string;
  data: {
    entries: EntryRecord[];
    menuItems: MenuItemRecord[];
    goals: GoalsRecord;
    settings: SettingsRecord;
  };
}

/** Identifies the data a backup or preview was made from. A restore is refused if the data changed since. */
export interface DataStamp {
  epoch: string;
  changeCounter: number;
}

export interface GeneratedBackup {
  text: string;
  bytes: number;
  fileName: string;
  stamp: DataStamp;
  counts: Counts;
}

export interface Counts {
  entries: number;
  menuItems: number;
  customFoods: number;
  recipes: number;
  meals: number;
}

export const countsOf = (d: Pick<BackupFile['data'], 'entries' | 'menuItems'>): Counts => ({
  entries: d.entries.length,
  menuItems: d.menuItems.length,
  customFoods: d.menuItems.filter((m) => m.kind === 'custom-food').length,
  recipes: d.menuItems.filter((m) => m.kind === 'recipe').length,
  meals: d.menuItems.filter((m) => m.kind === 'meal').length,
});

/**
 * Generates a backup of all personal data, read in one transaction. Generating is not saving: the
 * screen saves the file, and only `markBackupSaved` records a save the browser confirmed.
 */
export async function generateBackup(db: NutritionDb, now: Date, appVersion: string, limitBytes: number = BACKUP_SIZE_LIMIT_BYTES): Promise<GeneratedBackup> {
  let file: BackupFile;
  let state: StateMeta;
  try {
    ({ file, state } = await db.transaction('r', [db.entries, db.menuItems, db.goals, db.settings, db.meta], async () => {
      const s = await readState(db);
      const goals = await db.goals.get('current');
      const settings = await db.settings.get('current');
      if (!goals || !settings) throw new StorageError('NotFound', 'Goals or settings are missing');
      const entries = (await db.entries.toArray()).sort((a, b) => (a.id < b.id ? -1 : 1));
      const menuItems = (await db.menuItems.toArray()).sort((a, b) => (a.id < b.id ? -1 : 1));
      return {
        state: s,
        file: { app: BACKUP_APP, format: s.format, exportedAt: now.toISOString(), appVersion, data: { entries, menuItems, goals, settings } } as BackupFile,
      };
    }));
  } catch (e) {
    throw toStorageError(e, 'Making the backup');
  }
  const text = JSON.stringify(file);
  const bytes = new TextEncoder().encode(text).length;
  // Never hand out a backup the app could not restore, and never shorten one to fit: refuse it whole.
  // Generating only reads, so nothing is changed or deleted. `details` carries the sizes for the screen.
  if (bytes > limitBytes) {
    const mb = (n: number) => (n / 1048576).toFixed(1);
    throw new StorageError(
      'BackupTooLarge',
      `No backup was made: it would be ${mb(bytes)} MB, and backups over ${mb(limitBytes)} MB cannot be restored. ` +
        'Your data is unchanged and still on this device.',
      [`size: ${bytes} bytes`, `limit: ${limitBytes} bytes`],
    );
  }
  const check = validateBackup(text, now);
  if (!check.ok) throw new StorageError('InvalidBackup', 'The stored data did not pass the backup checks, so no backup was made.', check.errors);
  return {
    text,
    bytes,
    fileName: `nutrition-backup-${now.toISOString().slice(0, 10)}.json`,
    stamp: { epoch: state.epoch, changeCounter: state.changeCounter },
    counts: countsOf(file.data),
  };
}

/** Records that the browser confirmed the backup file was saved. It does not count as a data change. */
export async function markBackupSaved(db: NutritionDb, savedAt: Date): Promise<void> {
  await db.transaction('rw', db.meta, async () => {
    const s = await readState(db);
    await db.meta.put({ ...s, lastBackupSavedAt: savedAt.toISOString() } as StateMeta);
  });
}

export interface BackupPreview {
  format: number;
  exportedAt: string;
  appVersion: string;
  counts: Counts;
  /** First and last entry dates, or null when there are no entries. */
  dateRange: { from: string; to: string } | null;
  warnings: string[];
}

export type ValidatedBackup = { ok: true; backup: BackupFile; preview: BackupPreview } | { ok: false; errors: string[] };

/**
 * The latest calendar date anywhere on Earth at a moment (UTC+14). An entry logged legitimately on a
 * device in any time zone can never be later than this. It is the restore exception to the logging
 * rule "today or earlier on this device"; original dates are kept, never shifted.
 */
export function latestDateOnEarth(moment: Date): string {
  return new Date(moment.getTime() + 14 * 3_600_000).toISOString().slice(0, 10);
}

/**
 * Checks a backup file completely without writing anything: size, JSON, app, format, every record and
 * field, unique ids, numbers, null-versus-zero consistency, dates and references. Older formats are
 * upgraded in memory by the same functions the database uses. Any error rejects the whole file.
 */
export function validateBackup(text: string, now: Date, schema: SchemaDefinition = CURRENT_SCHEMA): ValidatedBackup {
  if (typeof text !== 'string') return { ok: false, errors: ['The file could not be read as text.'] };
  if (text.length > BACKUP_SIZE_LIMIT_BYTES || new TextEncoder().encode(text).length > BACKUP_SIZE_LIMIT_BYTES) {
    return { ok: false, errors: [`The file is larger than ${BACKUP_SIZE_LIMIT_BYTES / 1048576} MB.`] };
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, errors: ['The file is not a valid backup (it is not JSON).'] };
  }
  return validateBackupData(raw, now, schema);
}

/** The same checks on a parsed backup, without the file size limit (used to check data too large for a file). */
export function validateBackupData(raw: unknown, now: Date, schema: SchemaDefinition = CURRENT_SCHEMA): ValidatedBackup {
  const p = new Problems();
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return { ok: false, errors: ['The file is not a backup from this app.'] };
  const f = raw as Record<string, unknown>;
  if (f.app !== BACKUP_APP) return { ok: false, errors: ['The file is not a backup from this app.'] };
  if (!Number.isSafeInteger(f.format) || (f.format as number) < 1) return { ok: false, errors: ['The backup format is not recognised.'] };
  if ((f.format as number) > schema.version) return { ok: false, errors: ['This backup was made by a newer version of the app. Update the app first.'] };
  for (const k of Object.keys(f)) if (!['app', 'format', 'exportedAt', 'appVersion', 'data'].includes(k)) p.add('backup', `unknown field "${k}"`);
  if (typeof f.exportedAt !== 'string' || Number.isNaN(Date.parse(f.exportedAt)) || !f.exportedAt.endsWith('Z')) p.add('backup.exportedAt', 'must be an ISO timestamp in UTC');
  if (typeof f.appVersion !== 'string' || !f.appVersion) p.add('backup.appVersion', 'is required');
  const d = f.data as Record<string, unknown> | undefined;
  if (typeof d !== 'object' || d === null || Array.isArray(d)) return { ok: false, errors: [...p.list, 'backup.data: must be an object'] };
  for (const k of Object.keys(d)) if (!['entries', 'menuItems', 'goals', 'settings'].includes(k)) p.add('backup.data', `unknown field "${k}"`);
  if (!Array.isArray(d.entries)) p.add('backup.data.entries', 'must be a list');
  if (!Array.isArray(d.menuItems)) p.add('backup.data.menuItems', 'must be a list');
  if (!p.ok) return { ok: false, errors: p.list };

  // Upgrade older formats in memory with the same record functions the database upgrade uses.
  let entries = d.entries as Record<string, unknown>[];
  let menuItems = d.menuItems as Record<string, unknown>[];
  let goals = d.goals as Record<string, unknown>;
  let settings = d.settings as Record<string, unknown>;
  for (let v = (f.format as number) + 1; v <= schema.version; v++) {
    const up = schema.upgrades[v];
    if (!up) continue;
    try {
      const context = { settings: structuredClone(settings) };
      if (up.entries) entries = entries.map((r) => up.entries!(structuredClone(r), context));
      if (up.menuItems) menuItems = menuItems.map((r) => up.menuItems!(structuredClone(r), context));
      if (up.goals) goals = up.goals(structuredClone(goals), context);
      if (up.settings) settings = up.settings(structuredClone(settings), context);
    } catch (e) {
      return { ok: false, errors: [`The backup could not be upgraded: ${(e as Error).message}`] };
    }
  }

  const latest = [latestDateOnEarth(now), typeof f.exportedAt === 'string' ? latestDateOnEarth(new Date(f.exportedAt)) : latestDateOnEarth(now)].sort()[0];
  const ids = new Set<string>();
  entries.forEach((e, i) => {
    validateEntry(e, `entries[${i}]`, p);
    const idv = (e as { id?: unknown })?.id;
    if (typeof idv === 'string') {
      if (ids.has(idv)) p.add(`entries[${i}].id`, 'is used twice');
      ids.add(idv);
    }
    const date = (e as { date?: unknown })?.date;
    if (isValidDateKey(date) && date > latest) p.add(`entries[${i}].date`, `${date} is later than any date on Earth when the backup was made`);
  });
  const menuIds = new Set<string>();
  menuItems.forEach((m, i) => {
    validateMenuItem(m, `menuItems[${i}]`, p);
    const idv = (m as { id?: unknown })?.id;
    if (typeof idv === 'string') {
      if (menuIds.has(idv)) p.add(`menuItems[${i}].id`, 'is used twice');
      menuIds.add(idv);
    }
  });
  validateGoals(goals, 'goals', p);
  validateSettings(settings, 'settings', p);
  if (!p.ok) return { ok: false, errors: p.list };

  const backup: BackupFile = {
    app: BACKUP_APP,
    format: schema.version,
    exportedAt: f.exportedAt as string,
    appVersion: f.appVersion as string,
    data: { entries: entries as unknown as EntryRecord[], menuItems: menuItems as unknown as MenuItemRecord[], goals: goals as unknown as GoalsRecord, settings: settings as unknown as SettingsRecord },
  };

  // A deleted category stays in the list as a marker, so an entry or tag with an unlisted one would never be shown.
  const categoryIds = new Set(backup.data.settings.categories.map((c) => c.id));
  backup.data.entries.forEach((e, i) => {
    if (!categoryIds.has(e.meal)) p.add(`entries[${i}].meal`, 'is not one of the meal categories in this backup');
  });
  backup.data.menuItems.forEach((m, i) => {
    if (m.kind === 'meal' && m.data.tags.some((t) => !categoryIds.has(t))) p.add(`menuItems[${i}].data.tags`, 'uses a meal category that is not in this backup');
  });
  if (!p.ok) return { ok: false, errors: p.list };

  // References: entries never need their source (snapshots are self-contained). Recipes and meals that
  // point to a saved item missing from the file are kept as they are and listed as warnings.
  const warnings: string[] = [];
  for (const m of backup.data.menuItems) {
    const refs = m.kind === 'recipe' ? m.data.ingredients.map((i) => i.ref) : m.kind === 'meal' ? m.data.items.map((i) => i.ref) : [];
    for (const r of refs) {
      if (r && r.startsWith('menu:') && !menuIds.has(r)) warnings.push(`“${m.name}” uses a saved item that is not in this backup; it will show as missing data.`);
      if (r && m.kind === 'recipe' && r.startsWith('menu:')) {
        const target = backup.data.menuItems.find((x) => x.id === r);
        if (target && target.kind !== 'custom-food') p.add(`menuItems.${m.id}`, 'a recipe ingredient must be a food, not a recipe or meal');
      }
    }
  }
  if (!p.ok) return { ok: false, errors: p.list };
  const dates = backup.data.entries.map((e) => e.date).sort();
  return {
    ok: true,
    backup,
    preview: {
      format: f.format as number,
      exportedAt: backup.exportedAt,
      appVersion: backup.appVersion,
      counts: countsOf(backup.data),
      dateRange: dates.length ? { from: dates[0], to: dates[dates.length - 1] } : null,
      warnings: [...new Set(warnings)],
    },
  };
}

/** The stamp of the current data, for a restore preview or a delete-all confirmation. */
export async function currentStamp(db: NutritionDb): Promise<DataStamp> {
  const s = await readState(db);
  return { epoch: s.epoch, changeCounter: s.changeCounter };
}

/**
 * Replaces all personal data with a validated backup in one transaction. Refused without explicit
 * confirmation, or if any data changed since `expectedStamp` was taken (at preview or safety backup).
 * On any failure the transaction rolls back and the original data is untouched. A new epoch makes
 * earlier Undo actions and pending writes stale. Returns the new epoch.
 */
export async function restoreBackup(db: NutritionDb, validated: ValidatedBackup, options: { confirmed: boolean; expectedStamp: DataStamp; now: Date }): Promise<{ epoch: string }> {
  if (!options.confirmed) throw new StorageError('NotConfirmed', 'Restore needs your confirmation.');
  if (!validated.ok) throw new StorageError('InvalidBackup', 'The backup did not pass its checks. Nothing was changed.', validated.errors);
  const { data } = validated.backup;
  const state = newState(options.now, db.definition.version);
  try {
    await db.transaction('rw', [db.entries, db.menuItems, db.goals, db.settings, db.meta], async () => {
      const current = await readState(db);
      if (current.epoch !== options.expectedStamp.epoch || current.changeCounter !== options.expectedStamp.changeCounter) {
        throw new StorageError('StaleRestore', 'Your data changed after the preview or backup. Check the preview again before restoring.');
      }
      await Promise.all([db.entries.clear(), db.menuItems.clear(), db.goals.clear(), db.settings.clear(), db.meta.clear()]);
      await db.entries.bulkAdd(data.entries);
      await db.menuItems.bulkAdd(data.menuItems);
      await db.goals.add(data.goals);
      await db.settings.add(data.settings);
      await db.meta.add(state);
    });
  } catch (e) {
    throw toStorageError(e, 'Restoring the backup');
  }
  return { epoch: state.epoch };
}

/**
 * Deletes all personal data and resets the app to its first-run state (default goals with no targets,
 * default settings, onboarding not done). The bundled food database is not touched. One transaction;
 * refused without confirmation or if data changed since the confirmation screen read `expectedStamp`.
 */
export async function deleteAllData(db: NutritionDb, options: { confirmed: boolean; expectedStamp: DataStamp; now: Date }): Promise<{ epoch: string }> {
  if (!options.confirmed) throw new StorageError('NotConfirmed', 'Deleting all data needs your confirmation.');
  const state = newState(options.now, db.definition.version);
  try {
    await db.transaction('rw', [db.entries, db.menuItems, db.goals, db.settings, db.meta], async () => {
      const current = await readState(db);
      if (current.epoch !== options.expectedStamp.epoch || current.changeCounter !== options.expectedStamp.changeCounter) {
        throw new StorageError('StaleRestore', 'Your data changed after you opened this screen. Nothing was deleted.');
      }
      await Promise.all([db.entries.clear(), db.menuItems.clear(), db.goals.clear(), db.settings.clear(), db.meta.clear()]);
      await db.goals.add(defaultGoals(options.now));
      await db.settings.add(defaultSettings(options.now));
      await db.meta.add(state);
    });
  } catch (e) {
    throw toStorageError(e, 'Deleting all data');
  }
  return { epoch: state.epoch };
}

