// The Dexie database: five tables, schema versions and safe opening.
// Dexie 4 opens a database whose installed version is higher than the declared one without an error
// (verified in db.test.ts), so the app checks the stored format itself and refuses newer data.
import Dexie, { type EntityTable, type Table, type Transaction } from 'dexie';
import { StorageError, toStorageError } from './errors.ts';
import {
  defaultGoals,
  defaultSettings,
  FORMAT_VERSION,
  type EntryRecord,
  type GoalsRecord,
  type MenuItemRecord,
  type MetaRecord,
  type SettingsRecord,
  type StateMeta,
} from './records.ts';
import { upgradeEntry, upgradeGoals, upgradeMenuItem, upgradeSettings, type UpgradeContext } from './upgradeV1.ts';

export const DATABASE_NAME = 'nutrition-app';

/** Indexes per schema version. A new version is added for every change; old ones are never edited. */
const STORES_1 = {
  entries: 'id, actionId, date, [date+meal], [meal+date], [foodKey+createdAt], createdAt',
  menuItems: 'id, kind, [kind+status], updatedAt',
  goals: 'id',
  settings: 'id',
  meta: 'key',
};
/** Version 2 (app V2) changes records, not indexes. */
export const SCHEMA: Record<number, Record<string, string>> = { 1: STORES_1, 2: STORES_1 };

/**
 * Record upgrades from version n-1 to n, as pure functions shared by the database upgrade and by
 * restore of an older backup. Version 1 has none. Each function receives one record and returns it
 * changed; it must never drop data, and it throws on damaged data so the whole upgrade is refused. The
 * context holds the settings as they were before this version's upgrade.
 */
export interface RecordUpgrades {
  entries?: RecordUpgrade;
  menuItems?: RecordUpgrade;
  goals?: RecordUpgrade;
  settings?: RecordUpgrade;
}
export type RecordUpgrade = (r: Record<string, unknown>, context: UpgradeContext) => Record<string, unknown>;
export const UPGRADES: Record<number, RecordUpgrades> = {
  2: { entries: upgradeEntry, menuItems: upgradeMenuItem, goals: upgradeGoals, settings: upgradeSettings },
};

export interface SchemaDefinition {
  version: number;
  schema: Record<number, Record<string, string>>;
  upgrades: Record<number, RecordUpgrades>;
}
export const CURRENT_SCHEMA: SchemaDefinition = { version: FORMAT_VERSION, schema: SCHEMA, upgrades: UPGRADES };

export class NutritionDb extends Dexie {
  entries!: EntityTable<EntryRecord, 'id'>;
  menuItems!: EntityTable<MenuItemRecord, 'id'>;
  goals!: EntityTable<GoalsRecord, 'id'>;
  settings!: EntityTable<SettingsRecord, 'id'>;
  // A plain Table: Dexie's EntityTable insert type does not narrow the StateMeta | ActionMeta union.
  meta!: Table<MetaRecord, string>;
  readonly definition: SchemaDefinition;
  /** Set when an upgrade of existing data starts, so a failure while opening is reported as a failed upgrade. */
  upgradeStarted = false;

  constructor(name: string, definition: SchemaDefinition = CURRENT_SCHEMA, indexedDB?: IDBFactory, IDBKeyRange?: typeof globalThis.IDBKeyRange) {
    super(name, indexedDB ? { indexedDB, IDBKeyRange } : undefined);
    this.definition = definition;
    for (let v = 1; v <= definition.version; v++) {
      const stores = definition.schema[v];
      if (!stores) throw new Error(`Schema version ${v} is not defined`);
      const upgrade = definition.upgrades[v];
      const declared = this.version(v).stores(stores);
      if (v > 1)
        declared.upgrade((tx) => {
          this.upgradeStarted = true;
          return runUpgrade(tx, v, upgrade);
        });
    }
  }
}

async function runUpgrade(tx: Transaction, version: number, upgrade: RecordUpgrades | undefined) {
  const context: UpgradeContext = { settings: (await tx.table('settings').get('current')) as Record<string, unknown> | undefined };
  for (const table of ['entries', 'menuItems', 'goals', 'settings'] as const) {
    const fn = upgrade?.[table];
    if (fn) await tx.table(table).toCollection().modify((r: Record<string, unknown>, ref: { value: Record<string, unknown> }) => {
      ref.value = fn(r, context);
    });
  }
  const state = (await tx.table('meta').get('state')) as StateMeta | undefined;
  if (state) await tx.table('meta').put({ ...state, format: version });
}

