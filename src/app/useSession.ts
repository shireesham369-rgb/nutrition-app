// React side of logging sessions: open search from a screen, read and keep the session in the URL,
// count what it added from storage, and return to the origin (M6 plan 3.1 and 3.2, decision 4).
import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { useLocation, useNavigate, type Location } from 'react-router';
import type { EntryRecord, MealSlot } from '../storage/index.ts';
import { useAppData } from './AppData.tsx';
import { query, useQueryParam } from './params.ts';
import { lastDestination, readSession, rememberOrigin, resetForEpoch, sessionForOrigin, startSession, subscribeSessions, type LoggingSession, type OriginKind, type SessionOrigin } from './session.ts';
import { useLiveQuery } from './useLiveQuery.ts';

const here = (location: Location) => `${location.pathname}${location.search}`;

/** Opens food search from a screen, remembering that screen (with its scroll and the opener) as the origin. */
export function useOpenSearch(kind: OriginKind) {
  const navigate = useNavigate();
  const location = useLocation();
  return useCallback(
    (params: { meal?: MealSlot | null; date?: string | null }, opener: string) => {
      rememberOrigin({ kind, path: here(location), key: location.key, opener });
      navigate(`/log-food${query({ meal: params.meal ?? null, date: params.date ?? null, from: kind })}`);
    },
    [kind, location, navigate],
  );
}

function useSessionRecord(id: string | null): LoggingSession | null {
  return useSyncExternalStore(
    subscribeSessions,
    () => readSession(id),
    () => readSession(id),
  );
}

function fallbackOrigin(kind: OriginKind, date: string | null): SessionOrigin {
  const path = kind === 'log' ? `/log${query({ date })}` : kind === 'menu' ? '/menu' : `/${query({ date })}`;
  return { kind, path, key: null, opener: null };
}

function originKind(from: string | null): OriginKind {
  return from === 'log' || from === 'menu' ? from : 'home';
}

/**
 * The session of this screen (?s=). Food search starts one when there is none (create), and writes its
 * id into the URL; Food details and Save and log only read it.
 */
export function useLoggingSession({ create }: { create: boolean }): LoggingSession | null {
  const { today, epoch } = useAppData();
  const [sid, setSid] = useQueryParam('s');
  const [from] = useQueryParam('from');
  const [date] = useQueryParam('date');
  const session = useSessionRecord(sid);
  const started = useRef<string | null>(null);

  useEffect(() => {
    if (!create || session || !epoch) return;
    if (started.current && readSession(started.current)) {
      setSid(started.current);
      return;
    }
    const s = startSession({ epoch, pinnedDate: today, fallback: fallbackOrigin(originKind(from), date && date <= today ? date : null) });
    started.current = s.id;
    setSid(s.id);
  }, [create, session, epoch, today, from, date, setSid]);

  // A restore or Delete all ends what this session added: nothing left to count or undo.
  useEffect(() => {
    if (session && epoch && session.epoch !== epoch) resetForEpoch(session.id, epoch);
  }, [session, epoch]);

  return session;
}

/** The entries that still exist for the session's actions, read live (so Undo, deletes, other tabs and restores all show). */
export function useSessionEntries(session: LoggingSession | null): { count: number; live: ReadonlySet<string> } {
  const { db } = useAppData();
  const ids = useMemo(() => session?.actions.map((a) => a.actionId) ?? [], [session]);
  const key = ids.join(',');
  const entries = useLiveQuery<EntryRecord[]>(() => (ids.length ? db.entries.where('actionId').anyOf(ids).toArray() : Promise.resolve([])), [db, key]);
  return useMemo(() => {
    const list = entries.status === 'ready' ? entries.value : [];
    return { count: list.length, live: new Set(list.map((e) => e.actionId)) };
  }, [entries]);
}

/** Where leaving the session goes: the origin, or for Log the last destination that still has entries. */
export function returnPath(session: LoggingSession, live: ReadonlySet<string>, today: string): string {
  if (session.origin.kind !== 'log') return session.origin.path;
  const dest = lastDestination(session, live);
  if (!dest) return session.origin.path;
  return `/log${query({ date: dest.date === today ? null : dest.date })}`;
}

/** Done and X: back to the origin entry when it is right behind search, else to the origin's path. */
export function useLeaveSession(session: LoggingSession | null, live: ReadonlySet<string>, fallback: string) {
  const navigate = useNavigate();
  const { today } = useAppData();
  return useCallback(() => {
    const canGoBack = Boolean((window.history.state as { idx?: number } | null)?.idx) && session?.origin.key;
    if (canGoBack) navigate(-1);
    else navigate(session ? returnPath(session, live, today) : fallback, { replace: true, state: session ? { sessionReturn: session.id } : undefined });
  }, [navigate, session, live, fallback, today]);
}

function focusOpener(label: string | null) {
  if (!label) return;
  requestAnimationFrame(() => {
    const el = [...document.querySelectorAll<HTMLElement>('button, a')].find((b) => b.getAttribute('aria-label') === label || b.textContent?.trim() === label);
    el?.focus({ preventScroll: true });
  });
}

/**
 * On an origin screen: when the person comes back from a session (Done, X, Back or swipe), return
 * focus to the control that opened search (the scroll position comes back with Back, in Layout). For Log, if the session added food somewhere else, open the last
 * destination instead (decision 4). `ready` is true once the screen's data has rendered.
 */
export function useSessionReturn(kind: OriginKind, ready: boolean, scrollToMeal?: (meal: MealSlot) => void) {
  const location = useLocation();
  const navigate = useNavigate();
  const { db, today } = useAppData();
  const handled = useRef<string | null>(null);

  useEffect(() => {
    if (!ready || handled.current === location.key) return;
    handled.current = location.key;
    const state = location.state as { sessionReturn?: string; scrollToMeal?: MealSlot } | null;
    if (state?.scrollToMeal && scrollToMeal) {
      scrollToMeal(state.scrollToMeal);
      return;
    }
    const session = (state?.sessionReturn ? readSession(state.sessionReturn) : null) ?? sessionForOrigin(location.key);
    if (!session || session.origin.kind !== kind) return;
    const ids = session.actions.map((a) => a.actionId);
    void (ids.length ? db.entries.where('actionId').anyOf(ids).toArray() : Promise.resolve([] as EntryRecord[])).then((entries) => {
      const live = new Set(entries.map((e) => e.actionId));
      const dest = kind === 'log' ? lastDestination(session, live) : null;
      if (dest && scrollToMeal) {
        const target = `/log${query({ date: dest.date === today ? null : dest.date })}`;
        if (target !== here(location)) navigate(target, { replace: true, state: { scrollToMeal: dest.meal } });
        else scrollToMeal(dest.meal);
      }
      focusOpener(session.origin.opener);
    });
  }, [ready, location, kind, db, today, navigate, scrollToMeal]);
}
