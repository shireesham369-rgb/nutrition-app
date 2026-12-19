import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { SavedMealCard, type SavedMealCardProps } from './SavedMealCard.tsx';
import { atLeast, part, unknown, value } from '../shared/testing.ts';

afterEach(cleanup);

const kcal = part('energy', value(412));
const card = (props: Partial<SavedMealCardProps>) =>
  render(<SavedMealCard name="Bowl" foods="Oats, yogurt" onLog={() => {}} {...props} />).container;
const values = (c: HTMLElement) => [...c.querySelectorAll('article > p:last-of-type > span')].map((s) => s.textContent);

describe('SavedMealCard values', () => {
  it('shows calories plus up to two priorities, calories not counted toward the two', () => {
    const c = card({ calories: kcal, nutrients: [part('protein', value(25)), part('fiber', value(9)), part('sodium', value(300))] });
    expect(values(c)).toEqual(['412 kcal', '25 g protein', '9 g fiber']);
  });

  it('with calories hidden, shows up to two priorities and no calorie text', () => {
    const c = card({ calories: kcal, showCalories: false, nutrients: [part('protein', value(25)), part('fiber', value(9)), part('sodium', value(300))] });
    expect(values(c)).toEqual(['25 g protein', '9 g fiber']);
    expect(c.textContent).not.toMatch(/kcal|calorie/i);
  });

  it('with no priorities, shows calories only when calories are on', () => {
    expect(values(card({ calories: kcal }))).toEqual(['412 kcal']);
    cleanup();
    const hidden = card({ calories: kcal, showCalories: false });
    expect(hidden.querySelectorAll('article p')).toHaveLength(1);
  });

  it('shows the chosen priorities, with no protein built in', () => {
    const c = card({ nutrients: [part('fiber', value(9))] });
    expect(values(c)).toEqual(['9 g fiber']);
    expect(c.textContent).not.toContain('protein');
  });

  it('ignores a calorie part passed as a priority', () => {
    expect(values(card({ nutrients: [kcal, part('fiber', value(9))] }))).toEqual(['9 g fiber']);
  });

  it('keeps unknown, incomplete, incomplete-zero and estimated values distinct', () => {
    const c = card({ calories: part('energy', value(241, true)), nutrients: [part('protein', atLeast(25, 1)), part('fiber', unknown())] });
    expect(values(c)).toEqual(['≈241 kcal', 'at least 25 g protein (1 missing)', 'fiber unknown']);
    cleanup();
    expect(values(card({ nutrients: [part('fiber', atLeast(0, 2))] }))).toEqual(['fiber: incomplete data (2 missing)']);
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
