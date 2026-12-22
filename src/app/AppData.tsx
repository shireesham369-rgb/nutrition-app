// The data every screen shares: the open database, the person's goals and settings (live), today's
// date and a write context. No state library: React context plus live IndexedDB reads.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { localDateKey } from '../nutrition/index.ts';
import {
  checkUpgrade,
  markBackupSaved,
  olderDataStamp,
  openDatabase,
  pruneActions,
  StorageError,
  type GoalsRecord,
  type NutritionDb,
  type SettingsRecord,
  type StateMeta,
  type UpgradeReady,
  type UpgradeUnsafe,
  type WriteContext,
} from '../storage/index.ts';
import { useLiveQuery } from './useLiveQuery.ts';
import { APP_VERSION } from './version.ts';

export interface AppData {
  db: NutritionDb;
  goals: GoalsRecord;
  settings: SettingsRecord;
  /** Calorie visibility (Profile). Off hides calories in every view; the data is still stored. */
  showCalories: boolean;
  /** Today's local date, kept current across midnight. */
  today: string;
  /** The write context for a write about to start: the current data epoch and the time now. */
  writeContext: () => WriteContext;
  /** The clock, replaceable in tests. */
  now: () => Date;
  /** The current data epoch; a restore or Delete all (in any tab) changes it. */
  epoch?: string;
}

const Context = createContext<AppData | null>(null);

export function useAppData(): AppData {
  const v = useContext(Context);
  if (!v) throw new Error('useAppData needs <AppDataProvider>');
  return v;
}

/** Data from V1 is waiting to be upgraded. Nothing has been changed yet; `update` starts it. */
export interface WaitingUpgrade {
  check: UpgradeReady;
  /** True when the data changed (in another tab) after an earlier check, so a backup made before is out of date. */
  changed: boolean;
  /** Upgrades and opens the data. `savedAt`: when the browser confirmed that the backup was saved. */
  update: (savedAt: Date | null) => Promise<void>;
}

export type OpenState =
  | { status: 'opening' }
  | { status: 'backup-first'; upgrade: WaitingUpgrade }
  /** V1 data that cannot be upgraded without changing it. It stays as it is; the person can save a copy. */
  | { status: 'damaged'; check: UpgradeUnsafe }
  | { status: 'open'; db: NutritionDb }
  | { status: 'failed'; error: StorageError }
  | { status: 'reload' };

/**
 * Opens the database once. Data saved by V1 is checked first and upgraded only after the person was offered
 * a backup. A newer version opened in another tab asks for a reload.
 */
export function useOpenDatabase(name: string, now: () => Date): OpenState {
  const [state, setState] = useState<OpenState>({ status: 'opening' });
  useEffect(() => {
    let cancelled = false;
    let opened: NutritionDb | undefined;
    const open = async (savedAt: Date | null) => {
      const db = await openDatabase({ name, now: now(), onVersionChange: () => !cancelled && setState({ status: 'reload' }) });
      opened = db;
      if (cancelled) return db.close();
      if (savedAt) await markBackupSaved(db, savedAt).catch(() => undefined);
      await pruneActions(db, now()).catch(() => 0);
      setState({ status: 'open', db });
    };
    const failed = (e: unknown) => {
      if (!cancelled) setState({ status: 'failed', error: e instanceof StorageError ? e : new StorageError('Unavailable', 'On-device storage is not available.') });
    };
    const check = async (changed: boolean) => {
      const result = await checkUpgrade({ name, now: now(), appVersion: APP_VERSION });
      if (cancelled) return;
      if (result.status === 'not-needed') return open(null);
      if (result.status === 'unsafe') return setState({ status: 'damaged', check: result });
      const { stamp } = result;
      const update = async (savedAt: Date | null) => {
        try {
          // Another tab may still run V1. If it changed anything since the check, check and offer a backup again.
          const current = await olderDataStamp({ name });
          if (current && (current.epoch !== stamp.epoch || current.changeCounter !== stamp.changeCounter)) return await check(true);
          await open(savedAt);
        } catch (e) {
          failed(e);
        }
      };
      setState({ status: 'backup-first', upgrade: { check: result, changed, update } });
    };
    check(false).catch(failed);
    return () => {
      cancelled = true;
      opened?.close();
    };
    // Opened once per name.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name]);
  return state;
}

function useToday(now: () => Date): string {
  const [today, setToday] = useState(() => localDateKey(now()));
  useEffect(() => {
    const check = () => setToday(localDateKey(now()));
    const timer = setInterval(check, 60_000);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, [now]);
  return today;
}

/** Provides AppData for an open database; children render once goals and settings are read. */
export function AppDataProvider({ db, now, children, fallback }: { db: NutritionDb; now: () => Date; children: ReactNode; fallback: ReactNode }) {
  const today = useToday(now);
  const profile = useLiveQuery(
    async () => {
      const [goals, settings, state] = await Promise.all([db.goals.get('current'), db.settings.get('current'), db.meta.get('state') as Promise<StateMeta | undefined>]);
      return { goals, settings, epoch: state?.epoch };
    },
    [db],
  );
  const writeContext = useCallback((): WriteContext => {
    if (profile.status !== 'ready' || !profile.value.epoch) throw new StorageError('Unavailable', 'Storage is not ready yet.');
    return { epoch: profile.value.epoch, now: now() };
  }, [profile, now]);

  const value = useMemo<AppData | null>(() => {
    if (profile.status !== 'ready') return null;
    const { goals, settings } = profile.value;
    if (!goals || !settings) return null;
    return { db, goals, settings, showCalories: settings.calorieVisibility, today, writeContext, now, epoch: profile.value.epoch };
  }, [profile, db, today, writeContext, now]);

  if (profile.status === 'error') throw profile.error;
  if (!value) return <>{fallback}</>;
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

/** For component tests: provide fixed data without opening storage. */
export function TestAppData({ value, children }: { value: AppData; children: ReactNode }) {
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
