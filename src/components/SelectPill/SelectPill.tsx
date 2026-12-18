import type { ButtonHTMLAttributes } from 'react';
import { cx } from '../shared/cx.ts';
import { Icon, type IconName } from '../Icon/Icon.tsx';
import styles from './SelectPill.module.css';

export interface SelectPillProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  /** Figma property Label: the current choice, e.g. "Dinner" or "Today, 16 Dec". */
  label: string;
  /** Figma properties Show icon and Icon, e.g. calendar. */
  icon?: IconName;
  /** What the pill chooses, for screen readers, e.g. "Meal" → "Meal: Dinner". */
  name?: string;
  /** The picker it opens is showing. */
  open?: boolean;
}

/** Figma component "Select Pill": opens a picker (a bottom sheet) for meal, date or unit. */
export function SelectPill({ label, icon, name, open, className, type = 'button', ...rest }: SelectPillProps) {
  return (
    <button
      {...rest}
      type={type}
      className={cx(styles.select, className)}
      aria-haspopup="dialog"
      aria-expanded={open ?? false}
      aria-label={name ? `${name}: ${label}` : undefined}
    >
      <span className={styles.pill}>
        {icon && <Icon name={icon} size="sm" className={styles.icon} />}
        <span className={styles.label}>{label}</span>
        <Icon name="chevron-down" size="sm" className={styles.icon} />
      </span>
    </button>
  );
}
