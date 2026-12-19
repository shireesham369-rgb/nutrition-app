// One way to log, used by every add (quick add, Food details, saved meal review, Repeat, Save and log):
// spec "Duplicates" and M6 plan 3.5 and 3.6.
// - One action id per tap. A second tap while the first write is pending does nothing.
// - Try again (on the error toast) resends the stored action unchanged: the same action id, payload,
//   meal and date, even if the header changed since. Storage returns the first result if it committed.
// - Each successful action is recorded in the session once, whether it was new or a returned duplicate.
// - The toast offers Undo of exactly that action's entries.
import { useCallback, useRef, useState } from 'react';
import { StorageError, undo, type AddResult, type MealSlot, type NewEntryItem } from '../storage/index.ts';
import { useAppData } from './AppData.tsx';
import { logItems, newTap, type Tap } from './logging.ts';
import { recordAction } from './session.ts';
import { useToasts } from './Toasts.tsx';

export interface LogRequest {
  /** What the pending state is keyed by: a row, or one button. */
  key: string;
  meal: MealSlot;
  date: string;
  items: NewEntryItem[];
  /** "Added Salmon, baked · 1 fillet" */
  message: string;
  /** "Removed Salmon, baked" */
  undoneMessage: string;
  /** The session this add belongs to, if search is open. */
  sessionId?: string | null;
}

const NOT_RETRYABLE = new Set(['ConflictingAction', 'ExpiredAction', 'StaleSession', 'InvalidRecord']);

export function useLogAction() {
  const { db, writeContext, now } = useAppData();
  const toasts = useToasts();
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());
  // Synchronous guard: two taps in the same frame both see the state before React re-renders.
  const inFlight = useRef(new Set<string>());

  const setBusy = (key: string, busy: boolean) => {
    if (busy) inFlight.current.add(key);
    else inFlight.current.delete(key);
    setPending(new Set(inFlight.current));
  };

  const attempt = useCallback(
    async (request: LogRequest, tap: Tap): Promise<AddResult | null> => {
      if (inFlight.current.has(request.key)) return null;
      setBusy(request.key, true);
      try {
        const result = await logItems(db, writeContext(), tap, request.meal, request.date, request.items);
        if (result.duplicate && result.status !== 'applied') {
          // The same tap was already saved and then undone or deleted: nothing comes back.
          return result;
        }
        if (request.sessionId) recordAction(request.sessionId, { actionId: tap.actionId, meal: request.meal, date: request.date });
        toasts.show({
          message: request.message,
          action: {
            label: 'Undo',
            onClick: () =>
              void undo(db, writeContext(), result.undo)
                .then(({ changed }) => toasts.show({ message: changed ? request.undoneMessage : 'Nothing to undo: these entries were already removed.' }))
                .catch((e) => toasts.showError(e)),
          },
        });
        return result;
      } catch (e) {
        const retryable = !(e instanceof StorageError && NOT_RETRYABLE.has(e.code));
        toasts.showError(e, undefined, retryable ? { label: 'Try again', onClick: () => void attempt(request, tap) } : undefined);
        return null;
      } finally {
        setBusy(request.key, false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db, writeContext, toasts],
  );

  /** A new tap: makes the action id once, then writes. Returns null when nothing was saved. */
  const log = useCallback((request: LogRequest) => (inFlight.current.has(request.key) ? Promise.resolve(null) : attempt(request, newTap(now()))), [attempt, now]);

  return { log, pending, isPending: (key: string) => pending.has(key) };
}
