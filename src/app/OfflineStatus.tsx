// Offline readiness for the screens (Milestone 7): the Profile storage card shows it, and a one-time
// notice says so the first time the app is confirmed ready offline (decision D2).
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { checkOffline, type OfflineDeps, type OfflineStatus } from './offline.ts';
import { useToasts } from './Toasts.tsx';

const Context = createContext<OfflineStatus>('checking');

export function useOfflineStatus(): OfflineStatus {
  return useContext(Context);
}

export const READY_NOTICE = 'Ready offline. The app now works without a connection.';

const noticeKey = (scope: string) => `nutrition-app:offline-ready-noticed:${scope}`;

function noticed(scope: string): boolean {
  try {
    return window.localStorage.getItem(noticeKey(scope)) === '1';
  } catch {
    return true; // Without localStorage, never risk repeating the notice on every open.
  }
}

function markNoticed(scope: string) {
  try {
    window.localStorage.setItem(noticeKey(scope), '1');
  } catch {
    // Nothing to do.
  }
}

/** The real browser setup; null in development builds, which have no service worker. */
export function browserOfflineDeps(base: string): OfflineDeps | null {
  if (!import.meta.env.PROD) return null;
  return {
    serviceWorker: typeof navigator !== 'undefined' && 'serviceWorker' in navigator ? navigator.serviceWorker : undefined,
    swUrl: `${base}sw.js`,
    scope: base,
    online: () => navigator.onLine,
  };
}

export function OfflineProvider({ deps, children }: { deps: OfflineDeps | null; children: ReactNode }) {
  const [status, setStatus] = useState<OfflineStatus>(deps ? 'checking' : 'unavailable');
  const toasts = useToasts();
  const running = useRef(false);

  useEffect(() => {
    if (!deps) return;
    let live = true;
    const set = (s: OfflineStatus) => live && setStatus(s);
    const check = () => {
      if (running.current) return;
      running.current = true;
      void checkOffline(deps, set)
        .then(set, () => set('not-ready'))
        .finally(() => {
          running.current = false;
        });
    };
    check();
    // Recovery: try again when the connection returns or the app comes back to the screen.
    const onVisible = () => document.visibilityState === 'visible' && check();
    window.addEventListener('online', check);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      live = false;
      window.removeEventListener('online', check);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [deps]);

  useEffect(() => {
    if (status !== 'ready' || !deps || noticed(deps.scope)) return;
    toasts.showNotice(READY_NOTICE, () => markNoticed(deps.scope));
  }, [status, deps, toasts]);

  useEffect(() => {
    document.documentElement.dataset.offline = status;
  }, [status]);

  return <Context.Provider value={status}>{children}</Context.Provider>;
}
