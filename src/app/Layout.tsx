// Screen layouts. Tab screens (Today, My Menu, Progress) carry the tab bar; task screens (search,
// details, editors, Profile) carry a pinned footer instead. Both centre a 393 px column on wider
// windows (no wider layout is designed) and move focus to the screen's heading when it opens.
import { useEffect, useRef, type ReactNode } from 'react';
import { useLocation, useNavigate, useNavigationType } from 'react-router';
import { AddButton, APP_TABS, BottomNavTabs, type AddButtonProps } from '../components/index.ts';
import { useAppData } from './AppData.tsx';
import { mealForTime } from './meals.ts';
import { useOpenSearch } from './useSession.ts';
import styles from './Layout.module.css';

const APP_NAME = 'Nutrition app';

const SCROLL_KEY = 'nutrition-app:scroll';
const scrolls = new Map<string, number>(readScrolls());

/**
 * The first screen of every page load has the router key "default", so its place is kept by address, and is used
 * only when that page is reloaded or gone back to. Opened afresh, it starts at the top.
 */
const FIRST = 'default';
export const scrollKey = (l: { key: string; pathname: string; search: string }) => (l.key === FIRST ? `${FIRST}:${l.pathname}${l.search}` : l.key);
const openedAfresh = () => (window.performance?.getEntriesByType?.('navigation')[0] as PerformanceNavigationTiming | undefined)?.type === 'navigate';
if (typeof window !== 'undefined' && openedAfresh()) for (const key of [...scrolls.keys()]) if (key.startsWith(FIRST)) scrolls.delete(key);

function readScrolls(): [string, number][] {
  try {
    return Object.entries(JSON.parse(window.sessionStorage.getItem(SCROLL_KEY) ?? '{}') as Record<string, number>);
  } catch {
    return [];
  }
}

function saveScroll(key: string, y: number) {
  scrolls.set(key, y);
  try {
    window.sessionStorage.setItem(SCROLL_KEY, JSON.stringify(Object.fromEntries([...scrolls].slice(-50))));
  } catch {
    // Memory copy is enough for this page.
  }
}

// The app restores the scroll itself, below. The browser's own restoring runs late in Safari's engine: it can
// move the page a moment after Back, between a finger going down and coming up, and the tap is then lost.
if (typeof window !== 'undefined' && 'scrollRestoration' in window.history) window.history.scrollRestoration = 'manual';

const TOUCHES = ['pointerdown', 'touchstart', 'wheel', 'keydown', 'input'] as const;

/**
 * Scrolls to `y` once the page is tall enough (screen data arrives a frame or two after the screen). It gives
 * up as soon as the person does anything, so the page never moves under their finger.
 */
export function restoreScroll(y: number) {
  let tries = 0;
  let stopped = false;
  const stop = () => {
    stopped = true;
    for (const t of TOUCHES) window.removeEventListener(t, stop, true);
  };
  for (const t of TOUCHES) window.addEventListener(t, stop, { capture: true, passive: true });
  const step = () => {
    if (stopped) return;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    if (max >= y || tries++ > 30) {
      stop();
      window.scrollTo(0, Math.min(y, Math.max(0, max)));
    } else requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/**
 * Sets the document title and moves focus to the screen's first heading on every navigation. A new
 * screen starts at the top; coming back (Back, swipe, Done) restores where the person was (M6 plan 3.2).
 */
function useScreenFocus(title: string) {
  const location = useLocation();
  const navigation = useNavigationType();
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    document.title = `${title} · ${APP_NAME}`;
  }, [title]);
  useEffect(() => {
    const key = scrollKey(location);
    const saved = scrolls.get(key);
    if (navigation === 'POP' && saved) restoreScroll(saved);
    else window.scrollTo(0, 0);
    const onScroll = () => scrolls.set(key, window.scrollY);
    window.addEventListener('scroll', onScroll, { passive: true });
    // A reload or closing the tab never reaches the cleanup below.
    const onLeave = () => saveScroll(key, window.scrollY);
    window.addEventListener('pagehide', onLeave);
    const heading = root.current?.querySelector<HTMLElement>('h1');
    if (heading && document.activeElement === document.body) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('pagehide', onLeave);
      saveScroll(key, scrolls.get(key) ?? 0);
    };
    // On each new location only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key]);
  return root;
}

/** Keeps toasts just above the tab bar or the pinned footer, whatever its height (large text, safe areas). */
export function useToastOffset() {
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

export interface TabScreenProps {
  tab: (typeof APP_TABS)[number]['label'];
  title: string;
  /** What the Add button beside the tabs does. By default it logs food to today. */
  add?: AddButtonProps;
  /** The screen's sections reach the edges and set their own padding (Today's gradient). */
  bleed?: boolean;
  children: ReactNode;
}

export function TabScreen({ tab, title, add, bleed, children }: TabScreenProps) {
  const navigate = useNavigate();
  const root = useScreenFocus(title);
  const bar = useToastOffset();
  const { settings, now } = useAppData();
  const openSearch = useOpenSearch(tab === 'My Menu' ? 'menu' : 'today');
  const tabs = APP_TABS.map((t) => ({ ...t, href: `${base}${t.href}` }));
  return (
    <div ref={root} className={styles.screen}>
      <main className={bleed ? styles.bleed : styles.content}>{children}</main>
      <div ref={bar} className={styles.tabBar}>
        <BottomNavTabs tabs={tabs} active={tab} onNavigate={(t) => navigate(t.href.slice(base.length) || '/')} />
        <AddButton {...(add ?? { label: 'Log food', onClick: () => openSearch({ meal: mealForTime(settings, now()) }, 'Log food') })} />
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
