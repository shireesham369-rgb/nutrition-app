import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { SavedMealCard } from './SavedMealCard.tsx';
import { atLeast, part, unknown, value } from '../shared/testing.ts';

afterEach(cleanup);

const values = (container: HTMLElement) => container.querySelector('article > p:last-of-type')?.textContent ?? '';

describe('SavedMealCard', () => {
  it('shows the chosen nutrients, not a fixed protein line', () => {
    const { container } = render(<SavedMealCard name="Breakfast bowl" foods="Oats, yogurt" nutrients={[part('energy', value(412)), part('fiber', value(9))]} onLog={() => {}} />);
    expect(values(container)).toBe('412 kcal · 9 g fiber');
    expect(container.textContent).not.toContain('protein');
  });

  it('shows at most two nutrient values', () => {
    const { container } = render(
      <SavedMealCard name="Bowl" foods="Oats" nutrients={[part('energy', value(412)), part('protein', value(25)), part('sodium', value(300))]} onLog={() => {}} />,
    );
    expect(values(container)).toBe('412 kcal · 25 g protein');
  });

  it('removes calories when calorie visibility is off', () => {
    const { container } = render(
      <SavedMealCard name="Bowl" foods="Oats" showCalories={false} nutrients={[part('energy', value(412)), part('protein', value(25)), part('sodium', value(300))]} onLog={() => {}} />,
    );
    expect(container.textContent).not.toMatch(/kcal|calorie/i);
    expect(values(container)).toBe('25 g protein · 300 mg sodium');
  });

  it('shows no nutrient line when no nutrients are chosen', () => {
    const { container } = render(<SavedMealCard name="Bowl" foods="Oats" onLog={() => {}} />);
    expect(container.querySelectorAll('article p')).toHaveLength(1);
  });

  it('keeps unknown, incomplete and estimated values distinct', () => {
    const { container } = render(
      <SavedMealCard name="Bowl" foods="Oats" nutrients={[part('protein', atLeast(25, 1)), part('fiber', unknown())]} onLog={() => {}} />,
    );
    expect(values(container)).toBe('at least 25 g protein (1 missing) · fiber unknown');
    cleanup();
    const est = render(<SavedMealCard name="Bowl" foods="Oats" nutrients={[part('protein', value(25, true))]} onLog={() => {}} />);
    expect(values(est.container)).toBe('≈25 g protein');
  });

  it('logs with a named button and opens the meal', () => {
    const onLog = vi.fn();
    const onOpen = vi.fn();
    render(<SavedMealCard name="Bowl" foods="Oats" onLog={onLog} onOpen={onOpen} tags={['Breakfast']} />);
    fireEvent.click(screen.getByRole('button', { name: 'Log Bowl' }));
    fireEvent.click(screen.getByRole('button', { name: 'Bowl' }));
    expect(onLog).toHaveBeenCalledOnce();
    expect(onOpen).toHaveBeenCalledOnce();
    expect(screen.getByRole('list', { name: 'Meal types' }).textContent).toBe('Breakfast');
  });
});
