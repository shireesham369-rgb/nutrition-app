import { afterEach, expect, it } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { StorageError } from '../storage/index.ts';
import { TestAppData, type AppData } from './AppData.tsx';
import { ToastProvider, useToasts } from './Toasts.tsx';

afterEach(cleanup);

let toasts: ReturnType<typeof useToasts>;
function Probe() {
  toasts = useToasts();
  return null;
}
const setup = () =>
  render(
    <TestAppData value={{ db: {}, epoch: undefined, writeContext: () => ({}) } as unknown as AppData}>
      <ToastProvider>
        <Probe />
      </ToastProvider>
    </TestAppData>,
  );
const show = (fn: () => void) => act(() => fn());
const texts = () => screen.getAllByRole('button', { name: 'Dismiss' }).map((b) => b.parentElement!.querySelector('p')!.textContent);

it('shows the same error once, however often it happens, and different errors side by side', () => {
  setup();
  for (let i = 0; i < 3; i++) show(() => toasts.showError(null, 'Choose a backup.'));
  expect(texts()).toEqual(['Choose a backup.']);
  show(() => toasts.showError(null, 'Something else.'));
  show(() => toasts.showError(null, 'Choose a backup.'));
  expect(texts()).toEqual(['Something else.', 'Choose a backup.']);
});

it('keeps an Undo while errors come and go', () => {
  setup();
  show(() => toasts.showUndo({ message: 'Added Rice', token: { kind: 'add', actionId: 'a', epoch: 'e' } as never }));
  for (let i = 0; i < 2; i++) show(() => toasts.showError(null, 'Choose a backup.'));
  expect(screen.getAllByText('Choose a backup.')).toHaveLength(1);
  expect(screen.getByRole('button', { name: 'Undo' })).toBeTruthy();
});

it('keeps every Try again: each one retries its own food', () => {
  setup();
  const failed = new StorageError('WriteFailed', 'x');
  const retried: string[] = [];
  for (const food of ['rice', 'dal']) show(() => toasts.showError(failed, undefined, { label: 'Try again', onClick: () => retried.push(food) }));
  const buttons = screen.getAllByRole('button', { name: 'Try again' });
  expect(buttons).toHaveLength(2);
  for (const b of buttons) show(() => b.click());
  expect(retried).toEqual(['rice', 'dal']);
});
