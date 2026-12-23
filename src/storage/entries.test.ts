// @vitest-environment node
// Entries: idempotent adds by action id, conflicting payloads, concurrent submissions, partial deletion,
// Undo, delayed retries, stale edits and null preservation.
import { describe, expect, it } from 'vitest';
import { entryNutrition, snapshotNutrition } from '../nutrition/snapshot.ts';
import { readState } from './db.ts';
import {
  ACTION_RETENTION_DAYS,
  addEntries,
  deleteEntries,
  entriesForDate,
  entriesForMeal,
  entriesInRange,
  pruneActions,
  undo,
  updateEntry,
  type AddAction,
} from './entries.ts';
import { StorageError } from './errors.ts';
import { dalItem, freshDb, granolaItem, ids, NOW, riceItem, TODAY } from './testing/helpers.ts';

const lunch = (actionId: string, items = [riceItem(), dalItem()]): AddAction => ({ actionId, createdAt: NOW.toISOString(), date: TODAY, meal: 'lunch', items });

async function code(p: Promise<unknown>): Promise<string> {
  try {
    await p;
    return 'no error';
  } catch (e) {
    return e instanceof StorageError ? e.code : `not a StorageError: ${String(e)}`;
  }
}

describe('adding entries by action', () => {
  it('saves every item of one action together, with the action id and rev 1', async () => {
    const { db, ctx } = await freshDb();
    const r = await addEntries(db, ctx, lunch('action-0001'), ids());
    expect(r.duplicate).toBe(false);
    expect(r.entries.map((e) => [e.id, e.actionId, e.meal, e.foodKey, e.rev])).toEqual([
      ['entry-000001', 'action-0001', 'lunch', 'sr:100001', 1],
      ['entry-000002', 'action-0001', 'lunch', 'fndds:200002', 1],
    ]);
    expect((await entriesForMeal(db, TODAY, 'lunch')).length).toBe(2);
  });

  it('an accidental resubmission with the same action id writes nothing', async () => {
    const { db, ctx } = await freshDb();
    await addEntries(db, ctx, lunch('action-0001'), ids('a'));
    const again = await addEntries(db, ctx, lunch('action-0001'), ids('b'));
    expect(again.duplicate).toBe(true);
    expect(again.status).toBe('applied');
    expect(again.entries.map((e) => e.id)).toEqual(['a-000001', 'a-000002']);
    expect((await entriesForDate(db, TODAY)).length).toBe(2);
  });

  it('a deliberate new add of the same foods gets a new action id and is saved', async () => {
    const { db, ctx } = await freshDb();
    await addEntries(db, ctx, lunch('action-0001'), ids('a'));
    await addEntries(db, ctx, lunch('action-0002'), ids('b'));
    expect((await entriesForDate(db, TODAY)).length).toBe(4);
  });

  it('refuses a different payload under an action id already used, and changes nothing', async () => {
    const { db, ctx } = await freshDb();
    await addEntries(db, ctx, lunch('action-0001'), ids('a'));
    const before = (await readState(db)).changeCounter;
    expect(await code(addEntries(db, ctx, lunch('action-0001', [riceItem(2)]), ids('b')))).toBe('ConflictingAction');
    expect(await code(addEntries(db, ctx, { ...lunch('action-0001'), meal: 'dinner' }, ids('c')))).toBe('ConflictingAction');
    expect(await code(addEntries(db, ctx, { ...lunch('action-0001'), date: '2026-12-17' }, ids('d')))).toBe('ConflictingAction');
    expect((await entriesForDate(db, TODAY)).map((e) => e.id)).toEqual(['a-000001', 'a-000002']);
    expect((await readState(db)).changeCounter).toBe(before);
  });

  it('concurrent submissions of one action apply it exactly once', async () => {
    const { db, ctx } = await freshDb();
    const results = await Promise.all([1, 2, 3, 4, 5].map((n) => addEntries(db, ctx, lunch('action-0001'), ids(`c${n}`))));
    expect(results.filter((r) => !r.duplicate).length).toBe(1);
    expect((await entriesForDate(db, TODAY)).length).toBe(2);
  });

  it('concurrent submissions with conflicting payloads: one wins, the other is refused', async () => {
    const { db, ctx } = await freshDb();
    const outcomes = await Promise.allSettled([addEntries(db, ctx, lunch('action-0001'), ids('a')), addEntries(db, ctx, lunch('action-0001', [riceItem(3)]), ids('b'))]);
    expect(outcomes.map((o) => o.status).sort()).toEqual(['fulfilled', 'rejected']);
    const rejected = outcomes.find((o) => o.status === 'rejected') as PromiseRejectedResult;
    expect((rejected.reason as StorageError).code).toBe('ConflictingAction');
    const saved = await entriesForDate(db, TODAY);
    expect(saved.length === 2 || saved.length === 1).toBe(true);
    expect(new Set(saved.map((e) => e.id.split('-')[0])).size).toBe(1);
  });

  it('refuses future dates and unknown meals before writing', async () => {
    const { db, ctx } = await freshDb();
    expect(await code(addEntries(db, ctx, { ...lunch('action-0001'), date: '2026-12-19' }))).toBe('InvalidRecord');
    expect(await code(addEntries(db, ctx, { ...lunch('action-0002'), meal: 'brunch' as never }))).toBe('InvalidRecord');
    expect(await code(addEntries(db, ctx, { ...lunch('action-0003'), items: [] }))).toBe('InvalidRecord');
    expect(await db.entries.count()).toBe(0);
  });

  it('logs past dates', async () => {
    const { db, ctx } = await freshDb();
    await addEntries(db, ctx, { ...lunch('action-0001'), date: '2024-02-29' });
    expect((await entriesInRange(db, '2024-01-01', TODAY)).length).toBe(2);
  });
});

