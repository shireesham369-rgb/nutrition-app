// Logging sessions: origin, pinned date, actions recorded once, epoch reset and the Log return target.
import { afterEach, describe, expect, it } from 'vitest';
import { clearSessionsForTests, lastDestination, readSession, recordAction, rememberOrigin, resetForEpoch, sessionForOrigin, startSession, updateSession } from './session.ts';

afterEach(() => {
  clearSessionsForTests();
  window.sessionStorage.clear();
});

const fallback = { kind: 'today' as const, path: '/', key: null, opener: null };

describe('logging sessions', () => {
  it('starts with the origin the opening screen remembered, and survives a reload of the page', () => {
    rememberOrigin({ kind: 'today', path: '/?date=2026-12-16', key: 'k1', opener: 'Add food to Lunch' });
    const s = startSession({ epoch: 'e1', pinnedDate: '2026-12-18', fallback, newId: () => 's1' });
    expect(s.origin).toEqual({ kind: 'today', path: '/?date=2026-12-16', key: 'k1', opener: 'Add food to Lunch' });
    expect(s.pinnedDate).toBe('2026-12-18');
    clearSessionsForTests(); // a reload: memory is gone, sessionStorage stays
    expect(readSession('s1')?.origin.key).toBe('k1');
    expect(sessionForOrigin('k1')?.id).toBe('s1');
  });

  it('uses the fallback origin when search was opened from a link, or from another kind of screen', () => {
    rememberOrigin({ kind: 'menu', path: '/menu', key: 'k2', opener: 'Log food' });
    const s = startSession({ epoch: 'e1', pinnedDate: '2026-12-18', fallback, newId: () => 's2' });
    expect(s.origin).toEqual(fallback);
    // A pending origin is used once only.
    expect(startSession({ epoch: 'e1', pinnedDate: '2026-12-18', fallback: { ...fallback, kind: 'today', path: '/' }, newId: () => 's3' }).origin.key).toBeNull();
  });

  it('records each successful action once, even when its retry returns the same result', () => {
    startSession({ epoch: 'e1', pinnedDate: '2026-12-18', fallback, newId: () => 's1' });
    recordAction('s1', { actionId: 'a1', meal: 'lunch', date: '2026-12-18' });
    recordAction('s1', { actionId: 'a1', meal: 'lunch', date: '2026-12-18' });
    recordAction('s1', { actionId: 'a2', meal: 'dinner', date: '2026-12-16' });
    expect(readSession('s1')!.actions.map((a) => a.actionId)).toEqual(['a1', 'a2']);
  });

  it('a restore or Delete all (new epoch) clears the actions, so nothing stale can be counted or undone', () => {
    startSession({ epoch: 'e1', pinnedDate: '2026-12-18', fallback, newId: () => 's1' });
    recordAction('s1', { actionId: 'a1', meal: 'lunch', date: '2026-12-18' });
    resetForEpoch('s1', 'e1');
    expect(readSession('s1')!.actions).toHaveLength(1);
    resetForEpoch('s1', 'e2');
    expect(readSession('s1')).toMatchObject({ epoch: 'e2', actions: [] });
  });

  it('the Log return target is the last destination that still has entries, else none', () => {
    startSession({ epoch: 'e1', pinnedDate: '2026-12-18', fallback, newId: () => 's1' });
    recordAction('s1', { actionId: 'a1', meal: 'lunch', date: '2026-12-18' });
    recordAction('s1', { actionId: 'a2', meal: 'dinner', date: '2026-12-16' });
    const s = readSession('s1')!;
    expect(lastDestination(s, new Set(['a1', 'a2']))).toMatchObject({ meal: 'dinner', date: '2026-12-16' });
    // The dinner add was undone: back to where the lunch went.
    expect(lastDestination(s, new Set(['a1']))).toMatchObject({ meal: 'lunch', date: '2026-12-18' });
    expect(lastDestination(s, new Set())).toBeNull();
  });

  it('keeps the search text and tab', () => {
    startSession({ epoch: 'e1', pinnedDate: '2026-12-18', fallback, newId: () => 's1' });
    updateSession('s1', (s) => ({ ...s, text: 'rice', tab: 'menu' }));
    clearSessionsForTests();
    expect(readSession('s1')).toMatchObject({ text: 'rice', tab: 'menu' });
  });
});
