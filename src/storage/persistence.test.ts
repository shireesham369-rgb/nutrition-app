// @vitest-environment node
// Persistence requests are best effort; a backup is "saved" only when the browser confirms it.
import { describe, expect, it } from 'vitest';
import { requestPersistence, saveBackupFile, storageStatus } from './persistence.ts';

describe('persistent storage (best effort)', () => {
  it('reports what the browser says and never throws', async () => {
    expect(await requestPersistence(undefined)).toBe(false);
    expect(await requestPersistence({ persisted: async () => false, persist: async () => true, estimate: async () => ({}) })).toBe(true);
    expect(await requestPersistence({ persisted: async () => false, persist: async () => false, estimate: async () => ({}) })).toBe(false);
    expect(await requestPersistence({ persisted: async () => false, persist: async () => Promise.reject(new Error('no')), estimate: async () => ({}) })).toBe(false);
  });

  it('gives usage and quota, or null when unknown (never a guess)', async () => {
    expect(await storageStatus(undefined)).toEqual({ persisted: null, usageBytes: null, quotaBytes: null });
    expect(await storageStatus({ persisted: async () => true, persist: async () => true, estimate: async () => ({ usage: 1200, quota: 5e9 }) })).toEqual({ persisted: true, usageBytes: 1200, quotaBytes: 5e9 });
    expect(await storageStatus({ persisted: async () => false, persist: async () => true, estimate: async () => Promise.reject(new Error('x')) })).toMatchObject({ persisted: false, usageBytes: null });
  });
});

describe('saving a backup file', () => {
  it('is "saved" only when a save dialog confirms the write', async () => {
    let written = '';
    const env = {
      showSaveFilePicker: async () => ({
        createWritable: async () => ({ write: async (b: Blob) => void (written = await b.text()), close: async () => undefined }),
      }),
    };
    expect(await saveBackupFile('{"a":1}', 'b.json', env)).toEqual({ status: 'saved' });
    expect(written).toBe('{"a":1}');
  });

  it('a download is only "started": the browser does not confirm it finished', async () => {
    let name = '';
    expect(await saveBackupFile('{}', 'b.json', { download: (_b, n) => void (name = n) })).toEqual({ status: 'download-started' });
    expect(name).toBe('b.json');
  });

  it('reports cancel and failure, never saved', async () => {
    const abort = Object.assign(new Error('user cancelled'), { name: 'AbortError' });
    expect(await saveBackupFile('{}', 'b.json', { showSaveFilePicker: async () => Promise.reject(abort) })).toEqual({ status: 'cancelled' });
    const failing = { showSaveFilePicker: async () => ({ createWritable: async () => ({ write: async () => Promise.reject(new Error('disk full')), close: async () => undefined }) }) };
    expect(await saveBackupFile('{}', 'b.json', failing)).toEqual({ status: 'failed', message: 'disk full' });
    expect((await saveBackupFile('{}', 'b.json', {})).status).toBe('failed');
  });
});
