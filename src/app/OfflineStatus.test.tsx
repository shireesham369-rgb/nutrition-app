// Offline status in Profile, the one-time "ready offline" notice (decision D2), and that it never
// replaces an actionable or error toast.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useEffect } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { renderApp, setProfile, testDb, NOW } from './testing/renderApp.tsx';
import { AppDataProvider } from './AppData.tsx';
import { READY_NOTICE } from './OfflineStatus.tsx';
import { useToasts } from './Toasts.tsx';
import { ToastProvider } from './Toasts.tsx';
import { StorageError } from '../storage/index.ts';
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

describe('the notice never replaces an error (V1 fix)', () => {
  /**
   * Shows the notice, and calls `meanwhile` after React has drawn that update but before the notice
   * reaches the screen: the moment a save that fails in the background can fall into.
   */
  async function noticeWith(meanwhile: (t: ReturnType<typeof useToasts>) => void) {
    const { db } = await testDb();
    const shown = vi.fn();
    let toasts: ReturnType<typeof useToasts> | null = null;
    function Probe({ run }: { run: boolean }) {
      const t = useToasts();
      toasts = t;
      // A child's effects run before the provider's, so this lands exactly in that gap.
      useEffect(() => {
        if (run) meanwhile(t);
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [run]);
      return null;
    }
    const tree = (run: boolean) => (
      <AppDataProvider db={db} now={() => NOW} fallback={null}>
        <ToastProvider>
          <Probe run={run} />
        </ToastProvider>
      </AppDataProvider>
    );
    const { rerender } = render(tree(false));
    await waitFor(() => expect(toasts).not.toBeNull());
    act(() => {
      toasts!.showNotice(READY_NOTICE, shown);
      rerender(tree(true));
    });
    return { shown, toasts: () => toasts! };
  }

  it('a "Not saved" error arriving at the same moment stays, with Try again, and the notice waits', async () => {
    const retry = vi.fn();
    const { shown } = await noticeWith((t) => t.showError(new StorageError('WriteFailed', 'x'), undefined, { label: 'Try again', onClick: retry }));
    expect(within(screen.getByRole('alert')).getByText(/^Not saved: on-device storage did not accept the change/)).toBeTruthy();
    expect(screen.queryByText(READY_NOTICE)).toBeNull();
    expect(shown).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledTimes(1);
    expect(await screen.findByText(READY_NOTICE)).toBeTruthy();
    expect(shown).toHaveBeenCalledTimes(1);
  });

  it('an Undo arriving at the same moment stays too', async () => {
    const { shown } = await noticeWith((t) => t.show({ message: 'Added Apple · 1 medium', action: { label: 'Undo', onClick: () => {} } }));
    expect(screen.getByRole('button', { name: 'Undo' })).toBeTruthy();
    expect(screen.queryByText(READY_NOTICE)).toBeNull();
    expect(shown).not.toHaveBeenCalled();
  });

  it('an error arriving while the notice is on screen is shown as an alert, and outlasts it', async () => {
    const { shown, toasts } = await noticeWith(() => {});
    expect(screen.getByText(READY_NOTICE)).toBeTruthy();
    expect(shown).toHaveBeenCalledTimes(1);
    act(() => toasts().showError(new StorageError('QuotaExceeded', 'x')));
    expect(within(screen.getByRole('alert')).getByText(/^Not saved: this device is out of storage space/)).toBeTruthy();
    fireEvent.click(within(screen.getByRole('status')).getByRole('button', { name: /Dismiss/ }));
    expect(screen.queryByText(READY_NOTICE)).toBeNull();
    expect(within(screen.getByRole('alert')).getByText(/^Not saved/)).toBeTruthy();
  });

  it('a food that fails to save keeps its error when the app becomes ready offline', async () => {
    const { db, ctx } = await testDb();
    await setProfile(db, ctx);
    // The offline check answers only when the test says so.
    let answer = () => {};
    const deps = readyDeps();
    const register = deps.serviceWorker!.register.bind(deps.serviceWorker);
    deps.serviceWorker = { ...deps.serviceWorker!, register: (...a: Parameters<typeof register>) => new Promise<void>((r) => (answer = r)).then(() => register(...a)) } as ServiceWorkerContainer;
    await renderApp(db, `/log-food/food/${encodeURIComponent('sr:169704')}?meal=lunch`, { offline: deps });
    const add = await screen.findByRole('button', { name: /^Add to / });
    db.entries.hook('creating', () => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    fireEvent.click(add);
    await within(screen.getByRole('alert')).findByText(/^Not saved/);
    await act(async () => answer());
    await waitFor(() => expect(document.documentElement.dataset.offline).toBe('ready'));
    expect(within(screen.getByRole('alert')).getByText(/^Not saved/)).toBeTruthy();
    expect(screen.queryByText(READY_NOTICE)).toBeNull();
    expect(await db.entries.count()).toBe(0);
    fireEvent.click(within(screen.getByRole('alert')).getByRole('button', { name: /Dismiss/ }));
    expect(await screen.findByText(READY_NOTICE)).toBeTruthy();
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
