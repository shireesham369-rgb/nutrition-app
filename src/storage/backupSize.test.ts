// @vitest-environment node
// Realistic backup sizes and timings (approved decision 4: measure, do not assume). Heavy use is 15
// entries a day. Results are printed with --reporter=verbose and recorded in README.md.
import { describe, expect, it } from 'vitest';
import { addDays } from '../nutrition/dates.ts';
import { BACKUP_SIZE_LIMIT_BYTES, currentStamp, generateBackup, restoreBackup, validateBackup } from './backup.ts';
import { addEntries } from './entries.ts';
import type { EntryRecord } from './records.ts';
import { dalItem, freshDb, granolaItem, NOW, riceItem, TODAY } from './testing/helpers.ts';

async function seeded(days: number, perDay: number) {
  const { db, ctx } = await freshDb();
  const templates = (await addEntries(db, ctx, { createdAt: ctx.now.toISOString(), actionId: 'action-seed', date: TODAY, meal: 'lunch', items: [riceItem(), dalItem(150, 'estimated'), granolaItem()] })).entries;
  await db.entries.clear();
  const meals = ['breakfast', 'lunch', 'dinner', 'snacks'] as const;
  const records: EntryRecord[] = [];
  for (let d = 0; d < days; d++) {
    const date = addDays(TODAY, -d);
    for (let i = 0; i < perDay; i++) {
      const t = templates[i % templates.length];
      records.push({ ...t, id: crypto.randomUUID(), actionId: crypto.randomUUID(), date, meal: meals[i % 4] });
    }
  }
  await db.entries.bulkAdd(records);
  return db;
}

const MB = 1048576;

describe('backup size and speed', () => {
  for (const [label, days] of [['1 year', 365], ['5 years', 5 * 365]] as const) {
    it(`${label} of heavy use (15 entries a day) stays well under the limit and restores`, async () => {
      const db = await seeded(days, 15);
      const heap0 = process.memoryUsage().heapUsed;
      const t0 = performance.now();
      const backup = await generateBackup(db, NOW, 'test');
      const t1 = performance.now();
      const validated = validateBackup(backup.text, NOW);
      const t2 = performance.now();
      if (!validated.ok) throw new Error(validated.errors.join('\n'));
      const target = await freshDb();
      await restoreBackup(target.db, validated, { confirmed: true, expectedStamp: await currentStamp(target.db), now: NOW });
      const t3 = performance.now();
      const heap = process.memoryUsage().heapUsed - heap0;
      expect(await target.db.entries.count()).toBe(days * 15);
      expect(backup.bytes).toBeLessThan(BACKUP_SIZE_LIMIT_BYTES);
      console.log(
        `${label}: ${days * 15} entries, ${(backup.bytes / MB).toFixed(1)} MB (${Math.round(backup.bytes / (days * 15))} bytes/entry); ` +
          `generate ${Math.round(t1 - t0)} ms, validate ${Math.round(t2 - t1)} ms, restore ${Math.round(t3 - t2)} ms; heap +${Math.round(heap / MB)} MB (Node, fake IndexedDB)`,
      );
    }, 120_000);
  }
});
