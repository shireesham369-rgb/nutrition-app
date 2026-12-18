// Persistent storage and storage estimates (best effort: a granted request lowers, but does not remove,
// the chance that the browser clears data), and saving a backup file with an honest result.

export interface StorageStatus {
  /** null when the browser does not say. */
  persisted: boolean | null;
  usageBytes: number | null;
  quotaBytes: number | null;
}

type StorageManagerLike = Pick<StorageManager, 'persist' | 'persisted' | 'estimate'>;

const manager = (): StorageManagerLike | undefined => (typeof navigator !== 'undefined' ? navigator.storage : undefined);

/** Asks the browser to keep this site's data. Returns whether it agreed; never throws. */
export async function requestPersistence(storage: StorageManagerLike | undefined = manager()): Promise<boolean> {
  try {
    if (!storage?.persist) return false;
    if (await storage.persisted?.()) return true;
    return await storage.persist();
  } catch {
    return false;
  }
}

/** Whether storage is persistent, and usage and quota, for explaining on-device storage limits. */
export async function storageStatus(storage: StorageManagerLike | undefined = manager()): Promise<StorageStatus> {
  const status: StorageStatus = { persisted: null, usageBytes: null, quotaBytes: null };
  try {
    if (storage?.persisted) status.persisted = await storage.persisted();
    if (storage?.estimate) {
      const e = await storage.estimate();
      status.usageBytes = e.usage ?? null;
      status.quotaBytes = e.quota ?? null;
    }
  } catch {
    // Unknown is reported as null, never guessed.
  }
  return status;
}

export type SaveOutcome =
  /** The browser confirmed the file was written (file save dialog). Only this may be recorded as saved. */
  | { status: 'saved' }
  /** A download was started; the browser does not confirm that it finished. */
  | { status: 'download-started' }
  | { status: 'cancelled' }
  | { status: 'failed'; message: string };

interface SaveEnvironment {
  showSaveFilePicker?: (options: unknown) => Promise<{ createWritable(): Promise<{ write(data: Blob): Promise<void>; close(): Promise<void> }> }>;
  download?: (blob: Blob, fileName: string) => void;
}

/**
 * Saves a backup file. With a save dialog (where the browser has one) the write is confirmed. Otherwise
 * a download is started, which the browser does not confirm, so it is never reported as saved.
 */
export async function saveBackupFile(text: string, fileName: string, env: SaveEnvironment = defaultEnvironment()): Promise<SaveOutcome> {
  const blob = new Blob([text], { type: 'application/json' });
  if (env.showSaveFilePicker) {
    try {
      const handle = await env.showSaveFilePicker({ suggestedName: fileName, types: [{ description: 'Backup', accept: { 'application/json': ['.json'] } }] });
      const w = await handle.createWritable();
      await w.write(blob);
      await w.close();
      return { status: 'saved' };
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') return { status: 'cancelled' };
      return { status: 'failed', message: (e as Error)?.message ?? String(e) };
    }
  }
  if (env.download) {
    try {
      env.download(blob, fileName);
      return { status: 'download-started' };
    } catch (e) {
      return { status: 'failed', message: (e as Error)?.message ?? String(e) };
    }
  }
  return { status: 'failed', message: 'This browser cannot save files.' };
}

function defaultEnvironment(): SaveEnvironment {
  if (typeof window === 'undefined') return {};
  const w = window as unknown as SaveEnvironment;
  return {
    showSaveFilePicker: typeof w.showSaveFilePicker === 'function' ? w.showSaveFilePicker.bind(window) : undefined,
    download: (blob, fileName) => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    },
  };
}
