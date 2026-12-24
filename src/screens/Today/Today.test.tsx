import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, screen } from '@testing-library/react';
import { addCustomBar, logFood, renderApp, setProfile, testDb, TODAY } from '../../app/testing/renderApp.tsx';

afterEach(cleanup);

const CHICKEN = 'sr:171477';
const RICE = 'sr:169704';

describe('Home', () => {
  it('stays useful with no priorities: an invitation, no numbers', async () => {
    const { db, ctx } = await testDb();
    await setProfile(db, ctx);
    await renderApp(db, '/');
    expect(await screen.findByText(/Choose nutrients to see how today’s food adds up|Choose nutrients to see how today's food adds up/)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Log food/ })).toBeTruthy();
  });

  it('shows a partial total as "at least", never as a complete number', async () => {
    const { db, ctx } = await testDb();
    await setProfile(db, ctx, { nutrients: ['protein', 'fiber'], targets: { fiber: { type: 'minimum', min: 30 } } });
    const bar = await addCustomBar(db, ctx);
    await logFood(db, ctx, RICE, { quantity: 100, unit: { kind: 'grams', measured: 'weighed' } }, 'lunch', TODAY);
    await logFood(db, ctx, bar, { quantity: 1, unit: { kind: 'serving' } }, 'snacks', TODAY);
    await renderApp(db, '/');
    await screen.findByText('Fiber');
    // Rice has fiber, the bar's is unknown: a lower bound with the missing count, never a full total.
    expect(document.body.textContent).toMatch(/at least 1\.\d g/i);
    expect(document.body.textContent).toMatch(/unknown for 1 food/i);
  });

  it('shows Incomplete data, not 0, when the known part is zero', async () => {
    const { db, ctx } = await testDb();
    await setProfile(db, ctx, { nutrients: ['protein', 'fiber'] });
    const bar = await addCustomBar(db, ctx);
    await logFood(db, ctx, CHICKEN, { quantity: 100, unit: { kind: 'grams', measured: 'weighed' } }, 'lunch', TODAY);
    await logFood(db, ctx, bar, { quantity: 1, unit: { kind: 'serving' } }, 'snacks', TODAY);
    await renderApp(db, '/');
    await screen.findByText('Fiber');
    expect(document.body.textContent).toMatch(/Incomplete data/);
  });

  it('hides calories everywhere when calorie visibility is off', async () => {
    const { db, ctx } = await testDb();
    await setProfile(db, ctx, { nutrients: ['energy', 'protein'] }, { calorieVisibility: false });
    await logFood(db, ctx, CHICKEN, { quantity: 100, unit: { kind: 'grams', measured: 'weighed' } }, 'lunch', TODAY);
    await renderApp(db, '/');
    await screen.findByText(/Protein/);
    expect(document.body.textContent).not.toMatch(/kcal|Calories/);
  });
});
