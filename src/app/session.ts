// Logging sessions (spec "Logging session", M6 plan 3.1 and 3.2). Every opening of food search starts
// one, with a meal, a date pinned at the start, and the screen it was opened from. The record lives in
// this tab's sessionStorage under an id carried in the URL (?s=), so Food details, a reload and Back
// keep it; a new tab or a fresh link starts a new one. The record holds what is needed to come back to
// the same search and to return to the origin; how many foods were added is always read from storage
// (the entries that still exist for the session's action ids), never counted here.
import type { MealSlot } from '../storage/index.ts';

export type OriginKind = 'home' | 'log' | 'menu';

export interface SessionOrigin {
  kind: OriginKind;
  /** The origin's path and query, inside the app ("/log?date=2026-12-16"). */
  path: string;
  /** react-router's key for the origin's history entry; null when search was opened from a link. */
  key: string | null;
  /** The accessible name of the control that opened search, so focus returns to it. */
  opener: string | null;
}

export interface SessionAction {
  actionId: string;
  meal: MealSlot;
  date: string;
}

export interface LoggingSession {
  id: string;
  /** The data epoch at the start: a restore or Delete all ends the session's Undo and counter. */
  epoch: string;
  origin: SessionOrigin;
  /** The date the session started on. With no date in the URL, the session logs to this date. */
  pinnedDate: string;
  /** Search text and tab, restored when the person comes back from Food details (scroll comes back with Back). */
  text: string;
  tab: 'recent' | 'menu';
  /** When it started (ms), so the latest of several sessions opened from one screen wins. */
  startedAt: number;
  /** Each successful action once, oldest first. */
  actions: SessionAction[];
}

const PREFIX = 'nutrition-app:session:';
const PENDING_ORIGIN = 'nutrition-app:pending-origin';

const listeners = new Set<() => void>();
function emit() {
  for (const l of listeners) l();
}
export function subscribeSessions(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function storage(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

// Kept in memory too, so a browser that refuses sessionStorage still has sessions for this page.
const memory = new Map<string, LoggingSession>();
let memoryOrigin: SessionOrigin | null = null;

export function readSession(id: string | null): LoggingSession | null {
  if (!id) return null;
  const cached = memory.get(id);
  if (cached) return cached;
  const raw = storage()?.getItem(PREFIX + id);
  if (!raw) return null;
  try {
    const s = JSON.parse(raw) as LoggingSession;
    if (s && s.id === id && Array.isArray(s.actions) && s.origin) {
      memory.set(id, s);
      return s;
    }
  } catch {
    // A damaged record is treated as no session.
  }
  return null;
}

function write(s: LoggingSession) {
  memory.set(s.id, s);
  try {
    storage()?.setItem(PREFIX + s.id, JSON.stringify(s));
  } catch {
    // Storage full or refused: the in-memory copy still serves this page.
  }
  emit();
}

export function updateSession(id: string, change: (s: LoggingSession) => LoggingSession): LoggingSession | null {
  const s = readSession(id);
  if (!s) return null;
  const next = change(s);
  if (next !== s) write(next);
  return next;
}

/** Records a successful action once, whether it was new or a returned duplicate of the same tap. */
export function recordAction(id: string, action: SessionAction): void {
  updateSession(id, (s) => (s.actions.some((a) => a.actionId === action.actionId) ? s : { ...s, actions: [...s.actions, action] }));
}

/** After a restore or Delete all: the session's actions can no longer be undone or counted. */
export function resetForEpoch(id: string, epoch: string): void {
  updateSession(id, (s) => (s.epoch === epoch ? s : { ...s, epoch, actions: [] }));
}

/** Called by the screen that opens search, just before it navigates, to remember where to come back to. */
export function rememberOrigin(origin: SessionOrigin): void {
  memoryOrigin = origin;
  try {
    storage()?.setItem(PENDING_ORIGIN, JSON.stringify(origin));
  } catch {
    // Memory copy is enough for this page.
  }
}

function takePendingOrigin(): SessionOrigin | null {
  let origin = memoryOrigin;
  memoryOrigin = null;
  const st = storage();
  const raw = st?.getItem(PENDING_ORIGIN);
  st?.removeItem(PENDING_ORIGIN);
  if (!origin && raw) {
    try {
      origin = JSON.parse(raw) as SessionOrigin;
    } catch {
      origin = null;
    }
  }
  return origin;
}

export function startSession(params: { epoch: string; pinnedDate: string; fallback: SessionOrigin; newId?: () => string }): LoggingSession {
  const pending = takePendingOrigin();
  const origin = pending && pending.kind === params.fallback.kind ? pending : params.fallback;
  const s: LoggingSession = {
    id: (params.newId ?? (() => crypto.randomUUID()))(),
    epoch: params.epoch,
    origin,
    pinnedDate: params.pinnedDate,
    text: '',
    tab: 'recent',
    startedAt: Date.now(),
    actions: [],
  };
  write(s);
  return s;
}

/**
 * The latest session whose origin is this history entry, if any: the person has come back from it.
 * (Opening search twice from the same screen gives two sessions with the same origin.)
 */
export function sessionForOrigin(key: string): LoggingSession | null {
  const st = storage();
  if (st) {
    for (let i = 0; i < st.length; i++) {
      const k = st.key(i);
      if (k?.startsWith(PREFIX)) readSession(k.slice(PREFIX.length));
    }
  }
  let found: LoggingSession | null = null;
  for (const s of memory.values()) if (s.origin.key === key && (!found || s.startedAt >= found.startedAt)) found = s;
  return found;
}

/**
 * Where Log returns to (approved 19 Dec, decision 4): the last destination whose entries still exist,
 * else the origin's own date and meal. `live` is the set of the session's action ids that still have
 * entries in storage.
 */
export function lastDestination(s: LoggingSession, live: ReadonlySet<string>): SessionAction | null {
  for (let i = s.actions.length - 1; i >= 0; i--) if (live.has(s.actions[i].actionId)) return s.actions[i];
  return null;
}

/** For tests: forget every session in memory. */
export function clearSessionsForTests(): void {
  memory.clear();
  memoryOrigin = null;
  listeners.clear();
}
