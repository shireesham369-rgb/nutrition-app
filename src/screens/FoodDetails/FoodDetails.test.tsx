import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, screen } from '@testing-library/react';
import { logFood, renderApp, setProfile, testDb } from '../../app/testing/renderApp.tsx';

afterEach(cleanup);

describe('Food details', () => {
  it('previews the selected past date after adding, not today', async () => {
    const { db, ctx } = await testDb();
    await setProfile(db, ctx, { nutrients: ['protein'], targets: { protein: { type: 'minimum', min: 140 } } });
    await logFood(db, ctx, 'sr:171477', { quantity: 100, unit: { kind: 'grams', measured: 'weighed' } }, 'dinner', '2026-12-16');
    await renderApp(db, '/log-food/food/sr%3A169704?meal=lunch&date=2026-12-16');
    expect(await screen.findByText(/Wed, 16 Dec after adding/)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/Today after adding/);
  });

  it('refuses a future date in the link and uses today', async () => {
    const { db, ctx } = await testDb();
    await setProfile(db, ctx, { nutrients: ['protein'] });
    await renderApp(db, '/log-food/food/sr%3A169704?meal=lunch&date=2026-12-25');
    expect(await screen.findByText(/Today after adding/)).toBeTruthy();
  });
});