describe('Undo and delayed retries', () => {
  it('Undo removes only that action’s entries', async () => {
    const { db, ctx } = await freshDb();
    await addEntries(db, ctx, lunch('action-0001'), ids('keep'));
    const r = await addEntries(db, ctx, lunch('action-0002', [riceItem()]), ids('undo'));
    expect(await undo(db, ctx, r.undo)).toEqual({ changed: 1 });
    expect((await entriesForDate(db, TODAY)).map((e) => e.id)).toEqual(['keep-000001', 'keep-000002']);
  });

  it('a delayed retry after Undo does not bring the entries back', async () => {
    const { db, ctx } = await freshDb();
    const r = await addEntries(db, ctx, lunch('action-0001'), ids('a'));
    await undo(db, ctx, r.undo);
    const retry = await addEntries(db, { ...ctx, now: new Date(NOW.getTime() + 3 * 86_400_000) }, lunch('action-0001'), ids('b'));
    expect(retry).toMatchObject({ duplicate: true, status: 'undone', entries: [] });
    expect(await db.entries.count()).toBe(0);
  });

  it('a delayed retry after deleting some entries does not re-add them', async () => {
    const { db, ctx } = await freshDb();
    const r = await addEntries(db, ctx, lunch('action-0001'), ids('a'));
    await deleteEntries(db, ctx, [r.entries[0].id]);
    const retry = await addEntries(db, ctx, lunch('action-0001'), ids('b'));
    expect(retry.duplicate).toBe(true);
    expect(retry.status).toBe('partly-deleted');
    expect(retry.entries.map((e) => e.id)).toEqual(['a-000002']);
  });

  it('Undo after a partial deletion removes the rest of that action only', async () => {
    const { db, ctx } = await freshDb();
    const other = await addEntries(db, ctx, lunch('action-0009', [dalItem(90)]), ids('o'));
    const r = await addEntries(db, ctx, lunch('action-0001'), ids('a'));
    await deleteEntries(db, ctx, [r.entries[0].id]);
    expect(await undo(db, ctx, r.undo)).toEqual({ changed: 1 });
    expect((await entriesForDate(db, TODAY)).map((e) => e.id)).toEqual([other.entries[0].id]);
  });

  it('Undo of a delete puts the same records back unchanged', async () => {
    const { db, ctx } = await freshDb();
    const r = await addEntries(db, ctx, lunch('action-0001'), ids('a'));
    const del = await deleteEntries(db, ctx, r.entries.map((e) => e.id));
    expect(await db.entries.count()).toBe(0);
    await undo(db, ctx, del.undo);
    expect(await entriesForDate(db, TODAY)).toEqual(r.entries);
    // Undoing twice would duplicate them: refused.
    expect(await code(undo(db, ctx, del.undo))).toBe('StaleEdit');
  });

  it('deleting an entry already deleted in another tab is refused without partial changes', async () => {
    const { db, ctx } = await freshDb();
    const r = await addEntries(db, ctx, lunch('action-0001'), ids('a'));
    await deleteEntries(db, ctx, [r.entries[0].id]);
    expect(await code(deleteEntries(db, ctx, r.entries.map((e) => e.id)))).toBe('NotFound');
    expect((await entriesForDate(db, TODAY)).map((e) => e.id)).toEqual(['a-000002']);
  });

  it('action metadata is kept for the retry period, then pruned', async () => {
    const { db, ctx } = await freshDb();
    await addEntries(db, ctx, lunch('action-0001'), ids('a'));
    expect(await pruneActions(db, new Date(NOW.getTime() + (ACTION_RETENTION_DAYS - 1) * 86_400_000))).toBe(0);
    expect(await pruneActions(db, new Date(NOW.getTime() + (ACTION_RETENTION_DAYS + 1) * 86_400_000))).toBe(1);
    expect(await db.meta.get('state')).toBeDefined();
  });
});

