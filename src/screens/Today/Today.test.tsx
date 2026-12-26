import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { getSettings, setCategoryStatus, updateSettings } from '../../storage/index.ts';
import { addCustomBar, logFood, renderApp, setProfile, testDb, TODAY } from '../../app/testing/renderApp.tsx';

afterEach(() => {
  cleanup();
  window.sessionStorage.clear();
});

const CHICKEN = 'sr:171477';
const RICE = 'sr:169704';

describe('Today', () => {
  it('shows the core nutrients with no priorities chosen, never as 0 on an empty day', async () => {
    const { db, ctx } = await testDb();
    await setProfile(db, ctx);
    await renderApp(db, '/');
    const card = await screen.findByRole('region', { name: "Today's nutrition" });
    for (const name of ['Calories', 'Protein', 'Carbs', 'Fat']) expect(within(card).getByRole('button', { name: `${name} details` })).toBeTruthy();
    expect(card.textContent).toMatch(/Nothing recorded yet/);
    expect(card.textContent).not.toMatch(/\b0 (g|kcal)/);
    // Fiber is in Additional nutrients, which starts closed.
    expect(within(card).queryByRole('button', { name: 'Fiber details' })).toBeNull();
    expect(within(card).getByText('Fiber, vitamin C, vitamin D and 4 more')).toBeTruthy();
    expect(screen.queryByText(/Your focus/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Log food' })).toBeTruthy();
  });

  it('shows a partial total as "at least", never as a complete number', async () => {
    const { db, ctx } = await testDb();
    await setProfile(db, ctx, { nutrients: ['protein', 'fiber'], targets: { fiber: { type: 'minimum', min: 30 } } });
    const bar = await addCustomBar(db, ctx);
    await logFood(db, ctx, RICE, { quantity: 100, unit: { kind: 'grams', measured: 'weighed' } }, 'lunch', TODAY);
    await logFood(db, ctx, bar, { quantity: 1, unit: { kind: 'serving' } }, 'snacks', TODAY);
    await renderApp(db, '/');
    fireEvent.click(await screen.findByRole('button', { name: 'Additional nutrients' }));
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
    fireEvent.click(await screen.findByRole('button', { name: 'Additional nutrients' }));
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
  it('opens a meal card to its foods, and keeps it open when the person comes back', async () => {
    const { db, ctx } = await testDb();
    await setProfile(db, ctx);
    await logFood(db, ctx, CHICKEN, { quantity: 100, unit: { kind: 'grams', measured: 'weighed' } }, 'lunch', TODAY);
    const first = await renderApp(db, '/');
    const lunch = async () => within(await screen.findByRole('region', { name: 'Lunch' }));
    expect((await lunch()).queryByRole('button', { name: /Chicken/ })).toBeNull();
    // Calories, protein, carbs and fat, as in the summary.
    expect((await screen.findByRole('region', { name: 'Lunch' })).textContent).toMatch(/1 food.*kcal.*protein.*carbs.*fat/);
    fireEvent.click((await lunch()).getByRole('button', { name: 'Lunch' }));
    expect((await lunch()).getByRole('button', { name: /Chicken/ })).toBeTruthy();
    first.unmount();
    await renderApp(db, '/');
    fireEvent.click((await lunch()).getByRole('button', { name: /Chicken/ }));
    const sheet = await screen.findByRole('dialog', { name: 'Edit entry' });
    fireEvent.click(within(sheet).getByRole('button', { name: 'All nutrients' }));
    expect(within(sheet).getByText('Vitamin B12')).toBeTruthy();
  });

  it('shows a past day from its own entries, and old Log links open it', async () => {
    const { db, ctx } = await testDb();
    await setProfile(db, ctx, { nutrients: ['protein'] });
    await logFood(db, ctx, CHICKEN, { quantity: 100, unit: { kind: 'grams', measured: 'weighed' } }, 'dinner', '2026-12-16');
    await renderApp(db, '/log?date=2026-12-16');
    expect(await screen.findByRole('heading', { level: 1, name: 'Wed' })).toBeTruthy();
    expect((await screen.findByRole('region', { name: 'Dinner' })).textContent).toMatch(/1 food/);
    expect(screen.getByRole('button', { name: 'Log food for Wed' })).toBeTruthy();
    expect(screen.queryByText(/Your focus/)).toBeNull();
    expect(screen.getAllByRole('link').map((l) => l.textContent)).toEqual(['Today', 'My Menu', 'Progress']);
  });

  it('lets the person choose Additional nutrients, and keeps the choice', async () => {
    const { db, ctx } = await testDb();
    await setProfile(db, ctx);
    await renderApp(db, '/');
    fireEvent.click(await screen.findByRole('button', { name: 'Additional nutrients' }));
    fireEvent.click(screen.getByRole('button', { name: 'Choose nutrients' }));
    const sheet = await screen.findByRole('dialog', { name: 'Additional nutrients' });
    fireEvent.click(within(sheet).getByRole('button', { name: 'Fiber' }));
    fireEvent.click(within(sheet).getByRole('button', { name: 'Zinc' }));
    fireEvent.click(within(sheet).getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('button', { name: 'Zinc details' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Fiber details' })).toBeNull();
    expect((await getSettings(db)).additionalNutrients).toEqual(['vitaminC', 'vitaminD', 'calcium', 'iron', 'magnesium', 'potassium', 'zinc']);
  });

  it('opens any nutrient on its own details, followed or not', async () => {
    const { db, ctx } = await testDb();
    await setProfile(db, ctx, { nutrients: ['protein'] });
    await logFood(db, ctx, RICE, { quantity: 100, unit: { kind: 'grams', measured: 'weighed' } }, 'lunch', TODAY);
    await renderApp(db, '/');
    fireEvent.click(await screen.findByRole('button', { name: 'Additional nutrients' }));
    fireEvent.click(screen.getByRole('button', { name: 'Magnesium details' }));
    expect((await screen.findByRole('button', { name: 'Magnesium', pressed: true }))).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Vitamins' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Minerals' })).toBeTruthy();
  });

  it('keeps a hidden or deleted meal on days that have food in it, and nowhere else', async () => {
    const { db, ctx } = await testDb();
    await setProfile(db, ctx);
    await logFood(db, ctx, CHICKEN, { quantity: 100, unit: { kind: 'grams', measured: 'weighed' } }, 'snacks', TODAY);
    const s = await getSettings(db);
    await updateSettings(db, ctx, s.rev, { categories: setCategoryStatus(setCategoryStatus(s.categories, 'snacks', 'deleted'), 'breakfast', 'hidden') });
    await renderApp(db, '/');
    const snacks = await screen.findByRole('region', { name: 'Snacks' });
    expect(within(snacks).queryByRole('button', { name: /Add food/ })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Breakfast' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Previous day' }));
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Snacks' })).toBeNull());
    expect(await screen.findByRole('region', { name: 'Lunch' })).toBeTruthy();
  });
});
