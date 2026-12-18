import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { AppRoutes } from './AppRoutes';

afterEach(cleanup);

describe('AppRoutes', () => {
  it('renders the placeholder at the root', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <AppRoutes />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: 'Nutrition app' })).toBeTruthy();
  });

  it('renders not found with the requested path for unknown routes', () => {
    render(
      <MemoryRouter initialEntries={['/some/deep/link']}>
        <AppRoutes />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('not-found-path').textContent).toBe('/some/deep/link');
  });
});
