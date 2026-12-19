import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { OptionRow } from './OptionRow.tsx';

afterEach(cleanup);

describe('OptionRow', () => {
  it('is a radio with its detail, and selects on tap', () => {
    const onSelect = vi.fn();
    render(
      <div role="radiogroup" aria-label="Meal">
        <OptionRow name="meal" label="Lunch" detail="Usually from 11:00" selected={false} onSelect={onSelect} />
        <OptionRow name="meal" label="Dinner" selected onSelect={() => {}} />
      </div>,
    );
    const lunch = screen.getByRole('radio', { name: /Lunch/ }) as HTMLInputElement;
    expect(lunch.checked).toBe(false);
    expect((screen.getByRole('radio', { name: /Dinner/ }) as HTMLInputElement).checked).toBe(true);
    expect(screen.getByText('Usually from 11:00')).toBeTruthy();
    fireEvent.click(lunch);
    expect(onSelect).toHaveBeenCalledOnce();
  });
});
