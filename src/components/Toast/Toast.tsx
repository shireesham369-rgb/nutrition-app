import { useEffect, useRef, useState } from 'react';
import { cx } from '../shared/cx.ts';
import { Button } from '../Button/Button.tsx';
import { Icon } from '../Icon/Icon.tsx';
import { IconButton } from '../IconButton/IconButton.tsx';
import styles from './Toast.module.css';

export interface ToastMessage {
  id: string;
  /** e.g. "Added Salmon, baked · 1 fillet (150 g)". */
  message: string;
  /** e.g. Undo. */
  action?: { label: string; onClick: () => void };
  /** error: storage failures. Announced assertively and never dismissed automatically. */
  tone?: 'default' | 'error';
}

/**
 * How long a plain confirmation stays when nobody interacts with it. Paused while it is hovered or
 * focused. A toast with an action (Undo) and an error stay until dismissed or replaced (M5 review).
 */
export const TOAST_DURATION_MS = 10_000;

export interface ToastRegionProps {
  toasts: readonly ToastMessage[];
  onDismiss: (id: string) => void;
  duration?: number;
}

/**
 * Where toasts appear (no Figma frame: a card with Elevation/High, Body/Small and a Tertiary button).
 * The two live regions are always in the page, so screen readers announce each new message:
 * politely for confirmations, assertively for errors.
 */
export function ToastRegion({ toasts, onDismiss, duration = TOAST_DURATION_MS }: ToastRegionProps) {
  const polite = toasts.filter((t) => t.tone !== 'error');
  const errors = toasts.filter((t) => t.tone === 'error');
  const region = useToastSpace(toasts.length > 0);
  return (
    <div ref={region} className={styles.region}>
      <div role="alert" className={styles.stack}>
        {errors.map((t) => (
          <ToastItem key={t.id} toast={t} onDismiss={onDismiss} duration={null} />
        ))}
      </div>
      <div role="status" aria-live="polite" className={styles.stack}>
        {polite.map((t) => (
          <ToastItem key={t.id} toast={t} onDismiss={onDismiss} duration={t.action ? null : duration} />
        ))}
      </div>
    </div>
  );
}

/**
 * While toasts show, the page gets room for them, so they never cover its last controls or a focused
 * control (WCAG 2.2, 2.4.11 Focus Not Obscured; Milestone 7). --toast-space is the toasts' own height
 * plus their gap, added under the screen content; --toast-reach is how far they reach up from the
 * bottom of the window, used as scroll padding.
 */
function useToastSpace(showing: boolean) {
  const region = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = region.current;
    const root = document.documentElement;
    const clear = () => {
      root.style.removeProperty('--toast-space');
      root.style.removeProperty('--toast-reach');
    };
    if (!el || !showing || typeof ResizeObserver === 'undefined') return clear;
    const set = () => {
      const rect = el.getBoundingClientRect();
      root.style.setProperty('--toast-space', `calc(${rect.height}px + var(--brand-spacing-spacing-scale-8))`);
      root.style.setProperty('--toast-reach', `calc(${Math.max(0, window.innerHeight - rect.top)}px + var(--brand-spacing-spacing-scale-8))`);
    };
    const ro = new ResizeObserver(set);
    ro.observe(el);
    window.addEventListener('resize', set);
    set();
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', set);
      clear();
    };
  }, [showing]);
  return region;
}

function ToastItem({ toast, onDismiss, duration }: { toast: ToastMessage; onDismiss: (id: string) => void; duration: number | null }) {
  const [paused, setPaused] = useState(false);
  const remaining = useRef(duration ?? 0);
  const started = useRef(0);

  useEffect(() => {
    if (duration === null || paused) return;
    started.current = Date.now();
    const timer = setTimeout(() => onDismiss(toast.id), remaining.current);
    return () => {
      clearTimeout(timer);
      remaining.current -= Date.now() - started.current;
    };
  }, [paused, duration, onDismiss, toast.id]);

  const error = toast.tone === 'error';
  return (
    <div
      className={cx(styles.toast, error && styles.error)}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setPaused(false);
      }}
      data-paused={paused || undefined}
    >
      {error && <Icon name="info" size="md" className={styles.icon} />}
      <p className={styles.message}>{toast.message}</p>
      {toast.action && (
        <Button
          styleVariant="tertiary"
          label={toast.action.label}
          onClick={() => {
            toast.action!.onClick();
            onDismiss(toast.id);
          }}
        />
      )}
      <IconButton icon="x" label="Dismiss" surface="none" tone="default" onClick={() => onDismiss(toast.id)} />
    </div>
  );
}
