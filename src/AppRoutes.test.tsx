import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, screen } from '@testing-library/react';
import { renderApp, setProfile, testDb } from './app/testing/renderApp.tsx';

afterEach(cleanup);

describe('AppRoutes', () => {
  it('opens onboarding on first launch, whatever the path', async () => {
    const { db } = await testDb();
    await renderApp(db, '/progress');
    expect(await screen.findByRole('heading', { level: 1, name: 'Your goal' })).toBeTruthy();
  });

  it('opens Home once onboarding is done', async () => {
    const { db, ctx } = await testDb();
    await setProfile(db, ctx);
    await renderApp(db, '/');
    expect(await screen.findByRole('heading', { level: 1, name: 'Today' })).toBeTruthy();
  });

  it('renders not found with the requested path for unknown routes', async () => {
    const { db, ctx } = await testDb();
    await setProfile(db, ctx);
    await renderApp(db, '/some/deep/link');
    expect((await screen.findByTestId('not-found-path')).textContent).toBe('/some/deep/link');
  });
});
