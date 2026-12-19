import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { getGoals, getSettings } from '../../storage/index.ts';
import { logFood, renderApp, setProfile, testDb, TODAY } from '../../app/testing/renderApp.tsx';

afterEach(cleanup);

describe('Profile', () => {
  it('offers sample data only in preview builds', async () => {
    const { db, ctx } = await testDb();
    await setProfile(db, ctx);
    await renderApp(db, '/profile');
    await screen.findByRole('heading', { name: 'Data on this device' });
    expect(screen.queryByRole('button', { name: 'Load sample data' })).toBeNull();
  });

  it('saves a typed target and keeps calorie data when calories are hidden', async () => {
    const { db, ctx } = await testDb();
    await setProfile(db, ctx, { nutrients: ['protein'] });
    await renderApp(db, '/profile');
    const group = await screen.findByRole('radiogroup', { name: 'Protein target type' });
    fireEvent.click(within(group).getByRole('radio', { name: 'Minimum' }));
    fireEvent.change(screen.getByLabelText('At least'), { target: { value: '120' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save targets' }));
    await waitFor(async () => expect((await getGoals(db)).targets).toEqual({ protein: { type: 'minimum', min: 120 } }));

    fireEvent.click(screen.getByRole('switch', { name: /Show calories/ }));
    await waitFor(async () => expect((await getSettings(db)).calorieVisibility).toBe(false));
  });

  it('deletes all data only after confirmation, then returns to onboarding', async () => {
    const { db, ctx } = await testDb();
    await setProfile(db, ctx, { nutrients: ['protein'] });
    await logFood(db, ctx, 'sr:171477', { quantity: 100, unit: { kind: 'grams', measured: 'weighed' } }, 'lunch', TODAY);
    await renderApp(db, '/profile');
    fireEvent.click(await screen.findByRole('button', { name: 'Delete all data' }));
    const sheet = await screen.findByRole('dialog', { name: 'Delete all data?' });
    expect(await db.entries.count()).toBe(1);
    fireEvent.click(within(sheet).getByRole('button', { name: 'Delete all data' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Your goal' })).toBeTruthy();
    expect(await db.entries.count()).toBe(0);
  });
});
