import type { ReactNode } from 'react';
import { ActionBar } from '../ActionBar/ActionBar.tsx';
import { BottomSheet } from '../BottomSheet/BottomSheet.tsx';
import styles from './ConfirmSheet.module.css';

export interface ConfirmSheetProps {
  open: boolean;
  title: string;
  /** What will happen, in plain words. */
  children: ReactNode;
  confirmLabel: string;
  onConfirm: () => void;
  /** Busy while the confirmed action runs. */
  busy?: boolean;
  cancelLabel?: string;
  onCancel: () => void;
}

/**
 * The only confirmations (Delete all data, Restore and, in V2, deleting a meal): a BottomSheet with a primary and a
 * secondary action. Everything else uses Undo instead of a confirmation.
 */
export function ConfirmSheet({ open, title, children, confirmLabel, onConfirm, busy, cancelLabel = 'Cancel', onCancel }: ConfirmSheetProps) {
  return (
    <BottomSheet
      open={open}
      onClose={onCancel}
      title={title}
      footer={<ActionBar action={{ label: confirmLabel, onClick: onConfirm, busy }} secondary={{ label: cancelLabel, onClick: onCancel }} />}
    >
      <div className={styles.message}>{children}</div>
    </BottomSheet>
  );
}
