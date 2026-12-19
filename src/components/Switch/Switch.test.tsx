import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Switch } from './Switch.tsx';

afterEach(cleanup);

describe('Switch', () => {
  it('is a switch with its state and hint, and toggles', () => {
    const onChange = vi.fn();
    render(<Switch label="Show calories" hint="Data is still stored." checked onChange={onChange} />);
    const s = screen.getByRole('switch', { name: /Show calories/ }) as HTMLInputElement;
    expect(s.checked).toBe(true);
    expect(screen.getByText('Data is still stored.')).toBeTruthy();
    fireEvent.click(s);
    expect(onChange).toHaveBeenCalledWith(false);
  });
});
