// Today's calendar (26 Dec 2026): a popover below the date, or a sheet where there is too little room.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { logFood, renderApp, setProfile, testDb } from '../../app/testing/renderApp.tsx';

const CHICKEN = 'sr:171477';
const grams = (n: number) => ({ quantity: n, unit: { kind: 'grams' as const, measured: 'weighed' as const } });

beforeEach(() => vi.stubGlobal('innerWidth', 393));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  document.documentElement.style.fontSize = '';
  window.sessionStorage.clear();
});

// Today is Friday 18 December 2026. Food is logged on the 16th.
async function open(path = '/') {
  const { db, ctx } = await testDb();
  await setProfile(db, ctx);
  await logFood(db, ctx, CHICKEN, grams(100), 'lunch', '2026-12-16');
  await renderApp(db, path);
  const date = await screen.findByRole('button', { name: /choose a date$/ });
  fireEvent.click(date);
  return { date: () => screen.getByRole('button', { name: /choose a date$/ }), calendar: await screen.findByRole('dialog', { name: 'Choose a date' }) };
}
const closed = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

describe('the calendar below the date', () => {
  it('marks the chosen date, today and dates with food, each in words too, and offers no future date', async () => {
    const { calendar, date } = await open('/?date=2026-12-15');
    expect(date().getAttribute('aria-expanded')).toBe('true');
    const day = (name: RegExp) => within(calendar).getByRole('button', { name }) as HTMLButtonElement;
    expect(day(/^Tuesday 15 December, No entries/).getAttribute('aria-pressed')).toBe('true');
    expect(day(/^Friday 18 December, today, No entries/).getAttribute('aria-pressed')).toBe('false');
    expect(within(calendar).getAllByTestId('today-dot')).toHaveLength(1);
    await waitFor(() => expect(day(/^Wednesday 16 December, Logged/)).toBeTruthy());
    expect(day(/^Saturday 19 December, future date/).disabled).toBe(true);
    expect((within(calendar).getByRole('button', { name: 'Next month' }) as HTMLButtonElement).disabled).toBe(true);
    // Opens on the chosen date, and arrow keys move from there.
    expect(document.activeElement).toBe(day(/^Tuesday 15 December/));
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(day(/^Wednesday 16 December/));
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(day(/^Wednesday 16 December/)); // the 23rd is in the future
  });

  it('a past date with no food can be chosen: the calendar closes, the day changes and the date has focus', async () => {
    const { calendar, date } = await open();
    expect(within(calendar).queryByRole('button', { name: 'Go to today' })).toBeNull();
    fireEvent.click(within(calendar).getByRole('button', { name: 'Previous month' }));
    fireEvent.click(await within(calendar).findByRole('button', { name: /^Tuesday 10 November, No entries/ }));
    await closed();
    expect(await screen.findByRole('heading', { level: 1, name: 'Tue' })).toBeTruthy();
    expect(date().textContent).toContain('Tue, 10 November');
    expect(document.activeElement).toBe(date());
  });

  it('Go to today comes back from a past day', async () => {
    const { calendar } = await open('/?date=2026-11-10');
    fireEvent.click(within(calendar).getByRole('button', { name: 'Go to today' }));
    await closed();
    expect(await screen.findByRole('heading', { level: 1, name: 'Today' })).toBeTruthy();
  });

  it.each([
    ['Escape', () => fireEvent.keyDown(document.activeElement!, { key: 'Escape' })],
    ['a tap outside', () => fireEvent.click(screen.getByTestId('popover-outside'))],
    ['a tap on the title', () => fireEvent.click(screen.getByRole('heading', { level: 1 }))],
    ['the date again', () => fireEvent.click(screen.getByRole('button', { name: /choose a date$/ }))],
    ['Back', () => window.history.back()],
  ])('%s closes it, keeps the day and returns focus to the date', async (_, dismiss) => {
    const { date } = await open('/?date=2026-12-15');
    dismiss();
    await closed();
    expect(date().textContent).toContain('Tue, 15 December');
    expect(date().getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(date());
  });

  it('moving focus on to another control closes it and leaves focus there', async () => {
    await open();
    const profile = screen.getByRole('button', { name: 'Profile' });
    profile.focus();
    await closed();
    expect(document.activeElement).toBe(profile);
  });

  it.each([
    ['a narrow phone', () => vi.stubGlobal('innerWidth', 320)],
    ['200% text', () => (document.documentElement.style.fontSize = '32px')],
  ])('on %s it is a bottom sheet with the same calendar', async (_, small) => {
    small();
    const { db, ctx } = await testDb();
    await setProfile(db, ctx);
    await renderApp(db, '/?date=2026-12-15');
    fireEvent.click(await screen.findByRole('button', { name: /choose a date$/ }));
    const sheet = await screen.findByRole('dialog', { name: 'Date' });
    expect(within(sheet).getByRole('button', { name: /^Friday 18 December, today/ })).toBeTruthy();
    fireEvent.click(within(sheet).getByRole('button', { name: 'Go to today' }));
    await closed();
    expect(await screen.findByRole('heading', { level: 1, name: 'Today' })).toBeTruthy();
  });
});
