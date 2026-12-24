import { TabItem } from '../TabItem/TabItem.tsx';
import type { IconName } from '../Icon/Icon.tsx';
import styles from './BottomNavTabs.module.css';

export interface NavTab {
  label: string;
  icon: IconName;
  href: string;
}

/** The three V2 tabs (addition A3). */
export const APP_TABS = [
  { label: 'Today', icon: 'house', href: '/' },
  { label: 'My Menu', icon: 'notebook', href: '/menu' },
  { label: 'Progress', icon: 'chart-column', href: '/progress' },
] as const satisfies readonly NavTab[];

/** The four V1 tabs, in Figma order. Kept for the showcase of the Figma frames. */
export const V1_TABS: readonly NavTab[] = [
  { label: 'Home', icon: 'house', href: '/' },
  { label: 'My Menu', icon: 'notebook', href: '/menu' },
  { label: 'Log', icon: 'notebook-pen', href: '/log' },
  { label: 'Progress', icon: 'chart-column', href: '/progress' },
];

export interface BottomNavTabsProps {
  tabs?: readonly NavTab[];
  /** The label of the current tab. */
  active: string;
  /** Called instead of following the link (the router handles navigation in Milestone 5). */
  onNavigate?: (tab: NavTab) => void;
}

/** Figma component "Bottom Nav · Tabs". */
export function BottomNavTabs({ tabs = V1_TABS, active, onNavigate }: BottomNavTabsProps) {
  return (
    <nav className={styles.nav} aria-label="Main">
      {tabs.map((tab) => (
        <TabItem
          key={tab.label}
          label={tab.label}
          icon={tab.icon}
          href={tab.href}
          active={tab.label === active}
          onClick={
            onNavigate
              ? (e) => {
                  e.preventDefault();
                  onNavigate(tab);
                }
              : undefined
          }
        />
      ))}
    </nav>
  );
}
