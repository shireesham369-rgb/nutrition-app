// Offline status in Profile, the one-time "ready offline" notice (decision D2), and that it never
// replaces an actionable or error toast.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { renderApp, setProfile, testDb, NOW } from './testing/renderApp.tsx';
import { AppDataProvider } from './AppData.tsx';
import { OfflineProvider, READY_NOTICE } from './OfflineStatus.tsx';
import { useToasts } from './Toasts.tsx';
import { ToastProvider } from './Toasts.tsx';
import type { OfflineDeps } from './offline.ts';

afterEach(cleanup);
beforeEach(() => window.localStorage.clear());

function readyDeps(total = 23, cached = total): OfflineDeps {
  const worker = {
    state: 'activated',
    postMessage: (_m: unknown, ports: MessagePort[]) => ports[0].postMessage({ type: 'OFFLINE_STATUS', total, cached, repaired: 0, variant: 'a' }),
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  return {
    serviceWorker: { register: () => Promise.resolve({ active: worker }), getRegistration: () => Promise.resolve(undefined) } as unknown as ServiceWorkerContainer,
    swUrl: '/nutrition-app/sw.js',
    scope: '/nutrition-app/',
    online: () => false,
    timeoutMs: 200,
  };
}

describe('offline status', () => {
  it('Profile says ready offline only when every file is cached, and the notice shows once', async () => {
    const { db, ctx } = await testDb();
    await setProfile(db, ctx);
    const deps = readyDeps();
    await renderApp(db, '/profile', { offline: deps });
    expect(await screen.findByText(/Ready offline\. The app and the food database are saved/)).toBeTruthy();
    expect(await screen.findByText(READY_NOTICE)).toBeTruthy();
    cleanup();
    await renderApp(db, '/profile', { offline: deps });
    await screen.findByText(/Ready offline\. The app and the food database are saved/);
    expect(screen.queryByText(READY_NOTICE)).toBeNull();
  });

  it('with files missing, it is not ready and shows no notice', async () => {
    const { db, ctx } = await testDb();
    await setProfile(db, ctx);
    await renderApp(db, '/profile', { offline: readyDeps(23, 21) });
    expect(await screen.findByText(/Offline use isn't ready yet/)).toBeTruthy();
    expect(screen.queryByText(READY_NOTICE)).toBeNull();
    expect(window.localStorage.length).toBe(0);
  });

  it('without service workers it says offline use is not available', async () => {
    const { db, ctx } = await testDb();
    await setProfile(db, ctx);
    await renderApp(db, '/profile', { offline: { ...readyDeps(), serviceWorker: undefined } });
    expect(await screen.findByText(/Offline use isn't available in this browser or mode/)).toBeTruthy();
  });

  it('the notice waits while an Undo or error toast is showing', async () => {
    const { db } = await testDb();
    let toasts: ReturnType<typeof useToasts> | null = null;
    function Probe() {
      toasts = useToasts();
      return null;
    }
    render(
      <AppDataProvider db={db} now={() => NOW} fallback={null}>
        <ToastProvider>
          <Probe />
        </ToastProvider>
      </AppDataProvider>,
    );
    await waitFor(() => expect(toasts).not.toBeNull());
    act(() => toasts!.show({ message: 'Added Apple · 1 medium', action: { label: 'Undo', onClick: () => {} } }));
    act(() => toasts!.showError(new Error('x'), 'Not saved.'));
    const shown = vi.fn();
    act(() => toasts!.showNotice(READY_NOTICE, shown));
    expect(screen.queryByText(READY_NOTICE)).toBeNull();
    expect(screen.getByRole('button', { name: 'Undo' })).toBeTruthy();
    for (const b of screen.getAllByRole('button', { name: /Dismiss/ })) fireEvent.click(b);
    expect(await screen.findByText(READY_NOTICE)).toBeTruthy();
    expect(shown).toHaveBeenCalledTimes(1);
  });
});

describe('storage persistence (decision D3)', () => {
  it('is requested only when the person taps the button, with its benefit explained', async () => {
    const persist = vi.fn(() => Promise.resolve(false));
    const storage = { persist, persisted: () => Promise.resolve(false), estimate: () => Promise.resolve({ usage: 2e6, quota: 5e8 }) };
    Object.defineProperty(navigator, 'storage', { value: storage, configurable: true });
    try {
      const { db, ctx } = await testDb();
      await setProfile(db, ctx);
      await renderApp(db, '/profile', { offline: null });
      const button = await screen.findByRole('button', { name: 'Ask the browser to keep data' });
      expect(screen.getByText(/makes it much less likely to clear it when space runs low/)).toBeTruthy();
      expect(persist).not.toHaveBeenCalled();
      fireEvent.click(button);
      await waitFor(() => expect(persist).toHaveBeenCalledTimes(1));
      expect(await screen.findByRole('button', { name: 'The browser did not agree. Try again' })).toBeTruthy();
    } finally {
      delete (navigator as unknown as { storage?: unknown }).storage;
    }
  });
});
