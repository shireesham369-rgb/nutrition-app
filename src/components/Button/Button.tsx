import type { ButtonHTMLAttributes, MouseEvent } from 'react';
import { cx } from '../shared/cx.ts';
import { Icon, type IconName } from '../Icon/Icon.tsx';
import { VisuallyHidden } from '../VisuallyHidden/VisuallyHidden.tsx';
import styles from './Button.module.css';

export type ButtonStyle = 'primary' | 'outline' | 'tonal' | 'tertiary';

export interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'style' | 'children'> {
  /** Figma property Style. */
  styleVariant?: ButtonStyle;
  /** Figma property Label. */
  label: string;
  /** Leading icon (Figma: Tonal and Tertiary show one). */
  icon?: IconName;
  /** An action is in progress: the button stays focusable but does nothing, and announces "busy". */
  busy?: boolean;
  /** Primary and Outline fill their container, as in Figma. */
  fullWidth?: boolean;
}

/** Figma component "Button". */
export function Button({
  styleVariant = 'primary',
  label,
  icon,
  busy = false,
  fullWidth,
  className,
  onClick,
  type = 'button',
  ...rest
}: ButtonProps) {
  const fill = fullWidth ?? (styleVariant === 'primary' || styleVariant === 'outline');
  const handleClick = (e: MouseEvent<HTMLButtonElement>) => {
    if (busy) {
      e.preventDefault();
      return;
    }
    onClick?.(e);
  };
  return (
    <button
      {...rest}
      type={type}
      className={cx(styles.button, styles[styleVariant], fill && styles.fill, busy && styles.busy, className)}
      aria-busy={busy || undefined}
      aria-disabled={busy || undefined}
      onClick={handleClick}
    >
      {busy ? <span className={styles.spinner} aria-hidden="true" /> : icon && <Icon name={icon} size="md" />}
      <span className={styles.label}>{label}</span>
      {busy && <VisuallyHidden>, in progress</VisuallyHidden>}
    </button>
  );
}
