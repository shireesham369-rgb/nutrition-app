import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Button } from './Button.tsx';

afterEach(cleanup);

describe('Button', () => {
  it('runs its action', () => {
    const onClick = vi.fn();
    render(<Button label="Log food" onClick={onClick} />);
    fireEvent.click(screen.getByRole('button', { name: 'Log food' }));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('while busy: announces progress, stays focusable and ignores presses', () => {
    const onClick = vi.fn();
    render(<Button label="Save" busy onClick={onClick} />);
    const b = screen.getByRole('button', { name: 'Save, in progress' });
    expect(b.getAttribute('aria-busy')).toBe('true');
    expect(b.getAttribute('aria-disabled')).toBe('true');
    expect(b.hasAttribute('disabled')).toBe(false);
    fireEvent.click(b);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('disabled is a real disabled button', () => {
    render(<Button label="Save" disabled />);
    expect((screen.getByRole('button') as HTMLButtonElement).disabled).toBe(true);
  });

  it('defaults to type button so it never submits a form by accident', () => {
    render(<Button label="Save" />);
    expect(screen.getByRole('button').getAttribute('type')).toBe('button');
  });
});
