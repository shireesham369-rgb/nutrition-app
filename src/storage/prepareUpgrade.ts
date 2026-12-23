// Before existing V1 data is upgraded: read it without changing it, make a backup file of it as it is,
// and prove on a copy in memory that the backup restores and that the upgrade loses nothing. The upgrade
// itself happens later, in `openDatabase`, and only when this check passed.
import Dexie from 'dexie';
import { BACKUP_APP, BACKUP_SIZE_LIMIT_BYTES, countsOf, validateBackup, validateBackupData, type BackupFile, type Counts, type DataStamp } from './backup.ts';
import { DATABASE_NAME, type OpenOptions } from './db.ts';
import { toStorageError } from './errors.ts';
import { FORMAT_VERSION, type StateMeta } from './records.ts';
import { upgradeDifferences, type PersonalRecords } from './upgradeV1.ts';

export interface UpgradeReady {
  status: 'ready';
  counts: Counts;
  dateRange: { from: string; to: string } | null;
  /**
   * The backup of the data as V1 saved it. Not available when no restorable file can be made: the data is over
   * the size limit, or an entry is dated later than today because the device clock was wrong. Neither stops
   * the upgrade itself, which keeps every record.
   */
  backup: { text: string; bytes: number; fileName: string } | { unavailable: 'too-large' | 'future-dates' };
  stamp: DataStamp;
}
export type UpgradeCheck =
  /** Nothing to upgrade, or nothing personal in it: open the database as usual. */
  | { status: 'not-needed' }
  | UpgradeReady
  /** The upgrade would fail or change something: it must not run. */
  | UpgradeUnsafe;

export interface UpgradeUnsafe {
  status: 'unsafe';
  problems: string[];
  counts: { entries: number; menuItems: number };
  /** Everything as V1 saved it, damage included. Not a backup that restores until the damage is repaired. */
  copy: { text: string; bytes: number; fileName: string };
}

type Options = Pick<OpenOptions, 'name' | 'indexedDB' | 'IDBKeyRange'>;

/**
 * Opens the database at whatever version is installed, so nothing is upgraded, and reads from it.
 * Returns null when there is no database or it is not older than this app's format.
 */
async function readOlder<T>(options: Options, read: (db: Dexie, state: StateMeta) => Promise<T>): Promise<T | null> {
  const name = options.name ?? DATABASE_NAME;
  const db = new Dexie(name, options.indexedDB ? { indexedDB: options.indexedDB, IDBKeyRange: options.IDBKeyRange } : undefined);
  try {
    await db.open();
    if (db.verno >= FORMAT_VERSION) return null;
    const state = (await db.table('meta').get('state')) as StateMeta | undefined;
    return state ? await read(db, state) : null;
  } catch (e) {
    if ((e as Error)?.name === Dexie.errnames.NoSuchDatabase) return null;
    throw toStorageError(e, 'Checking your data');
  } finally {
    db.close();
  }
}

/** The stamp of data still waiting for its upgrade, or null when it is no longer waiting. */
export async function olderDataStamp(options: Options): Promise<DataStamp | null> {
  return readOlder(options, async (_, s) => ({ epoch: s.epoch, changeCounter: s.changeCounter }));
}

export async function checkUpgrade(options: Options & { now: Date; appVersion: string; limitBytes?: number }): Promise<UpgradeCheck> {
  const read = await readOlder(options, (db, state) =>
    db.transaction('r', ['entries', 'menuItems', 'goals', 'settings'], async () => {
      const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : 1);
      const data = {
        entries: ((await db.table('entries').toArray()) as { id: string }[]).sort(byId),
        menuItems: ((await db.table('menuItems').toArray()) as { id: string }[]).sort(byId),
        goals: await db.table('goals').get('current'),
        settings: await db.table('settings').get('current'),
      };
      return { data, state };
    }),
  );
  if (!read) return { status: 'not-needed' };
  const { data, state } = read;
  const onboarded = (data.settings as { onboardingComplete?: unknown } | undefined)?.onboardingComplete === true;
  if (data.entries.length === 0 && data.menuItems.length === 0 && !onboarded) return { status: 'not-needed' };

  const file = { app: BACKUP_APP, format: state.format, exportedAt: options.now.toISOString(), appVersion: options.appVersion, data };
  const text = JSON.stringify(file);
  const bytes = new TextEncoder().encode(text).length;
  const day = options.now.toISOString().slice(0, 10);
  const unsafe = (problems: string[]): UpgradeUnsafe => ({
    status: 'unsafe',
    problems,
    counts: { entries: data.entries.length, menuItems: data.menuItems.length },
    copy: { text, bytes, fileName: `nutrition-data-copy-${day}.json` },
  });
  const fits = bytes <= (options.limitBytes ?? BACKUP_SIZE_LIMIT_BYTES);
  // Check the very text that would be saved, as a restore would read it.
  let checked = fits ? validateBackup(text, options.now) : validateBackupData(file, options.now);
  let unavailable: 'too-large' | 'future-dates' | null = fits ? null : 'too-large';
  if (!checked.ok) {
    // Only the date rule depends on the clock: check the records again as if every logged date had arrived.
    const lastDate = data.entries.map((e) => String((e as { date?: unknown }).date)).sort().at(-1);
    const later = lastDate ? new Date(`${lastDate}T12:00:00.000Z`) : options.now;
    if (!Number.isNaN(later.getTime()) && later > options.now) {
      checked = validateBackupData({ ...file, exportedAt: later.toISOString() }, later);
      unavailable ??= 'future-dates';
    }
  }
  if (!checked.ok) return unsafe(checked.errors);
  const problems = upgradeDifferences(data as PersonalRecords, checked.backup.data);
  if (problems.length) return unsafe(problems);
  return {
    status: 'ready',
    counts: countsOf(data as unknown as BackupFile['data']),
    dateRange: checked.preview.dateRange,
    backup: unavailable ? { unavailable } : { text, bytes, fileName: `nutrition-backup-before-update-${day}.json` },
    stamp: { epoch: state.epoch, changeCounter: state.changeCounter },
  };
}
