// @vitest-environment node
// Realistic backup sizes and timings (approved decision 4: measure, do not assume). Heavy use is 15
// entries a day. Results are printed with --reporter=verbose and recorded in README.md.
import { describe, expect, it } from 'vitest';
import { addDays } from '../nutrition/dates.ts';
import { BACKUP_SIZE_LIMIT_BYTES, currentStamp, generateBackup, restoreBackup, validateBackup } from './backup.ts';
import { resolveAmount, type AmountInput, type LoggableItem } from '../nutrition/amount.ts';
import { databaseFood } from '../nutrition/food.ts';
import { calculateRecipe, recipeItem, referenceRecipeInput } from '../nutrition/recipe.ts';
import { createSnapshot } from '../nutrition/snapshot.ts';
import { food, foods, recipe } from '../nutrition/testing/fixtures.ts';
import { addEntries, type NewEntryItem } from './entries.ts';
import type { EntryRecord } from './records.ts';
import { freshDb, NOW, TODAY } from './testing/helpers.ts';

/** Real foods with all 29 nutrients, and a recipe whose values are all partial or estimated (the longest form). */
function realItems(): NewEntryItem[] {
  const roti = databaseFood(food('fndds:51300175'));
  const milk = databaseFood(food('sr:171265'));
  const input = referenceRecipeInput(recipe('recipe:gongura-pachadi'), foods);
  const pachadi = recipeItem(input, calculateRecipe(input));
  return [
    [roti, { quantity: 2, unit: { kind: 'measure', label: '1 medium chappatti or roti (7")', grams: 40 } }],
    [milk, { quantity: 123, unit: { kind: 'grams', measured: 'weighed' } }],
    [pachadi, { quantity: 1, unit: { kind: 'serving' } }],
  ].map(([item, unit]) => {
    const amount = resolveAmount(item as LoggableItem, unit as AmountInput);
    return { amount, snapshot: createSnapshot(item as LoggableItem, amount) };
  });
}

async function seeded(days: number, perDay: number) {
  const { db, ctx } = await freshDb();
  const templates = (await addEntries(db, ctx, { createdAt: ctx.now.toISOString(), actionId: 'action-seed', date: TODAY, meal: 'lunch', items: realItems() })).entries;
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
