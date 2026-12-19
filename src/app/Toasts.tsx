// Toasts for results ("Added Salmon, baked · 1 fillet" with Undo) and storage errors. One region for the app.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useAppData } from './AppData.tsx';
import { ToastRegion, type ToastMessage } from '../components/index.ts';
import { StorageError } from '../storage/index.ts';

interface Toasts {
  show: (toast: Omit<ToastMessage, 'id'>) => string;
  dismiss: (id: string) => void;
  /**
   * An error toast with a plain message, optionally with an action (Try again). Nothing is ever shown as
   * saved when its write failed.
   */
  showError: (error: unknown, fallback?: string, action?: ToastMessage['action']) => void;
}

const Context = createContext<Toasts | null>(null);

export function useToasts(): Toasts {
  const v = useContext(Context);
  if (!v) throw new Error('useToasts needs <ToastProvider>');
  return v;
}

let counter = 0;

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
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const dismiss = useCallback((id: string) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const show = useCallback((toast: Omit<ToastMessage, 'id'>) => {
    const id = `toast-${++counter}`;
    // One result toast at a time: a new one replaces the last, errors stay until dismissed.
    setToasts((t) => [...t.filter((x) => x.tone === 'error'), { ...toast, id }]);
    return id;
  }, []);
  const showError = useCallback(
    (error: unknown, fallback?: string, action?: ToastMessage['action']) => {
      const id = `toast-${++counter}`;
      setToasts((t) => [...t, { id, tone: 'error', message: errorMessage(error, fallback), ...(action ? { action } : {}) }]);
    },
    [],
  );
  // A restore or Delete all (in this tab or another) makes every Undo and Try again stale: remove them,
  // so no toast offers an action that can no longer work.
  const { epoch } = useAppData();
  const seen = useRef(epoch);
  useEffect(() => {
    if (seen.current === epoch) return;
    seen.current = epoch;
    setToasts((t) => t.filter((x) => !x.action));
  }, [epoch]);
  const value = useMemo(() => ({ show, dismiss, showError }), [show, dismiss, showError]);
  return (
    <Context.Provider value={value}>
      {children}
      <ToastRegion toasts={toasts} onDismiss={dismiss} />
    </Context.Provider>
  );
}