describe('retry period: stale pending actions are never replayed', () => {
  const DAY = 86_400_000;
  const later = (ms: number) => new Date(NOW.getTime() + ms);

  it('a retry within 7 days of the tap is recognised, even after pruning at that moment', async () => {
    const { db, ctx } = await freshDb();
    const r = await addEntries(db, ctx, lunch('action-0001'), ids('a'));
    await undo(db, ctx, r.undo);
    const edge = later(ACTION_RETENTION_DAYS * DAY);
    expect(await pruneActions(db, edge)).toBe(0); // metadata kept for the whole period
    expect(await addEntries(db, { ...ctx, now: edge }, lunch('action-0001'), ids('b'))).toMatchObject({ duplicate: true, status: 'undone' });
    expect(await db.entries.count()).toBe(0);
  });

  it('after 7 days the action is refused as expired, whether or not its metadata was pruned', async () => {
    const { db, ctx } = await freshDb();
    const r = await addEntries(db, ctx, lunch('action-0001'), ids('a'));
    await undo(db, ctx, r.undo);
    const after = { ...ctx, now: later(ACTION_RETENTION_DAYS * DAY + 1) };
    expect(await code(addEntries(db, after, lunch('action-0001'), ids('b')))).toBe('ExpiredAction');
    expect(await pruneActions(db, after.now)).toBe(1);
    expect(await code(addEntries(db, after, lunch('action-0001'), ids('c')))).toBe('ExpiredAction');
    expect(await db.entries.count()).toBe(0);
  });

  it('a pending action first saved late is accepted within 7 days of the tap, and expires 7 days after the tap', async () => {
    const { db, ctx } = await freshDb();
    const tap = new Date(NOW.getTime() - 6 * DAY).toISOString(); // tapped 6 days ago, never saved
    const action = { ...lunch('action-0001'), createdAt: tap, date: '2026-12-12' };
    expect((await addEntries(db, ctx, action, ids('a'))).duplicate).toBe(false);
    const meta = await db.meta.get('action:action-0001');
    expect(meta && 'createdAt' in meta && meta.createdAt).toBe(tap); // retained from the tap
    expect((await addEntries(db, { ...ctx, now: later(DAY) }, action, ids('b'))).duplicate).toBe(true);
    expect(await code(addEntries(db, { ...ctx, now: later(DAY + 1) }, action, ids('c')))).toBe('ExpiredAction');
    expect(await db.entries.count()).toBe(2);
  });

  it('a device clock set back after pruning cannot reopen a pruned action', async () => {
    const { db, ctx } = await freshDb();
    const r = await addEntries(db, ctx, lunch('action-0001'), ids('a'));
    await undo(db, ctx, r.undo);
    expect(await pruneActions(db, later(30 * DAY))).toBe(1); // clock jumped ahead a month, then corrected
    expect(await code(addEntries(db, ctx, lunch('action-0001'), ids('b')))).toBe('ExpiredAction');
    expect(await db.entries.count()).toBe(0);
    expect(await pruneActions(db, NOW)).toBe(0);
    expect((await readState(db)).actionsPrunedBefore).toBe(later(23 * DAY).toISOString()); // never lowered
  });

  it('refuses an action without a valid tap time, or one made in the future', async () => {
    const { db, ctx } = await freshDb();
    expect(await code(addEntries(db, ctx, { ...lunch('action-0001'), createdAt: 'yesterday' }))).toBe('InvalidRecord');
    expect(await code(addEntries(db, ctx, { ...lunch('action-0002'), createdAt: undefined as never }))).toBe('InvalidRecord');
    expect(await code(addEntries(db, ctx, { ...lunch('action-0003'), createdAt: later(DAY).toISOString() }))).toBe('InvalidRecord');
    expect(await db.entries.count()).toBe(0);
  });
});

