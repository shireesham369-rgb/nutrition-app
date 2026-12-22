// Review tool, in pull request previews only: turns this preview's database back into one saved by V1, so
// the update from V1 can be tried on a real device. Production builds leave this file out (vite.config.ts,
// __PREVIEW_BUILD__), and it refuses any database that is not a preview's.
import Dexie from 'dexie';
import sample from '../storage/testing/v1-backup.json';
import { DATABASE_NAME, newState, SCHEMA } from '../storage/index.ts';

export type V1Source = { kind: 'sample' } | { kind: 'damaged' } | { kind: 'file'; text: string };
interface V1File {
  app: string;
  format: number;
  data: { entries: { snapshot: { nutrients: Record<string, unknown> } }[]; menuItems: object[]; goals: object; settings: object };
}

/** The V1 data to put on the device. Throws when a chosen file is not a V1 backup. */
export function v1Data(source: V1Source): V1File['data'] {
  if (source.kind === 'file') {
    let file: V1File | null = null;
    try {
      file = JSON.parse(source.text) as V1File;
    } catch {
      // Reported below.
    }
    if (file?.app !== sample.app || file.format !== 1 || !Array.isArray(file.data?.entries)) throw new Error('Choose a backup exported from the live app (V1).');
    return file.data;
  }
  const data = structuredClone(sample.data) as unknown as V1File['data'];
  // An unknown value stored as 0: the update must refuse it rather than believe it.
  if (source.kind === 'damaged') data.entries[data.entries.length - 1].snapshot.nutrients.fiber = { value: 0, status: 'unknown', missing: 1, estimated: false };
  return data;
}

/** Deletes a preview's own database, and no other. */
export async function deletePreviewData(name: string): Promise<void> {
  if (!name.startsWith(`${DATABASE_NAME}-preview-`)) throw new Error('Only a preview can do this.');
  await Dexie.delete(name);
}

/** Replaces the preview's database `name` with a V1 one. Every connection of this tab must be closed first. */
export async function putV1Data(name: string, data: V1File['data'], now: Date): Promise<void> {
  await deletePreviewData(name);
  const db = new Dexie(name);
  db.version(1).stores(SCHEMA[1]);
  try {
    await db.open();
    await db.transaction('rw', db.tables, async () => {
      await db.table('entries').bulkAdd(data.entries);
      await db.table('menuItems').bulkAdd(data.menuItems);
      await db.table('goals').add(data.goals);
      await db.table('settings').add(data.settings);
      await db.table('meta').add(newState(now, 1));
    });
  } finally {
    db.close();
  }
}
