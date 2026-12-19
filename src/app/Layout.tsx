// Screen layouts. Tab screens (Home, My Menu, Log, Progress) carry the tab bar; task screens (search,
// details, editors, Profile) carry a pinned footer instead. Both centre a 393 px column on wider
// windows (no wider layout is designed) and move focus to the screen's heading when it opens.
import { useEffect, useRef, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { BottomNavTabs, V1_TABS } from '../components/index.ts';
import styles from './Layout.module.css';

const APP_NAME = 'Nutrition app';

/** Sets the document title and moves focus to the screen's first heading on every navigation. */
function useScreenFocus(title: string) {
  const location = useLocation();
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    document.title = `${title} · ${APP_NAME}`;
  }, [title]);
  useEffect(() => {
    window.scrollTo(0, 0);
    const heading = root.current?.querySelector<HTMLElement>('h1');
    if (heading && document.activeElement === document.body) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
    // On each new location only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key]);
  return root;
}

/** Keeps toasts just above the tab bar or the pinned footer, whatever its height (large text, safe areas). */
function useToastOffset() {
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = bar.current;
    const root = document.documentElement;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const set = () => root.style.setProperty('--toast-offset', `calc(${el.offsetHeight}px + var(--brand-spacing-spacing-scale-8))`);
    const ro = new ResizeObserver(set);
    ro.observe(el);
    set();
    return () => {
      ro.disconnect();
      root.style.removeProperty('--toast-offset');
    };
  }, []);
  return bar;
}

const base = import.meta.env.BASE_URL.replace(/\/$/, '');

export function TabScreen({ tab, title, children }: { tab: (typeof V1_TABS)[number]['label']; title: string; children: ReactNode }) {
  const navigate = useNavigate();
  const root = useScreenFocus(title);
  const bar = useToastOffset();
  const tabs = V1_TABS.map((t) => ({ ...t, href: `${base}${t.href}` }));
  return (
    <div ref={root} className={styles.screen}>
      <main className={styles.content}>{children}</main>
      <div ref={bar} className={styles.tabBar}>
        <BottomNavTabs tabs={tabs} active={tab} onNavigate={(t) => navigate(t.href.slice(base.length) || '/')} />
      </div>
    </div>
  );
}

export function TaskScreen({ title, header, children, footer }: { title: string; header: ReactNode; children: ReactNode; footer?: ReactNode }) {
  const root = useScreenFocus(title);
  const bar = useToastOffset();
  return (
    <div ref={root} className={styles.screen}>
      <div className={styles.header}>{header}</div>
      <main className={styles.content}>{children}</main>
      <div ref={bar} className={styles.footer}>
        {footer}
      </div>
    </div>
  );
}

/** A full-screen message (storage cannot open, a newer version, not found). */
export function MessageScreen({ title, children }: { title: string; children: ReactNode }) {
  const root = useScreenFocus(title);
  return (
    <div ref={root} className={styles.screen}>
      <main className={styles.message}>
        <h1 className={styles.messageTitle}>{title}</h1>
        {children}
      </main>
    </div>
  );
}

/** A section label in eyebrow style ("RECENT AND FREQUENT FOODS"). */
export function SectionLabel({ children, id }: { children: ReactNode; id?: string }) {
  return (
    <h2 id={id} className={styles.sectionLabel}>
      {children}
    </h2>
  );
}
