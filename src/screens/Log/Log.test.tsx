// Repeat a previous meal from the Log diary (flow L; approved 19 Dec, decision 3: empty meal cards only).
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { entriesForMeal } from '../../storage/index.ts';
import { logFood, renderApp, setProfile, testDb, TODAY } from '../../app/testing/renderApp.tsx';

afterEach(cleanup);

const grams = (n: number) => ({ quantity: n, unit: { kind: 'grams' as const, measured: 'weighed' as const } });

describe('Repeat on the Log diary', () => {
  it('appears on an empty meal with an earlier meal in that slot, and copies its foods as new entries', async () => {
    const { db, ctx } = await testDb();
    await setProfile(db, ctx, { nutrients: ['protein'] });
    await logFood(db, ctx, 'sr:169704', grams(150), 'lunch', '2026-12-16');
    await logFood(db, ctx, 'sr:171287', grams(50), 'breakfast', TODAY);
    await renderApp(db, '/log');
    const repeat = await screen.findByRole('button', { name: 'Repeat Lunch from Wed, 16 Dec' });
    // Breakfast has food today: no Repeat there. Dinner has no earlier meal: no Repeat either.
    expect(screen.queryByRole('button', { name: /Repeat Breakfast/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Repeat Dinner/ })).toBeNull();
    fireEvent.click(repeat);
    await screen.findByText(/Adds 1 food to Lunch/);
    fireEvent.click(screen.getByRole('button', { name: 'Repeat' }));
    await waitFor(async () => expect(await entriesForMeal(db, TODAY, 'lunch')).toHaveLength(1));
    expect(await screen.findByText(/Repeated Lunch · 1 food/)).toBeTruthy();
    const [copy] = await entriesForMeal(db, TODAY, 'lunch');
    const [original] = await entriesForMeal(db, '2026-12-16', 'lunch');
    expect(copy.id).not.toBe(original.id);
    expect(copy.amount.grams).toBe(150);
    expect(original.rev).toBe(1);
  });

  it('disables Repeat when every food is removed, and says why', async () => {
    const { db, ctx } = await testDb();
    await setProfile(db, ctx, { nutrients: ['protein'] });
    await logFood(db, ctx, 'sr:169704', grams(150), 'lunch', '2026-12-16');
    await renderApp(db, '/log');
    fireEvent.click(await screen.findByRole('button', { name: 'Repeat Lunch from Wed, 16 Dec' }));
    fireEvent.click(await screen.findByRole('button', { name: /Remove Rice, brown/ }));
    const sheet = screen.getByRole('dialog');
    expect(within(sheet).getByText(/Nothing to repeat/)).toBeTruthy();
    expect((within(sheet).getByRole('button', { name: 'Repeat' }) as HTMLButtonElement).disabled).toBe(true);
  });
});
