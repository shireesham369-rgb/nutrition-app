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

  it('a plain confirmation stays 10 seconds and pauses while hovered or focused', () => {
    vi.useFakeTimers();
    const onDismiss = vi.fn();
    render(<ToastRegion toasts={[{ id: 'a', message: 'Targets saved' }]} onDismiss={onDismiss} />);
    expect(TOAST_DURATION_MS).toBe(10_000);
    act(() => vi.advanceTimersByTime(9_000));
    expect(onDismiss).not.toHaveBeenCalled();
    fireEvent.mouseEnter(screen.getByText('Targets saved').parentElement!);
    act(() => vi.advanceTimersByTime(60_000));
    expect(onDismiss).not.toHaveBeenCalled();
    fireEvent.mouseLeave(screen.getByText('Targets saved').parentElement!);
    act(() => vi.advanceTimersByTime(1_100));
    expect(onDismiss).toHaveBeenCalledExactlyOnceWith('a');
  });

  it('an Undo toast and an error stay until dismissed (M5 review)', () => {
    vi.useFakeTimers();
    const onDismiss = vi.fn();
    render(<ToastRegion toasts={[{ id: 'a', message: 'Added Apple', action: { label: 'Undo', onClick: () => {} } }, { id: 'e', message: 'Failed', tone: 'error' }]} onDismiss={onDismiss} />);
    act(() => vi.advanceTimersByTime(10 * 60_000));
    expect(onDismiss).not.toHaveBeenCalled();
    fireEvent.click(screen.getAllByRole('button', { name: 'Dismiss' })[1]);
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
