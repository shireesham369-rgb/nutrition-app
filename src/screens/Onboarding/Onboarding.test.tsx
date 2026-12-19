import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { getGoals, getSettings } from '../../storage/index.ts';
import { renderApp, testDb } from '../../app/testing/renderApp.tsx';

afterEach(cleanup);

describe('Onboarding', () => {
  it('Skip for now finishes at once with no goal, no nutrients and no targets', async () => {
    const { db } = await testDb();
    await renderApp(db, '/');
    fireEvent.click((await screen.findAllByRole('button', { name: 'Skip for now' }))[0]);
    expect(await screen.findByRole('heading', { level: 1, name: 'Today' })).toBeTruthy();
    const [goals, settings] = await Promise.all([getGoals(db), getSettings(db)]);
    expect(goals).toMatchObject({ goal: null, nutrients: [], targets: {} });
    expect(settings).toMatchObject({ onboardingComplete: true, calorieVisibility: true });
  });

  it('a goal only suggests nutrients; targets stay empty unless typed', async () => {
    const { db } = await testDb();
    await renderApp(db, '/');
    fireEvent.click(await screen.findByRole('radio', { name: /Build muscle/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await screen.findByRole('heading', { level: 1, name: 'Your nutrients' });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await screen.findByRole('heading', { level: 1, name: 'Targets' });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await screen.findByRole('heading', { level: 1, name: 'Calories' });
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }));
    await screen.findByRole('heading', { level: 1, name: 'Today' });
    await waitFor(async () => expect(await getGoals(db)).toMatchObject({ goal: 'build-muscle', nutrients: ['protein', 'energy', 'carbs'], targets: {} }));
  });
});
