import type { ReactNode } from 'react';
import { cx } from '../shared/cx.ts';
import { Icon } from '../Icon/Icon.tsx';
import styles from './DataNote.module.css';

export interface DataNoteProps {
  children: ReactNode;
  /**
   * accent: the Figma "Data note" (estimated or incomplete data).
   * error, warning, success, info: decision 3 status notes (storage errors, storage limits, ready offline).
   */
  tone?: 'accent' | 'error' | 'warning' | 'success' | 'info';
}

/** Figma frame "Data note": an info icon and a short explanation. */
export function DataNote({ children, tone = 'accent' }: DataNoteProps) {
  return (
    <div className={cx(styles.note, styles[tone])} role={tone === 'error' ? 'alert' : undefined}>
      <Icon name={tone === 'success' ? 'check' : 'info'} size="md" className={styles.icon} />
      <p className={styles.text}>{children}</p>
    </div>
  );
}
