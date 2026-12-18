import type { ButtonHTMLAttributes } from 'react';
import { cx } from '../shared/cx.ts';
import { Icon } from '../Icon/Icon.tsx';
import styles from './Chip.module.css';

export interface ChipProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  label: string;
  /** Figma property Selected. Shown with a check mark, not by colour alone. */
  selected?: boolean;
}

/** Figma component "Chip": a toggle button (tag filters, meal type, nutrient selector). */
export function Chip({ label, selected = false, className, type = 'button', ...rest }: ChipProps) {
  return (
    <button {...rest} type={type} aria-pressed={selected} className={cx(styles.chip, selected && styles.selected, className)}>
      <span className={styles.pill}>
        {selected && <Icon name="check" size="sm" />}
        <span className={styles.label}>{label}</span>
      </span>
    </button>
  );
}
