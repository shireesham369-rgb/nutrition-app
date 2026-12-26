// Toasts for results ("Added Salmon, baked · 1 fillet" with Undo) and storage errors. One region for the app.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useAppData } from './AppData.tsx';
import { ToastRegion, type ToastMessage } from '../components/index.ts';
import { StorageError, undo, validateEntry, type ActionMeta, type NutritionDb, type UndoToken } from '../storage/index.ts';

interface Toasts {
  show: (toast: Omit<ToastMessage, 'id'>) => string;
  dismiss: (id: string) => void;
  /**
   * The Undo toast for one action on entries (an add, a repeat, a delete). It is kept in this tab's
   * sessionStorage, so a reload brings it back while it is still valid (M6 review, 19 Dec).
   */
  showUndo: (undo: UndoToast) => void;
  /**
   * An error toast with a plain message, optionally with an action (Try again). Nothing is ever shown as
   * saved when its write failed.
   */
  showError: (error: unknown, fallback?: string, action?: ToastMessage['action']) => void;
  /**
   * A plain notice that waits its turn: it appears only when no toast is showing, so it never replaces an
   * Undo, a Try again or an error (Milestone 7, decision D2). `onShown` runs once it is on screen.
   */
  showNotice: (message: string, onShown?: () => void) => void;
}

const Context = createContext<Toasts | null>(null);

export function useToasts(): Toasts {
  const v = useContext(Context);
  if (!v) throw new Error('useToasts needs <ToastProvider>');
  return v;
}

export interface UndoToast {
  /** "Added Salmon, baked · 1 fillet" */
  message: string;
  /** The plain confirmation after Undo ("Removed Salmon, baked"); none after undoing a delete. */
  undoneMessage?: string;
  token: UndoToken;
}

let counter = 0;

const UNDO_KEY = 'nutrition-app:undo-toast';

function saveUndo(u: UndoToast | null) {
  try {
    if (u) window.sessionStorage.setItem(UNDO_KEY, JSON.stringify(u));
    else window.sessionStorage.removeItem(UNDO_KEY);
  } catch {
    // Without sessionStorage the toast still works; it just does not survive a reload.
  }
}

function readUndo(): UndoToast | null {
  try {
    const raw = window.sessionStorage.getItem(UNDO_KEY);
    const u = raw ? (JSON.parse(raw) as UndoToast) : null;
    return u && typeof u.message === 'string' && u.token && (u.token.kind === 'add' || u.token.kind === 'delete') ? u : null;
  } catch {
    return null;
  }
}

/**
 * Whether a kept Undo can still do what it says: same data epoch (no restore or Delete all since), and
 * for an add, its action record still exists (within the retry period) and some of its entries remain;
 * for a delete, none of the deleted entries is back.
 */
export async function undoStillValid(db: NutritionDb, epoch: string | undefined, u: UndoToast): Promise<boolean> {
  if (!epoch || u.token.epoch !== epoch) return false;
  if (u.token.kind === 'add') {
    const meta = (await db.meta.get(`action:${u.token.actionId}`)) as ActionMeta | undefined;
    if (!meta || meta.status === 'undone') return false;
    return (await db.entries.where('actionId').equals(u.token.actionId).count()) > 0;
  }
  // An entry deleted just before an app update is in the older format and cannot be put back.
  if (u.token.entries.some((e) => !validateEntry(e).ok)) return false;
  const back = await db.entries.bulkGet(u.token.entries.map((e) => e.id));
  return back.every((e) => e === undefined);
}

