// The data every screen shares: the open database, the person's goals and settings (live), today's
// date and a write context. No state library: React context plus live IndexedDB reads.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { localDateKey } from '../nutrition/index.ts';
import {
  openDatabase,
  pruneActions,
  StorageError,
  type GoalsRecord,
  type NutritionDb,
  type SettingsRecord,
  type StateMeta,
  type WriteContext,
} from '../storage/index.ts';
import { useLiveQuery } from './useLiveQuery.ts';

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

export type OpenState = { status: 'opening' } | { status: 'open'; db: NutritionDb } | { status: 'failed'; error: StorageError } | { status: 'reload' };

/** Opens the database once. A newer version opened in another tab asks for a reload. */
export function useOpenDatabase(name: string, now: () => Date): OpenState {
  const [state, setState] = useState<OpenState>({ status: 'opening' });
  useEffect(() => {
    let cancelled = false;
    let opened: NutritionDb | undefined;
    openDatabase({ name, now: now(), onVersionChange: () => !cancelled && setState({ status: 'reload' }) })
      .then(async (db) => {
        opened = db;
        if (cancelled) return db.close();
        await pruneActions(db, now()).catch(() => 0);
        setState({ status: 'open', db });
      })
      .catch((e: unknown) => {
        if (!cancelled) setState({ status: 'failed', error: e instanceof StorageError ? e : new StorageError('Unavailable', 'On-device storage is not available.') });
      });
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
