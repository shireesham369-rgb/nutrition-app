import { useEffect, useId, useRef, type ReactNode } from 'react';
import { ScreenHeader } from '../ScreenHeader/ScreenHeader.tsx';
import styles from './BottomSheet.module.css';

export interface BottomSheetProps {
  open: boolean;
  /** Called on Close, Escape, or a tap on the scrim. The parent then sets open to false. */
  onClose: () => void;
  title: string;
  /** "close" (x) for pickers and reviews, "back" for a step inside a flow. */
  closeKind?: 'close' | 'back';
  children: ReactNode;
  /** Usually an ActionBar, pinned under the scrolling content. */
  footer?: ReactNode;
}

// Sheets that close together (a question and the sheet under it) take their history steps away in one move:
// Safari runs only one of two history.back() calls made at the same moment, which would leave a step behind.
let closing: string[] = [];
function removeStep(marker: string, idx: number | undefined) {
  closing.push(marker);
  if (closing.length > 1) return;
  queueMicrotask(() => {
    const markers = closing;
    closing = [];
    const now = window.history.state as { idx?: number; sheet?: string } | null;
    if (!now || now.idx !== idx) return;
    if (!now.sheet || !markers.includes(now.sheet)) {
      // Replaced in place: step back, then put the new address on the entry underneath.
      const url = window.location.href;
      window.addEventListener(
        'popstate',
        () => {
          window.history.replaceState(window.history.state, '', url);
          window.dispatchEvent(new PopStateEvent('popstate', { state: window.history.state }));
        },
        { once: true },
      );
    }
    window.history.go(-markers.length);
  });
}

/**
 * Runs `next` once a sheet that is being closed has taken its history step away. Opening another screen before
 * that would leave the step behind it, and Back would then need an extra press.
 */
export function afterSheetStep(next: () => void) {
  if ((window.history.state as { sheet?: string } | null)?.sheet) window.addEventListener('popstate', next, { once: true });
  else next();
}

/**
 * A modal panel from the bottom of the screen (no Figma frame: built from Screen Header, the page
 * surface and Action Bar). Uses the native <dialog>, so focus stays inside while it is open and
 * Escape closes it. Focus returns to the control that opened it.
 */
export function BottomSheet({ open, onClose, title, closeKind = 'close', children, footer }: BottomSheetProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<Element | null>(null);
  const titleId = useId();

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) {
      opener.current = document.activeElement;
      d.showModal();
    } else if (!open && d.open) {
      d.close();
    }
  }, [open]);

  // Return focus when the sheet closes, however it closed.
  const restoreFocus = () => {
    const el = opener.current;
    if (el instanceof HTMLElement && el.isConnected) el.focus();
    opener.current = null;
  };

  // A sheet removed while open (its parent stops rendering it) closes, and focus still goes back to its
  // opener. React detaches the ref and the dialog's close handler before this cleanup runs, so the
  // element is kept from mount (Milestone 7 keyboard check).
  useEffect(() => {
    const d = dialog.current;
    return () => {
      if (!d?.open) return;
      d.close();
      const el = opener.current;
      opener.current = null;
      if (el instanceof HTMLElement) queueMicrotask(() => el.isConnected && el.focus());
    };
  }, []);

  // The phone's Back button closes the sheet first: an open sheet adds one history step with the same
  // address. Closing it another way removes that step again. If a choice in the sheet replaced the
  // address meanwhile (a new date or meal), the step is removed and the new address is kept. If the app
  // moved to another screen, the step is left alone.
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!open || typeof window === 'undefined') return;
    const marker = `sheet-${titleId}`;
    const base = (window.history.state as { idx?: number } | null) ?? null;
    window.history.pushState({ ...base, sheet: marker }, '');
    let popped = false;
    const onPop = () => {
      // A sheet opened on top of this one was closed: this sheet's own step is current again, so it stays.
      if ((window.history.state as { sheet?: string } | null)?.sheet === marker) return;
      popped = true;
      close.current();
    };
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      if (popped) return;
      removeStep(marker, base?.idx);
    };
  }, [open, titleId]);

  return (
    <dialog
      ref={dialog}
      className={styles.dialog}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClose={restoreFocus}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {open && (
        <div className={styles.panel}>
          <div className={styles.header}>
            <ScreenHeader title={title} titleId={titleId} headingLevel={2} leading={{ kind: closeKind, onClick: onClose }} />
          </div>
          <div className={styles.body}>{children}</div>
          {footer && <div className={styles.footer}>{footer}</div>}
        </div>
      )}
    </dialog>
  );
}
