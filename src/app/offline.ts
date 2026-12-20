// Offline readiness (Milestone 7). Registers the service worker and reports, honestly, whether the
// whole app and its food data are on this device. "Ready" is only ever reported after the worker
// itself has counted every precached file in its cache.
import type { OfflineReport } from '../sw/scope.ts';

export type OfflineStatus =
  /** Not known yet (the first check is running). */
  | 'checking'
  /** The app's files are being saved for offline use. */
  | 'preparing'
  /** Every file is confirmed in the cache. */
  | 'ready'
  /** Saving failed or files are missing; retried when the connection returns. */
  | 'not-ready'
  /** This browser or mode has no service workers (for example a private window), or this is a dev build. */
  | 'unavailable';

export interface OfflineDeps {
  serviceWorker: ServiceWorkerContainer | undefined;
  swUrl: string;
  scope: string;
  online: () => boolean;
  /** How long to wait for the worker to answer. */
  timeoutMs?: number;
}

/** Asks an active worker to count its cached files (and fetch missing ones when `repair`). */
export function askWorker(worker: ServiceWorker, repair: boolean, timeoutMs = 15_000): Promise<OfflineReport | null> {
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    const timer = setTimeout(() => resolve(null), timeoutMs);
    channel.port1.onmessage = (e: MessageEvent<OfflineReport>) => {
      clearTimeout(timer);
      resolve(e.data?.type === 'OFFLINE_STATUS' ? e.data : null);
    };
    try {
      worker.postMessage({ type: 'OFFLINE_STATUS', repair }, [channel.port2]);
    } catch {
      clearTimeout(timer);
      resolve(null);
    }
  });
}

/** Ready only when the worker counted every file; a report with no files is never "ready". */
export function statusFromReport(report: OfflineReport | null): OfflineStatus {
  return report && report.total > 0 && report.cached === report.total ? 'ready' : 'not-ready';
}

/**
 * One check: registers (or finds) the worker, then reports. While a worker is installing with no active
 * one, the answer is "preparing" and `onChange` is called again when it finishes or fails.
 */
export async function checkOffline(deps: OfflineDeps, onChange: (s: OfflineStatus) => void): Promise<OfflineStatus> {
  const sw = deps.serviceWorker;
  if (!sw) return 'unavailable';
  let reg: ServiceWorkerRegistration;
  try {
    reg = await sw.register(deps.swUrl, { scope: deps.scope, updateViaCache: 'none' });
  } catch (e) {
    // SecurityError: service workers are turned off here (private windows, some settings).
    if ((e as Error)?.name === 'SecurityError') return 'unavailable';
    // Offline with the worker script unreachable: an existing registration still answers.
    const existing = await sw.getRegistration(deps.scope).catch(() => undefined);
    if (!existing) return 'not-ready';
    reg = existing;
  }
  if (reg.active) {
    const first = await askWorker(reg.active, false, deps.timeoutMs);
    if (statusFromReport(first) === 'ready') return 'ready';
    if (!deps.online()) return 'not-ready';
    // Files went missing (for example the browser removed some): fetch them again.
    return statusFromReport(await askWorker(reg.active, true, deps.timeoutMs));
  }
  const worker = reg.installing ?? reg.waiting;
  if (!worker) return 'not-ready';
  const watch = (w: ServiceWorker) => {
    const onState = () => {
      if (w.state === 'activated') {
        w.removeEventListener('statechange', onState);
        void askWorker(w, false, deps.timeoutMs).then((r) => onChange(statusFromReport(r)));
      } else if (w.state === 'redundant') {
        w.removeEventListener('statechange', onState);
        onChange('not-ready');
      }
    };
    w.addEventListener('statechange', onState);
  };
  watch(worker);
  return 'preparing';
}
