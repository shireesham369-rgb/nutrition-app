// Screen state kept in the URL (date, meal, tab), so Back, reload and shared preview links restore it.
import { useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { isValidDateKey } from '../nutrition/index.ts';
import type { MealSlot, SettingsRecord } from '../storage/index.ts';

/** A date from the URL. A missing, invalid or future date falls back to today: nothing is logged ahead. */
export function safeDate(value: string | null, today: string): string {
  return value && isValidDateKey(value) && value <= today ? value : today;
}

export function useQueryParam(name: string): [string | null, (value: string | null, replace?: boolean) => void] {
  const [params, setParams] = useSearchParams();
  const set = useCallback(
    (value: string | null, replace = true) =>
      setParams(
        (p) => {
          const next = new URLSearchParams(p);
          if (value === null) next.delete(name);
          else next.set(name, value);
          return next;
        },
        { replace },
      ),
    [name, setParams],
  );
  return [params.get(name), set];
}

export function useDateParam(today: string): [string, (date: string) => void] {
  const [raw, set] = useQueryParam('date');
  const date = safeDate(raw, today);
  return [date, (d: string) => set(d === today ? null : d)];
}

/** A meal category from a link, or null when there is no such category. */
export function mealParam(value: string | null, settings: Pick<SettingsRecord, 'categories'>): MealSlot | null {
  return settings.categories.find((c) => c.id === value)?.id ?? null;
}

/** "?meal=lunch&date=2026-12-16" for links into search and details. */
export function query(params: Record<string, string | null | undefined>): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) p.set(k, v);
  const s = p.toString();
  return s ? `?${s}` : '';
}

/**
 * Back within the app: the previous screen, or `fallback` when this screen was opened directly (a
 * shared or reloaded link), so Back never leaves the app.
 */
export function useBack(fallback: string): () => void {
  const navigate = useNavigate();
  return useCallback(() => {
    if ((window.history.state as { idx?: number } | null)?.idx) navigate(-1);
    else navigate(fallback, { replace: true });
  }, [navigate, fallback]);
}
