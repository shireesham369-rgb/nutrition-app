import { describe, expect, it, vi } from 'vitest';
import { checkOffline, statusFromReport, type OfflineDeps } from './offline.ts';
import type { OfflineReport } from '../sw/scope.ts';

const report = (total: number, cached: number): OfflineReport => ({ type: 'OFFLINE_STATUS', total, cached, repaired: 0, variant: 'a' });

/** A fake worker that answers OFFLINE_STATUS with the given reports in turn. */
function fakeWorker(reports: Array<OfflineReport | null>, state: ServiceWorkerState = 'activated') {
  const listeners = new Set<() => void>();
  const w = {
    state,
    postMessage: vi.fn((_msg: unknown, ports: MessagePort[]) => {
      const r = reports.shift();
      if (r) ports[0].postMessage(r);
    }),
    addEventListener: (_t: string, l: () => void) => listeners.add(l),
    removeEventListener: (_t: string, l: () => void) => listeners.delete(l),
    setState(s: ServiceWorkerState) {
      w.state = s;
      listeners.forEach((l) => l());
    },
  };
  return w;
}

function deps(reg: Partial<ServiceWorkerRegistration> | Error, online = true): OfflineDeps {
  return {
    serviceWorker: {
      register: () => (reg instanceof Error ? Promise.reject(reg) : Promise.resolve(reg as ServiceWorkerRegistration)),
      getRegistration: () => Promise.resolve(undefined),
    } as unknown as ServiceWorkerContainer,
    swUrl: '/nutrition-app/sw.js',
    scope: '/nutrition-app/',
    online: () => online,
    timeoutMs: 200,
  };
}

describe('statusFromReport', () => {
  it('is ready only when every file is counted', () => {
    expect(statusFromReport(report(23, 23))).toBe('ready');
    expect(statusFromReport(report(23, 22))).toBe('not-ready');
    expect(statusFromReport(report(0, 0))).toBe('not-ready');
    expect(statusFromReport(null)).toBe('not-ready');
  });
});

describe('checkOffline', () => {
  it('is unavailable without service workers', async () => {
    expect(await checkOffline({ ...deps({}), serviceWorker: undefined }, () => {})).toBe('unavailable');
  });
  it('is unavailable when the browser refuses service workers (private windows)', async () => {
    const e = Object.assign(new Error('no'), { name: 'SecurityError' });
    expect(await checkOffline(deps(e), () => {})).toBe('unavailable');
  });
  it('is not ready when registering fails and there is no earlier registration', async () => {
    expect(await checkOffline(deps(new TypeError('offline')), () => {})).toBe('not-ready');
  });
  it('is ready when the active worker counts every file', async () => {
    const w = fakeWorker([report(23, 23)]);
    expect(await checkOffline(deps({ active: w as unknown as ServiceWorker }), () => {})).toBe('ready');
  });
  it('repairs missing files when online, and says ready only after the repair is counted', async () => {
    const w = fakeWorker([report(23, 20), report(23, 23)]);
    expect(await checkOffline(deps({ active: w as unknown as ServiceWorker }), () => {})).toBe('ready');
    expect(w.postMessage.mock.calls.map((c) => (c[0] as { repair: boolean }).repair)).toEqual([false, true]);
  });
  it('stays not ready with missing files while offline', async () => {
    const w = fakeWorker([report(23, 20)]);
    expect(await checkOffline(deps({ active: w as unknown as ServiceWorker }, false), () => {})).toBe('not-ready');
  });
  it('is not ready when the worker does not answer', async () => {
    const w = fakeWorker([null, null]);
    expect(await checkOffline(deps({ active: w as unknown as ServiceWorker }), () => {})).toBe('not-ready');
  });
  it('is preparing while installing, then ready once activated and counted', async () => {
    const w = fakeWorker([report(23, 23)], 'installing');
    const changes: string[] = [];
    expect(await checkOffline(deps({ active: null, installing: w as unknown as ServiceWorker }), (s) => changes.push(s))).toBe('preparing');
    w.setState('activated');
    await vi.waitFor(() => expect(changes).toEqual(['ready']));
  });
  it('an interrupted install (redundant worker) is not ready', async () => {
    const w = fakeWorker([], 'installing');
    const changes: string[] = [];
    await checkOffline(deps({ active: null, installing: w as unknown as ServiceWorker }), (s) => changes.push(s));
    w.setState('redundant');
    expect(changes).toEqual(['not-ready']);
  });
});
