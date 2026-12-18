import type { AnchorHTMLAttributes } from 'react';
import { cx } from '../shared/cx.ts';
import { Icon, type IconName } from '../Icon/Icon.tsx';
import styles from './TabItem.module.css';

export interface TabItemProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'children'> {
  label: string;
  icon: IconName;
  /** Figma property Active. Marks the link as the current page. */
  active?: boolean;
}

/** Figma component "Tab Item": a bottom-navigation link. */
export function TabItem({ label, icon, active = false, className, ...rest }: TabItemProps) {
  return (
    <a {...rest} className={cx(styles.item, active && styles.active, className)} aria-current={active ? 'page' : undefined}>
      <span className={styles.indicator}>
        <Icon name={icon} size="lg" />
      </span>
      <span className={styles.label}>{label}</span>
    </a>
  );
}
