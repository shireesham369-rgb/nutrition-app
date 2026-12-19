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

  useEffect(() => () => {
    if (dialog.current?.open) dialog.current.close();
  }, []);

  // The phone's Back button closes the sheet first: an open sheet adds one history step with the same
  // address. Closing it another way removes that step again, unless the app has navigated meanwhile.
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!open || typeof window === 'undefined') return;
    const marker = `sheet-${titleId}`;
    window.history.pushState({ ...(window.history.state as object | null), sheet: marker }, '');
    let popped = false;
    const onPop = () => {
      popped = true;
      close.current();
    };
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      if (!popped && (window.history.state as { sheet?: string } | null)?.sheet === marker) window.history.back();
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
