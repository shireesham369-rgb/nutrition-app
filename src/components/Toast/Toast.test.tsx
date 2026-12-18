import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { TOAST_DURATION_MS, ToastRegion } from './Toast.tsx';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('ToastRegion', () => {
  it('announces confirmations politely and errors assertively', () => {
    render(<ToastRegion toasts={[{ id: 'a', message: 'Added Apple' }, { id: 'b', message: 'Could not save', tone: 'error' }]} onDismiss={() => {}} />);
    expect(screen.getByRole('status').textContent).toContain('Added Apple');
    expect(screen.getByRole('alert').textContent).toContain('Could not save');
  });

  it('stays 10 seconds, pauses while hovered or focused, and errors never auto-dismiss', () => {
    vi.useFakeTimers();
    const onDismiss = vi.fn();
    render(<ToastRegion toasts={[{ id: 'a', message: 'Added Apple', action: { label: 'Undo', onClick: () => {} } }, { id: 'e', message: 'Failed', tone: 'error' }]} onDismiss={onDismiss} />);
    expect(TOAST_DURATION_MS).toBe(10_000);
    act(() => vi.advanceTimersByTime(9_000));
    expect(onDismiss).not.toHaveBeenCalled();
    fireEvent.focus(screen.getByRole('button', { name: 'Undo' }));
    act(() => vi.advanceTimersByTime(60_000));
    expect(onDismiss).not.toHaveBeenCalled();
    fireEvent.blur(screen.getByRole('button', { name: 'Undo' }));
    act(() => vi.advanceTimersByTime(1_100));
    expect(onDismiss).toHaveBeenCalledExactlyOnceWith('a');
  });

  it('Undo runs its action and dismisses', () => {
    const undo = vi.fn();
    const onDismiss = vi.fn();
    render(<ToastRegion toasts={[{ id: 'a', message: 'Added', action: { label: 'Undo', onClick: undo } }]} onDismiss={onDismiss} />);
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(undo).toHaveBeenCalledOnce();
    expect(onDismiss).toHaveBeenCalledWith('a');
  });
});
