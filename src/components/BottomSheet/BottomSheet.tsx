import { useEffect, useId, useRef, type ReactNode } from 'react';
import { useBackStep } from '../shared/backStep.ts';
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

  useBackStep(open, onClose, titleId);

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
