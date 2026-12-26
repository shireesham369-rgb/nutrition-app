// Logging sessions in food search (M6): duplicates with fast and slow writes, retries with the same
// action, Already logged and Add again, Undo of one action, the counter, Done, Recent in [Meal] and
// saved-meal order.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { createMenuItem, entriesForDate, entriesForMeal, readState, type NutritionDb } from '../../storage/index.ts';
import { clearSessionsForTests } from '../../app/session.ts';
import { REPEAT_GUARD_MS } from '../../app/useLogAction.ts';
import { dayNutrition } from '../../app/entries.ts';
import { logFood, renderApp, setProfile, testDb, TODAY } from '../../app/testing/renderApp.tsx';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  clearSessionsForTests();
  window.sessionStorage.clear();
});

const RICE = 'sr:169704';
const CHICKEN = 'sr:171477';
const grams = (n: number) => ({ quantity: n, unit: { kind: 'grams' as const, measured: 'weighed' as const } });

async function setup() {
  const { db, ctx } = await testDb();
  await setProfile(db, ctx, { nutrients: ['protein'] });
  await logFood(db, ctx, RICE, grams(150), 'lunch', '2026-12-16');
  await logFood(db, ctx, CHICKEN, grams(120), 'dinner', '2026-12-16');
  return { db, ctx };
}

const quickAdd = (name: RegExp) => screen.findByRole('button', { name });

/** Moves the clock the quick-add repeat guard reads (performance.now) forward, as time passing would. */
function guardClock() {
  let offset = 0;
  const real = performance.now.bind(performance);
  vi.spyOn(performance, 'now').mockImplementation(() => real() + offset);
  return { pass: (ms = REPEAT_GUARD_MS + 100) => void (offset += ms) };
}

/** Makes every storage write take `ms` longer (the action id hash is part of each write). */
function slowWrites(ms: number) {
  const digest = crypto.subtle.digest.bind(crypto.subtle);
  vi.spyOn(crypto.subtle, 'digest').mockImplementation(async (...args: Parameters<typeof digest>) => {
    await new Promise((r) => setTimeout(r, ms));
    return digest(...args);
  });
}
const lunchToday = (db: NutritionDb) => entriesForMeal(db, TODAY, 'lunch');