describe('editing entries', () => {
  it('changes quantity, meal and date; the snapshot never changes', async () => {
    const { db, ctx } = await freshDb();
    const [e] = (await addEntries(db, ctx, lunch('action-0001', [riceItem()]))).entries;
    const next = await updateEntry(db, ctx, e.id, 1, { quantity: 2, meal: 'dinner', date: '2026-12-17' });
    expect(next).toMatchObject({ meal: 'dinner', date: '2026-12-17', rev: 2 });
    expect(next.amount.grams).toBe(316);
    expect(next.snapshot).toEqual(e.snapshot);
    expect(entryNutrition(next.snapshot, next.amount).energy.value).toBeCloseTo(410.8, 9);
  });

  it('refuses a stale edit from another tab instead of overwriting the newer change', async () => {
    const { db, ctx } = await freshDb();
    const [e] = (await addEntries(db, ctx, lunch('action-0001', [riceItem()]))).entries;
    await updateEntry(db, ctx, e.id, 1, { quantity: 2 }); // tab A
    expect(await code(updateEntry(db, ctx, e.id, 1, { quantity: 3 }))).toBe('StaleEdit'); // tab B read rev 1
    expect((await db.entries.get(e.id))!.amount.quantity).toBe(2);
  });

  it('refuses a future date, a missing entry and quantity together with amount', async () => {
    const { db, ctx } = await freshDb();
    const [e] = (await addEntries(db, ctx, lunch('action-0001', [riceItem()]))).entries;
    expect(await code(updateEntry(db, ctx, e.id, 1, { date: '2027-01-01' }))).toBe('InvalidRecord');
    expect(await code(updateEntry(db, ctx, 'entry-missing', 1, { quantity: 2 }))).toBe('NotFound');
    expect(await code(updateEntry(db, ctx, e.id, 1, { quantity: 2, amount: e.amount }))).toBe('InvalidRecord');
    expect(await code(updateEntry(db, ctx, e.id, 1, { quantity: -1 }))).toBe('InvalidRecord');
  });
});

