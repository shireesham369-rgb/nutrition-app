import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, screen } from '@testing-library/react';
import { addDays } from '../../nutrition/index.ts';
import { addCustomBar, logFood, renderApp, setProfile, testDb, TODAY } from '../../app/testing/renderApp.tsx';

afterEach(cleanup);

const CHICKEN = 'sr:171477';
const grams = (q: number) => ({ quantity: q, unit: { kind: 'grams' as const, measured: 'weighed' as const } });

describe('Progress', () => {
  it('explains that patterns appear once food is logged, with no averages', async () => {
    const { db, ctx } = await testDb();
    await setProfile(db, ctx, { nutrients: ['protein'], targets: { protein: { type: 'minimum', min: 140 } } });
    await renderApp(db, '/progress');
    expect(await screen.findByText(/Patterns appear here once food is logged/)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/average logged intake/);
  });

  it('averages over logged days only: days with no entries are never counted as 0', async () => {
    const { db, ctx } = await testDb();
    await setProfile(db, ctx, { nutrients: ['protein'] });
    // 100 g and 200 g of chicken on two of the seven days: the average is over 2 days, not 7.
    await logFood(db, ctx, CHICKEN, grams(100), 'lunch', TODAY);
    await logFood(db, ctx, CHICKEN, grams(200), 'lunch', addDays(TODAY, -3));
    await renderApp(db, '/progress');
    const heading = await screen.findByText(/average logged intake/);
    expect(heading.textContent).toMatch(/^47 g average logged intake$/);
    expect(document.body.textContent).toMatch(/2 days with entries/);
  });

  it('marks an average with unknown values as a lower bound', async () => {
    const { db, ctx } = await testDb();
    await setProfile(db, ctx, { nutrients: ['protein', 'fiber'] });
    const bar = await addCustomBar(db, ctx);
    for (const d of [0, -1, -2]) await logFood(db, ctx, CHICKEN, grams(100), 'lunch', addDays(TODAY, d));
    await logFood(db, ctx, bar, { quantity: 1, unit: { kind: 'serving' } }, 'snacks', TODAY);
    await renderApp(db, '/progress');
    await screen.findByText(/average logged intake/);
    expect(document.body.textContent).toMatch(/unknown on 1 day/);
  });
});