export interface OpenOptions {
  name?: string;
  now?: Date;
  definition?: SchemaDefinition;
  /** Called when a newer version of the app opens the database in another tab; this connection is closed first. */
  onVersionChange?: () => void;
  indexedDB?: IDBFactory;
  IDBKeyRange?: typeof globalThis.IDBKeyRange;
}

/**
 * Opens the database, creates the default records on first use, and refuses data saved by a newer
 * format. On a version change from another tab the connection closes so the upgrade is not blocked.
 */
export async function openDatabase(options: OpenOptions = {}): Promise<NutritionDb> {
  const now = options.now ?? new Date();
  const db = new NutritionDb(options.name ?? DATABASE_NAME, options.definition, options.indexedDB, options.IDBKeyRange);
  db.on('versionchange', () => {
    db.close();
    options.onVersionChange?.();
    return false;
  });
  db.on('blocked', () => undefined);
  try {
    await db.open();
  } catch (e) {
    db.close();
    const names = JSON.stringify(e, Object.getOwnPropertyNames(e as object));
    if (/VersionError/.test(names)) throw new StorageError('VersionTooNew', 'This data was saved by a newer version of the app. Please update the app.', [], { cause: e });
    // Dexie rethrows the upgrade function's own error; IndexedDB aborts the version change, so the old data and version stay.
    if (db.upgradeStarted || /UpgradeError/.test(names)) throw new StorageError('UpgradeFailed', 'The data could not be upgraded. Nothing was changed.', [], { cause: e });
    throw toStorageError(e, 'Opening storage');
  }
  // Dexie 4 opens a higher installed version silently: check it ourselves.
  const installed = Math.round(db.backendDB().version / 10);
  if (installed > db.definition.version) {
    db.close();
    throw new StorageError('VersionTooNew', 'This data was saved by a newer version of the app. Please update the app.');
  }
  try {
    await db.transaction('rw', [db.meta, db.goals, db.settings], async () => {
      const state = (await db.meta.get('state')) as StateMeta | undefined;
      if (state && state.format > db.definition.version) {
        throw new StorageError('VersionTooNew', 'This data was saved by a newer version of the app. Please update the app.');
      }
      if (!state) await db.meta.put(newState(now, db.definition.version));
      if (!(await db.goals.get('current'))) await db.goals.put(defaultGoals(now));
      if (!(await db.settings.get('current'))) await db.settings.put(defaultSettings(now));
    });
  } catch (e) {
    db.close();
    throw toStorageError(e, 'Opening storage');
  }
  return db;
}

export function newState(now: Date, format: number = FORMAT_VERSION, epoch: string = crypto.randomUUID()): StateMeta {
  return { key: 'state', format, epoch, changeCounter: 0, createdAt: now.toISOString(), lastBackupSavedAt: null, actionsPrunedBefore: null };
}

/** The current state: the session epoch and change counter that writes and restores check. */
export async function readState(db: NutritionDb): Promise<StateMeta> {
  const state = (await db.meta.get('state')) as StateMeta | undefined;
  if (!state) throw new StorageError('NotFound', 'Storage state is missing');
  return state;
}

export interface WriteContext {
  /** The epoch this session read (from `readState`). Writes from before a restore or delete all are refused. */
  epoch: string;
  now: Date;
}

export type DbTable = NutritionDb['entries'] | NutritionDb['menuItems'] | NutritionDb['goals'] | NutritionDb['settings'] | NutritionDb['meta'];

/**
 * Runs a write in one read-write transaction that also checks the session epoch and raises the change
 * counter. Success is reported only after the transaction commits; any failure rolls everything back.
 */
export async function writeTransaction<T>(db: NutritionDb, ctx: WriteContext, operation: string, tables: DbTable[], fn: () => Promise<T>): Promise<T> {
  try {
    return await db.transaction('rw', [...tables, db.meta], async () => {
      const state = await readState(db);
      if (state.epoch !== ctx.epoch) {
        throw new StorageError('StaleSession', 'Your data was restored or deleted since this screen was opened. Nothing was changed.');
      }
      const result = await fn();
      await db.meta.put({ ...state, changeCounter: state.changeCounter + 1 } as StateMeta);
      return result;
    });
  } catch (e) {
    throw toStorageError(e, operation);
  }
}