describe('quick add in a session', () => {
  it('a rapid double tap creates one entry (fast write), then shows "1 added" and Done', async () => {
    const { db } = await setup();
    await renderApp(db, '/log-food?meal=lunch&from=home');
    const plus = await quickAdd(/Quick add Rice, brown/);
    fireEvent.click(plus);
    fireEvent.click(plus);
    expect(await screen.findByText('1 added')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Done' })).toBeTruthy();
    expect(await lunchToday(db)).toHaveLength(1);
  });

  it('a rapid double tap creates one entry when the write is slow', async () => {
    const { db } = await setup();
    const digest = crypto.subtle.digest.bind(crypto.subtle);
    vi.spyOn(crypto.subtle, 'digest').mockImplementation(async (...args: Parameters<typeof digest>) => {
      await new Promise((r) => setTimeout(r, 300));
      return digest(...args);
    });
    await renderApp(db, '/log-food?meal=lunch&from=home');
    const plus = await quickAdd(/Quick add Rice, brown/);
    fireEvent.click(plus);
    await act(() => new Promise((r) => setTimeout(r, 50)));
    expect((plus as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(plus);
    expect(await screen.findByText('1 added', {}, { timeout: 3000 })).toBeTruthy();
    expect(await lunchToday(db)).toHaveLength(1);
  });

  it('Done and the counter appear only after the first successful add', async () => {
    const { db } = await setup();
    await renderApp(db, '/log-food?meal=lunch&from=home');
    await quickAdd(/Quick add Rice, brown/);
    expect(screen.queryByRole('button', { name: 'Done' })).toBeNull();
  });

  it('adding the same food again on purpose creates a second entry, after "Already logged" and "Add again"', async () => {
    const { db } = await setup();
    const clock = guardClock();
    await renderApp(db, '/log-food?meal=lunch&from=home');
    fireEvent.click(await quickAdd(/Quick add Rice, brown/));
    expect((await screen.findAllByText(/Already logged in Lunch/)).length).toBeGreaterThan(0);
    clock.pass();
    fireEvent.click(await quickAdd(/Add Rice, brown.* again/));
    expect(await screen.findByText('2 added')).toBeTruthy();
    expect(await lunchToday(db)).toHaveLength(2);
  });

  it('Undo removes exactly the entries of its action, and the counter follows', async () => {
    const { db } = await setup();
    await renderApp(db, '/log-food?meal=lunch&from=home');
    fireEvent.click(await quickAdd(/Quick add Rice, brown/));
    await screen.findByText('1 added');
    fireEvent.click(await quickAdd(/Quick add Chicken/));
    await screen.findByText('2 added');
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(await screen.findByText('1 added')).toBeTruthy();
    expect(await screen.findByText(/Removed Chicken/)).toBeTruthy();
    expect((await lunchToday(db)).map((e) => e.foodKey)).toEqual([RICE]);
  });

  it('a failed write offers Try again, which reuses the same action and counts it once', async () => {
    const { db } = await setup();
    const digest = crypto.subtle.digest.bind(crypto.subtle);
    let calls = 0;
    const payloads: string[] = [];
    vi.spyOn(crypto.subtle, 'digest').mockImplementation(async (algorithm, data) => {
      payloads.push(new TextDecoder().decode(data as ArrayBuffer));
      if (++calls === 1) throw new Error('disk busy');
      return digest(algorithm, data);
    });
    await renderApp(db, '/log-food?meal=lunch&from=home');
    fireEvent.click(await quickAdd(/Quick add Rice, brown/));
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('1 added')).toBeTruthy();
    expect(payloads[0]).toBe(payloads[1]);
    expect(await lunchToday(db)).toHaveLength(1);
  });

  it('Done returns to the screen search was opened from, adding and removing nothing', async () => {
    const { db } = await setup();
    await renderApp(db, '/log-food?meal=lunch&from=home');
    fireEvent.click(await quickAdd(/Quick add Rice, brown/));
    fireEvent.click(await screen.findByRole('button', { name: 'Done' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Today' })).toBeTruthy();
    expect(await entriesForDate(db, TODAY)).toHaveLength(1);
  });

  describe('repeat guard (owner decision, 20 Dec): a second tap on the same quick add within 500 ms', () => {
    for (const [label, delay] of [['fast write', 0], ['slow write', 300]] as const) {
      it(`is ignored after the first write has finished (${label}); after the window it adds, the counter is right and Undo removes only that add`, async () => {
        const { db } = await setup();
        const clock = guardClock();
        if (delay) slowWrites(delay);
        await renderApp(db, '/log-food?meal=lunch&from=home');
        fireEvent.click(await quickAdd(/Quick add Rice, brown/));
        expect(await screen.findByText('1 added', {}, { timeout: 3000 })).toBeTruthy();
        // The first write is saved; the double tap's second tap lands now, inside the window.
        fireEvent.click(await quickAdd(/Add Rice, brown.* again/));
        await act(() => new Promise((r) => setTimeout(r, delay + 100)));
        expect(screen.getByText('1 added')).toBeTruthy();
        const kept = await lunchToday(db);
        expect(kept).toHaveLength(1);

        // On purpose, after the window: a second entry, counted once.
        clock.pass();
        fireEvent.click(await quickAdd(/Add Rice, brown.* again/));
        expect(await screen.findByText('2 added', {}, { timeout: 3000 })).toBeTruthy();
        const both = await lunchToday(db);
        expect(both).toHaveLength(2);
        expect(new Set(both.map((e) => e.actionId)).size).toBe(2);

        // Undo removes exactly the second add.
        fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
        expect(await screen.findByText('1 added', {}, { timeout: 3000 })).toBeTruthy();
        expect((await lunchToday(db)).map((e) => e.actionId)).toEqual([kept[0].actionId]);
      });
    }

    it('never blocks a different food', async () => {
      const { db } = await setup();
      guardClock();
      await renderApp(db, '/log-food?meal=lunch&from=home');
      fireEvent.click(await quickAdd(/Quick add Rice, brown/));
      await screen.findByText('1 added');
      fireEvent.click(await quickAdd(/Quick add Chicken/));
      expect(await screen.findByText('2 added')).toBeTruthy();
      expect((await lunchToday(db)).map((e) => e.foodKey).sort()).toEqual([CHICKEN, RICE].sort());
    });
  });

  it('a restore or Delete all removes stale Undo and resets the counter', async () => {
    const { db } = await setup();
    await renderApp(db, '/log-food?meal=lunch&from=home');
    fireEvent.click(await quickAdd(/Quick add Rice, brown/));
    await screen.findByText('1 added');
    // What a restore does to this tab: a new epoch, and the data replaced.
    await act(async () => {
      const state = await readState(db);
      await db.transaction('rw', [db.entries, db.meta], async () => {
        await db.entries.clear();
        await db.meta.put({ ...state, epoch: 'restored-epoch' });
      });
    });
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull());
    await waitFor(() => expect(screen.queryByText('1 added')).toBeNull());
    expect(await screen.findByText(/can no longer be undone/)).toBeTruthy();
  });
});

describe('a control that goes away after adding', () => {
  /** Taps for as long as the control is on screen, so a tap also lands after the write and before it leaves. */
  async function tapUntilGone(button: HTMLElement) {
    for (let i = 0; i < 400 && button.isConnected; i++) {
      fireEvent.click(button);
      await new Promise((r) => setTimeout(r, 0));
    }
    expect(button.isConnected).toBe(false);
  }

  it('Repeat adds the earlier meal once', async () => {
    const { db } = await setup();
    await renderApp(db, '/log-food?meal=lunch&from=home');
    fireEvent.click(await screen.findByRole('button', { name: /^Repeat Lunch from/ }));
    const repeat = await within(await screen.findByRole('dialog')).findByRole('button', { name: 'Repeat' });
    await waitFor(() => expect((repeat as HTMLButtonElement).disabled).toBe(false));
    await tapUntilGone(repeat);
    expect(await lunchToday(db)).toHaveLength(1);
  });

  it('Add on Food details adds once', async () => {
    const { db } = await setup();
    await renderApp(db, `/log-food/food/${encodeURIComponent(RICE)}?meal=lunch`);
    const add = await screen.findByRole('button', { name: 'Add to Lunch' });
    await waitFor(() => expect((add as HTMLButtonElement).disabled).toBe(false));
    await tapUntilGone(add);
    expect(await lunchToday(db)).toHaveLength(1);
  });

  it('Add on a saved meal adds once', async () => {
    const { db, ctx } = await setup();
    await createMenuItem(db, ctx, 'menu:meal-1', { kind: 'meal', name: 'Rice bowl', data: { tags: [], items: [{ ref: RICE, amount: grams(100) }] } });
    await renderApp(db, '/log-food?meal=lunch&from=home');
    fireEvent.click(await screen.findByRole('radio', { name: 'My Menu' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Log Rice bowl' }));
    await tapUntilGone(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Add to Lunch' }));
    expect(await lunchToday(db)).toHaveLength(1);
  });

  it('rapid taps on Repeat leave every daily nutrient total as one repeat makes it', async () => {
    const { db, ctx } = await setup();
    await logFood(db, ctx, CHICKEN, grams(120), 'lunch', '2026-12-16');
    const once = dayNutrition(await entriesForMeal(db, '2026-12-16', 'lunch'), '2026-12-16').nutrition!;
    await renderApp(db, '/log-food?meal=lunch&from=home');
    fireEvent.click(await screen.findByRole('button', { name: /^Repeat Lunch from/ }));
    const repeat = await within(await screen.findByRole('dialog')).findByRole('button', { name: 'Repeat' });
    await waitFor(() => expect((repeat as HTMLButtonElement).disabled).toBe(false));
    await tapUntilGone(repeat);
    const day = await entriesForDate(db, TODAY);
    expect(day.map((e) => e.foodKey).sort()).toEqual([CHICKEN, RICE].sort());
    expect(new Set(day.map((e) => e.actionId)).size).toBe(1);
    expect(once.energy.value).toBeGreaterThan(0);
    expect(dayNutrition(day, TODAY).nutrition).toEqual(once);
    expect(await screen.findByText('2 added')).toBeTruthy();
  });

  it('opened again on purpose, Repeat adds again', async () => {
    const { db } = await setup();
    await renderApp(db, '/log-food?meal=lunch&from=home');
    for (const name of ['Repeat', 'Add again']) {
      fireEvent.click(await screen.findByRole('button', { name: /^Repeat Lunch from/ }));
      const button = await within(await screen.findByRole('dialog')).findByRole('button', { name });
      await waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(false));
      await tapUntilGone(button);
    }
    expect(await lunchToday(db)).toHaveLength(2);
  });

  it('after a failed save the sheet stays, and Repeat works again', async () => {
    const { db } = await setup();
    await renderApp(db, '/log-food?meal=lunch&from=home');
    fireEvent.click(await screen.findByRole('button', { name: /^Repeat Lunch from/ }));
    const repeat = await within(await screen.findByRole('dialog')).findByRole('button', { name: 'Repeat' });
    await waitFor(() => expect((repeat as HTMLButtonElement).disabled).toBe(false));
    vi.spyOn(crypto.subtle, 'digest').mockRejectedValueOnce(new Error('disk busy'));
    fireEvent.click(repeat);
    await screen.findByRole('button', { name: 'Try again' });
    expect(repeat.isConnected).toBe(true);
    expect(await lunchToday(db)).toHaveLength(0);
    await tapUntilGone(repeat);
    expect(await lunchToday(db)).toHaveLength(1);
  });
});

describe('history ordering', () => {
  it('lists Recent in [Meal] before Recent, following the session meal', async () => {
    const { db } = await setup();
    await renderApp(db, '/log-food?meal=dinner&from=home');
    const inMeal = await screen.findByRole('heading', { name: 'Recent in Dinner' });
    const recent = screen.getByRole('heading', { name: 'Recent' });
    expect(inMeal.compareDocumentPosition(recent) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole('button', { name: /Quick add Chicken/ }).compareDocumentPosition(recent) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('saved meals (M6-1)', () => {
  it('logs the foods of a saved meal in the saved order, and names excluded foods', async () => {
    const { db, ctx } = await testDb();
    await setProfile(db, ctx, { nutrients: ['protein'] });
    const order = ['sr:171705', CHICKEN, 'sr:171287', RICE];
    await createMenuItem(db, ctx, 'menu:meal-1', {
      kind: 'meal',
      name: 'Big lunch',
      data: { tags: ['breakfast'], items: [...order.map((ref) => ({ ref, amount: grams(100) })), { ref: 'menu:gone', amount: { quantity: 1, unit: { kind: 'serving' as const } } }] },
    });
    await renderApp(db, '/log-food?meal=dinner&from=home');
    fireEvent.click(await screen.findByRole('radio', { name: 'My Menu' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Log Big lunch' }));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByText(/Not included: A saved food \(this saved item was deleted\)/)).toBeTruthy();
    fireEvent.click(within(sheet).getByRole('button', { name: 'Add to Dinner' }));
    expect(await screen.findByText('4 added')).toBeTruthy();
    expect((await entriesForMeal(db, TODAY, 'dinner')).map((e) => e.foodKey)).toEqual(order);
  });
});

describe('Undo after a reload (M6 review, 19 Dec)', () => {
  // A reload: the page is rebuilt from the same on-device data and this tab's sessionStorage.
  async function reload(db: NutritionDb, path: string) {
    cleanup();
    clearSessionsForTests();
    await renderApp(db, path);
  }

  it('brings back the latest Undo, which removes exactly that action\'s entries', async () => {
    const { db } = await setup();
    await renderApp(db, '/log-food?meal=lunch&from=home');
    fireEvent.click(await quickAdd(/Quick add Rice, brown/));
    await screen.findByText('1 added');
    fireEvent.click(await quickAdd(/Quick add Chicken/));
    await screen.findByText('2 added');
    // The session id from this tab's storage (the test router keeps the URL in memory).
    const sid = Object.keys(window.sessionStorage).find((k) => k.startsWith('nutrition-app:session:'))!.slice('nutrition-app:session:'.length);
    await reload(db, `/log-food?meal=lunch&from=home&s=${sid}`);
    expect(await screen.findByText('2 added')).toBeTruthy();
    expect(await screen.findByText(/^Added Chicken/)).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: 'Undo' }));
    expect(await screen.findByText(/Removed Chicken/)).toBeTruthy();
    expect(await screen.findByText('1 added')).toBeTruthy();
    expect((await lunchToday(db)).map((e) => e.foodKey)).toEqual([RICE]);
  });

  it('does not bring back an Undo that was dismissed, replaced, made stale by a restore, or expired', async () => {
    const { db } = await setup();
    // Dismissed.
    await renderApp(db, '/log-food?meal=lunch&from=home');
    fireEvent.click(await quickAdd(/Quick add Rice, brown/));
    await screen.findByRole('button', { name: 'Undo' });
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    await reload(db, '/');
    await screen.findByRole('heading', { level: 1, name: 'Today' });
    await new Promise((r) => setTimeout(r, 100));
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();

    // Replaced by a plain confirmation (Undo, then "Removed …").
    await reload(db, '/log-food?meal=lunch&from=home');
    fireEvent.click(await quickAdd(/Quick add Chicken/));
    fireEvent.click(await screen.findByRole('button', { name: 'Undo' }));
    await screen.findByText(/Removed Chicken/);
    await reload(db, '/');
    await screen.findByRole('heading', { level: 1, name: 'Today' });
    await new Promise((r) => setTimeout(r, 100));
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();

    // Expired: the action's record is gone (pruned after the retry period).
    await reload(db, '/log-food?meal=lunch&from=home');
    fireEvent.click(await quickAdd(/Quick add Chicken/));
    await screen.findByRole('button', { name: 'Undo' });
    const keys = (await db.meta.toCollection().primaryKeys()) as string[];
    await act(() => db.meta.bulkDelete(keys.filter((k) => k.startsWith('action:'))));
    await reload(db, '/');
    await screen.findByRole('heading', { level: 1, name: 'Today' });
    await new Promise((r) => setTimeout(r, 100));
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();

    // Stale: a restore or Delete all changed the epoch.
    await reload(db, '/log-food?meal=lunch&from=home');
    fireEvent.click(await quickAdd(/Quick add Egg|Quick add Rice, brown/));
    await screen.findByRole('button', { name: 'Undo' });
    cleanup();
    const state = await readState(db);
    await db.meta.put({ ...state, epoch: 'restored-epoch' });
    clearSessionsForTests();
    await renderApp(db, '/');
    await screen.findByRole('heading', { level: 1, name: 'Today' });
    await new Promise((r) => setTimeout(r, 100));
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
  });
});
