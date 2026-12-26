// Manage meals (V2 plan F05 and A11): each change saves at once with Undo and leaves entries alone.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { entriesForDate, getSettings, setCategoryStatus, updateSettings } from '../../storage/index.ts';
import { logFood, renderApp, setProfile, testDb, TODAY } from '../../app/testing/renderApp.tsx';

afterEach(() => {
  cleanup();
  window.sessionStorage.clear();
});

const setup = async () => {
  const { db, ctx } = await testDb();
  await setProfile(db, ctx);
  await logFood(db, ctx, 'sr:171477', { quantity: 100, unit: { kind: 'grams', measured: 'weighed' } }, 'lunch', TODAY);
  await renderApp(db, '/meals');
  await screen.findByRole('heading', { level: 1, name: 'Your meals' });
  const names = async (status = 'active') => (await getSettings(db)).categories.filter((c) => c.status === status).map((c) => c.name);
  return { db, ctx, names };
};
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

describe('Manage meals', () => {
  it('adds a meal with a start time, and refuses a name already in use', async () => {
    const { db, names } = await setup();
    press('Add meal');
    const sheet = within(await screen.findByRole('dialog', { name: 'Add meal' }));
    fireEvent.change(sheet.getByLabelText('Name'), { target: { value: 'lunch' } });
    fireEvent.click(sheet.getByRole('button', { name: 'Add' }));
    expect(await sheet.findByText(/already have/)).toBeTruthy();
    fireEvent.change(sheet.getByLabelText('Name'), { target: { value: 'Pre-workout' } });
    fireEvent.change(sheet.getByLabelText('Starts at'), { target: { value: '16:30' } });
    fireEvent.click(sheet.getByRole('button', { name: 'Add' }));
    expect(await screen.findByRole('button', { name: 'Edit Pre-workout, Starts at 16:30' })).toBeTruthy();
    expect(await names()).toEqual(['Breakfast', 'Lunch', 'Dinner', 'Snacks', 'Pre-workout']);
    expect((await getSettings(db)).categories.at(-1)?.time).toBe('16:30');
  });

  it('moves a meal and undoes it', async () => {
    const { names } = await setup();
    press('Move Breakfast down');
    await waitFor(async () => expect(await names()).toEqual(['Lunch', 'Breakfast', 'Dinner', 'Snacks']));
    press('Undo');
    await waitFor(async () => expect(await names()).toEqual(['Breakfast', 'Lunch', 'Dinner', 'Snacks']));
  });

  it('archives and restores, and deletes with Undo, without touching the food logged', async () => {
    const { db, names } = await setup();
    const before = await entriesForDate(db, TODAY);
    press(/^Edit Lunch/);
    press('Archive');
    fireEvent.click(await screen.findByRole('button', { name: 'Restore Lunch' }));
    await waitFor(async () => expect(await names()).toContain('Lunch'));
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Lunch' }));
    press('Delete meal');
    // Nothing is deleted until the person confirms, and Hide is offered as the way back.
    const confirm = within(await screen.findByRole('dialog', { name: 'Delete Lunch?' }));
    expect(confirm.getByText(/once the Undo message is gone, it can't be brought back/)).toBeTruthy();
    expect(confirm.getByText(/Past days keep the Lunch name with every food, portion and total/)).toBeTruthy();
    expect(confirm.getByRole('button', { name: 'Hide instead' })).toBeTruthy();
    expect(await names('deleted')).toEqual([]);
    fireEvent.click(confirm.getByRole('button', { name: 'Delete meal' }));
    await waitFor(async () => expect(await names('deleted')).toEqual(['Lunch']));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Edit Lunch' })).toBeNull());
    expect(await entriesForDate(db, TODAY)).toEqual(before);
    press('Undo');
    expect(await screen.findByRole('button', { name: 'Edit Lunch' })).toBeTruthy();
    expect(await names()).toEqual(['Breakfast', 'Lunch', 'Dinner', 'Snacks']);
  });

  it('keeps the meal on Cancel, and hides it on Hide instead', async () => {
    const { names } = await setup();
    press('Edit Dinner');
    press('Delete meal');
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Delete Dinner?' })).getByRole('button', { name: 'Cancel' }));
    expect(await names()).toContain('Dinner');
    press('Delete meal');
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Delete Dinner?' })).getByRole('button', { name: 'Hide instead' }));
    await waitFor(async () => expect(await names('hidden')).toEqual(['Dinner']));
    expect(await names('deleted')).toEqual([]);
  });

  it('never offers to remove the last meal, and says why', async () => {
    const { db, ctx } = await setup();
    for (const id of ['breakfast', 'dinner', 'snacks']) {
      const s = await getSettings(db);
      await updateSettings(db, ctx, s.rev, { categories: setCategoryStatus(s.categories, id, 'hidden') });
    }
    await screen.findByRole('button', { name: 'Edit Snacks, Hidden' });
    press('Edit Lunch');
    expect(await screen.findByText(/Lunch is the only meal on Today, so it can't be hidden, archived or deleted/)).toBeTruthy();
    for (const name of ['Hide', 'Archive', 'Delete meal']) expect(screen.queryByRole('button', { name })).toBeNull();
  });
});
