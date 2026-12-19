import { createElement } from 'react';
import { cx } from '../shared/cx.ts';
import { ICONS, type IconName } from './iconData.ts';
import styles from './Icon.module.css';

export type { IconName } from './iconData.ts';
export const ICON_NAMES = Object.keys(ICONS) as IconName[];

export interface IconProps {
  name: IconName;
  /** sm 16, md 20, lg 24 (Figma sizes). */
  size?: 'sm' | 'md' | 'lg';
  /** Only for a meaningful icon that stands alone; most icons are decorative and hidden. */
  label?: string;
  className?: string;
}

/** A Lucide icon drawn inline in the current text colour. */
export function Icon({ name, size = 'lg', label, className }: IconProps) {
  return (
    <svg
      className={cx(styles.icon, styles[size], className)}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={label ? undefined : true}
      role={label ? 'img' : undefined}
      aria-label={label}
      focusable="false"
      data-icon={name}
    >
      {ICONS[name].map(([tag, attrs], i) => createElement(tag, { key: i, ...attrs }))}
    </svg>
  );
}