/** The plain message for a failed write. */
export function errorMessage(error: unknown, fallback = 'Something went wrong. Nothing was changed.'): string {
  if (error instanceof StorageError) {
    if (error.code === 'QuotaExceeded') return 'Not saved: this device is out of storage space. Free some space and try again.';
    if (error.code === 'WriteFailed' || error.code === 'Unavailable') return 'Not saved: on-device storage did not accept the change. Try again.';
    return error.message;
  }
  return fallback;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const { db, epoch, writeContext } = useAppData();
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  // The id of the toast whose Undo is kept for a reload, if any.
  const kept = useRef<string | null>(null);
  const dismiss = useCallback((id: string) => {
    if (kept.current === id) {
      kept.current = null;
      saveUndo(null);
    }
    setToasts((t) => t.filter((x) => x.id !== id));
  }, []);
  const show = useCallback((toast: Omit<ToastMessage, 'id'>) => {
    const id = `toast-${++counter}`;
    // One result toast at a time: a new one replaces the last (and its kept Undo), errors stay until dismissed.
    kept.current = null;
    saveUndo(null);
    setToasts((t) => [...t.filter((x) => x.tone === 'error'), { ...toast, id }]);
    return id;
  }, []);
  const showError = useCallback(
    (error: unknown, fallback?: string, action?: ToastMessage['action']) => {
      const id = `toast-${++counter}`;
      const message = errorMessage(error, fallback);
      // The same error again replaces the one showing (and is announced again). An error with Try again
      // stays: each one retries its own action.
      setToasts((t) => [...t.filter((x) => x.tone !== 'error' || x.message !== message || x.action), { id, tone: 'error', message, ...(action ? { action } : {}) }]);
    },
    [],
  );
  const undoToast = useCallback(
    (u: UndoToast, id: string): ToastMessage => ({
      id,
      message: u.message,
      action: {
        label: 'Undo',
        onClick: () =>
          void undo(db, writeContext(), u.token)
            .then(({ changed }) => {
              if (!changed && u.token.kind === 'add') show({ message: 'Nothing to undo: these entries were already removed.' });
              else if (changed && u.undoneMessage) show({ message: u.undoneMessage });
            })
            .catch((e) => showError(e)),
      },
    }),
    [db, writeContext, show, showError],
  );
  const showUndo = useCallback(
    (u: UndoToast) => {
      const id = `toast-${++counter}`;
      kept.current = id;
      saveUndo(u);
      setToasts((t) => [...t.filter((x) => x.tone === 'error'), undoToast(u, id)]);
    },
    [undoToast],
  );
  // After a reload: bring back the latest Undo if it is still valid; otherwise forget it.
  const restored = useRef(false);
  useEffect(() => {
    if (restored.current || !epoch) return;
    restored.current = true;
    const u = readUndo();
    if (!u) return;
    void undoStillValid(db, epoch, u).then((ok) => {
      if (!ok) return saveUndo(null);
      // Only if nothing newer was shown in the meantime.
      if (readUndo() === null) return;
      const id = `toast-${++counter}`;
      kept.current = id;
      setToasts((t) => (t.some((x) => x.tone !== 'error') ? t : [...t, undoToast(u, id)]));
    });
  }, [db, epoch, undoToast]);
  // A restore or Delete all (in this tab or another) makes every Undo and Try again stale: remove them,
  // so no toast offers an action that can no longer work.
  const seen = useRef(epoch);
  useEffect(() => {
    if (seen.current === epoch) return;
    seen.current = epoch;
    kept.current = null;
    saveUndo(null);
    setToasts((t) => t.filter((x) => !x.action));
  }, [epoch]);
  const [notice, setNotice] = useState<{ message: string; onShown?: () => void } | null>(null);
  const showNotice = useCallback((message: string, onShown?: () => void) => setNotice({ message, onShown }), []);
  useEffect(() => {
    if (!notice || toasts.length > 0) return;
    setNotice(null);
    const id = `toast-${++counter}`;
    // Added, never put in place of the list: an error can arrive after this render and before this effect.
    setToasts((t) => [...t, { id, message: notice.message }]);
    notice.onShown?.();
  }, [notice, toasts.length]);
  const value = useMemo(() => ({ show, dismiss, showError, showUndo, showNotice }), [show, dismiss, showError, showUndo, showNotice]);
  return (
    <Context.Provider value={value}>
      {children}
      <ToastRegion toasts={toasts} onDismiss={dismiss} />
    </Context.Provider>
  );
}
