import type { ButtonHTMLAttributes } from 'react';
import { cx } from '../shared/cx.ts';
import { Icon, type IconName } from '../Icon/Icon.tsx';
import styles from './IconButton.module.css';

export type IconButtonSurface = 'brand-muted' | 'card' | 'accent-muted' | 'none';

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'aria-label'> {
  icon: IconName;
  /** Required accessible name, e.g. "Previous day" or "Quick add Salmon, baked". */
  label: string;
  /** Figma instance fills: brand-muted (default), card, accent-muted (Profile) or none. */
  surface?: IconButtonSurface;
  /** Icon colour on a card or no surface: brand (default) or emphasis (Home Header date arrows). */
  tone?: 'brand' | 'emphasis' | 'default';
}

/** Figma component "Icon Button": a 44 px circular button. */
export function IconButton({ icon, label, surface = 'brand-muted', tone = 'brand', className, type = 'button', ...rest }: IconButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      aria-label={label}
      className={cx(styles.button, styles[surface], styles[`tone-${tone}`], className)}
    >
      <Icon name={icon} size="lg" />
    </button>
  );
}
