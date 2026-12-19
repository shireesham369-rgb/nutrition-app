import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { FoodRow } from './FoodRow.tsx';
import { part, unknown, value } from '../shared/testing.ts';

afterEach(cleanup);

describe('FoodRow', () => {
  const long = 'Chicken breast, grilled, skinless, with lemon, garlic and rosemary marinade';

  it('keeps the full name available when it is visually truncated', () => {
    render(<FoodRow name={long} amount="150 g" onSelect={() => {}} />);
    expect(screen.getByRole('button', { name: new RegExp(long.replace(/[,]/g, '.')) })).toBeTruthy();
    expect(screen.getByTitle(long).textContent).toBe(long);
  });

  it('marks an estimated portion in words', () => {
    render(<FoodRow name="Salad" amount="1 bowl" estimated />);
    expect(screen.getByText(/estimated portion/)).toBeTruthy();
  });

  it('hides calories and never shows unknown as zero', () => {
    const { container } = render(<FoodRow name="Salad" amount="1 bowl" showCalories={false} values={[part('energy', value(120)), part('fiber', unknown())]} />);
    expect(container.textContent).not.toMatch(/kcal/);
    expect(container.textContent).toContain('fiber unknown');
  });

  it('has a named quick add', () => {
    const add = vi.fn();
    render(<FoodRow name="Apple" amount="1 large" quickAdd={{ label: 'Add Apple', onClick: add }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Add Apple' }));
    expect(add).toHaveBeenCalledOnce();
  });
});