describe('nutrient states survive storage', () => {
  it('keeps null (unknown), genuine 0, partial-free estimated values and provenance exactly', async () => {
    const { db, ctx, factory } = await freshDb();
    const items = [riceItem(), dalItem(150, 'estimated'), granolaItem()];
    await addEntries(db, ctx, lunch('action-0001', items), ids());
    db.close();
    const again = (await freshDb({ factory })).db;
    const reopened = await entriesForDate(again, TODAY);
    expect(reopened.map((e) => e.snapshot)).toEqual(items.map((i) => i.snapshot));
    const [rice, dal, bar] = reopened;
    expect(rice.snapshot.nutrients.addedSugar).toBe(0);
    expect(snapshotNutrition(rice.snapshot).addedSugar).toEqual({ value: 0, status: 'complete', missing: 0, estimated: false });
    expect(dal.snapshot.nutrients.fiber).toBeNull();
    expect(snapshotNutrition(dal.snapshot).fiber.status).toBe('unknown');
    expect(dal.amount.estimated).toBe(true);
    expect(snapshotNutrition(bar.snapshot).addedSugar.estimated).toBe(true);
    expect(bar.snapshot.nutrients.sodium).toBeNull();
    expect(bar.snapshot.addedSugarProvenance).toBe('label');
  });

  it('refuses a snapshot that turned an unknown value into a number', async () => {
    const { db, ctx } = await freshDb();
    const bad = dalItem();
    const snapshot = { ...bad.snapshot, nutrients: { ...bad.snapshot.nutrients, fiber: { value: 0, status: 'unknown', missing: 1, estimated: false } } }; // the V1 form
    expect(await code(addEntries(db, ctx, lunch('action-0001', [{ ...bad, snapshot: snapshot as never }])))).toBe('InvalidRecord');
    const contradictory = { ...bad.snapshot, nutrients: { ...bad.snapshot.nutrients, fiber: [0, 0, 0] } };
    expect(await code(addEntries(db, ctx, lunch('action-0002', [{ ...bad, snapshot: contradictory as never }])))).toBe('InvalidRecord');
    expect(await db.entries.count()).toBe(0);
  });
});


describe('entry order (saved meal order, M6)', () => {
  // Ids that sort against the item order, so only the stored position can keep it.
  const backwards = () => {
    let n = 1000;
    return () => `entry-${String(--n).padStart(6, '0')}`;
  };

  it('keeps the foods of one action in the order they were given, whatever their ids', async () => {
    const { db, ctx } = await freshDb();
    const r = await addEntries(db, ctx, lunch('action-0001', [riceItem(), dalItem(), granolaItem()]), backwards());
    expect(r.entries.map((e) => e.position)).toEqual([0, 1, 2]);
    const listed = await entriesForMeal(db, TODAY, 'lunch');
    expect(listed.map((e) => e.foodKey)).toEqual([riceItem().snapshot.source.id, dalItem().snapshot.source.id, granolaItem().snapshot.source.id]);
    expect((await entriesForDate(db, TODAY)).map((e) => e.id)).toEqual(listed.map((e) => e.id));
  });

  it('two actions sharing a timestamp never interleave their foods', async () => {
    const { db, ctx } = await freshDb();
    const next = backwards();
    await addEntries(db, ctx, lunch('action-0002', [riceItem(), dalItem()]), next);
    await addEntries(db, ctx, lunch('action-0001', [granolaItem(), riceItem()]), next);
    const listed = await entriesForMeal(db, TODAY, 'lunch');
    expect(listed.map((e) => `${e.actionId}:${e.position}`)).toEqual(['action-0001:0', 'action-0001:1', 'action-0002:0', 'action-0002:1']);
  });

  it('entries without a position (written before M6) stay valid and keep their id order', async () => {
    const { db, ctx } = await freshDb();
    const r = await addEntries(db, ctx, lunch('action-0001'), ids());
    await db.entries.bulkPut(r.entries.map(({ position: _p, ...e }) => e));
    const listed = await entriesForMeal(db, TODAY, 'lunch');
    expect(listed.map((e) => e.id)).toEqual(['entry-000001', 'entry-000002']);
    expect(listed.every((e) => e.position === undefined)).toBe(true);
  });
});
