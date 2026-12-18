// Log entries: add by action (idempotent), read, edit, move, delete and Undo.
import { withQuantity, type ResolvedAmount } from '../nutrition/amount.ts';
import { assertLoggableDate, isValidDateKey } from '../nutrition/dates.ts';
import type { NutritionSnapshot } from '../nutrition/snapshot.ts';
import { writeTransaction, type NutritionDb, type WriteContext } from './db.ts';
import { StorageError } from './errors.ts';
import { MEAL_SLOTS, validateEntry, type ActionMeta, type EntryRecord, type MealSlot } from './records.ts';

/** How long action metadata is kept after an action, so a late retry is still recognised. */
export const ACTION_RETENTION_DAYS = 7;

export interface NewEntryItem {
  amount: ResolvedAmount;
  snapshot: NutritionSnapshot;
  /** Set when a Repeat copies the snapshot of a permanently deleted source. */
  valuesFrom?: string;
}

export interface AddAction {
  /** Made once per tap; an accidental resubmission reuses it, a deliberate new add gets a new one. */
  actionId: string;
  date: string;
  meal: MealSlot;
  items: NewEntryItem[];
}

export interface AddResult {
  /** The entries this action created that still exist. */
  entries: EntryRecord[];
  /** True when the action id was already applied: nothing was written. */
  duplicate: boolean;
  /** For a duplicate: whether its entries were since undone or deleted. */
  status: 'applied' | 'undone' | 'partly-deleted';
  /** Pass to `undo` to remove exactly these entries. */
  undo: UndoToken;
}

export type UndoToken =
  | { kind: 'add'; actionId: string; epoch: string }
  | { kind: 'delete'; entries: EntryRecord[]; epoch: string };

function stableStringify(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(stableStringify).join(',')}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${stableStringify(o[k])}`).join(',')}}`;
}

/** SHA-256 of an action's payload. Computed before the transaction (crypto is not IndexedDB work). */
export async function actionFingerprint(action: AddAction): Promise<string> {
  const payload = stableStringify({ date: action.date, meal: action.meal, items: action.items });
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(payload));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

const actionKey = (actionId: string) => `action:${actionId}` as const;

/**
 * Adds the entries of one action (a quick add, a saved meal or a Repeat) in one transaction.
 * - The same action id with the same payload is a retry: nothing is written, even after its entries
 *   were undone or deleted (within the retention period).
 * - The same action id with a different payload is refused (`ConflictingAction`).
 * - Concurrent submissions run one after another inside IndexedDB, so only one is applied.
 */
export async function addEntries(db: NutritionDb, ctx: WriteContext, action: AddAction, newId: () => string = () => crypto.randomUUID()): Promise<AddResult> {
  if (!MEAL_SLOTS.includes(action.meal)) throw new StorageError('InvalidRecord', 'Unknown meal', [String(action.meal)]);
  if (!Array.isArray(action.items) || action.items.length === 0) throw new StorageError('InvalidRecord', 'An action needs at least one item');
  assertDate(action.date, ctx.now);
  const at = ctx.now.toISOString();
  const records: EntryRecord[] = action.items.map((item) => ({
    id: newId(),
    actionId: action.actionId,
    date: action.date,
    meal: action.meal,
    foodKey: item.snapshot.source.id,
    amount: item.amount,
    snapshot: item.snapshot,
    ...(item.valuesFrom ? { valuesFrom: item.valuesFrom } : {}),
    createdAt: at,
    updatedAt: at,
    rev: 1,
  }));
  const problems = records.flatMap((r, i) => validateEntry(r, `items[${i}]`).list);
  if (problems.length) throw new StorageError('InvalidRecord', 'The entry could not be saved', problems);
  const fingerprint = await actionFingerprint(action);
  const undo: UndoToken = { kind: 'add', actionId: action.actionId, epoch: ctx.epoch };

  return writeTransaction(db, ctx, 'Saving the entry', [db.entries], async () => {
    const existing = (await db.meta.get(actionKey(action.actionId))) as ActionMeta | undefined;
    if (existing) {
      if (existing.fingerprint !== fingerprint) {
        throw new StorageError('ConflictingAction', 'This action was already saved with different foods or amounts. Nothing was changed.');
      }
      const still = await db.entries.where('actionId').equals(action.actionId).toArray();
      const status = existing.status === 'undone' ? 'undone' : still.length < existing.entryIds.length ? 'partly-deleted' : 'applied';
      return { entries: still, duplicate: true, status, undo };
    }
    await db.entries.bulkAdd(records);
    const meta: ActionMeta = { key: actionKey(action.actionId), actionId: action.actionId, fingerprint, entryIds: records.map((r) => r.id), status: 'applied', createdAt: at };
    await db.meta.put(meta);
    return { entries: records, duplicate: false, status: 'applied', undo };
  });
}

function assertDate(date: string, now: Date) {
  try {
    assertLoggableDate(date, now);
  } catch (e) {
    throw new StorageError('InvalidRecord', (e as Error).message, [`date: ${date}`]);
  }
}

/** Undo of one action: removes exactly that action's entries, or puts deleted entries back unchanged. */
export async function undo(db: NutritionDb, ctx: WriteContext, token: UndoToken): Promise<{ changed: number }> {
  if (token.epoch !== ctx.epoch) throw new StorageError('StaleSession', 'This can no longer be undone: your data was restored or deleted since.');
  if (token.kind === 'add') {
    return writeTransaction(db, ctx, 'Undo', [db.entries], async () => {
      const removed = await db.entries.where('actionId').equals(token.actionId).delete();
      const meta = (await db.meta.get(actionKey(token.actionId))) as ActionMeta | undefined;
      if (meta) await db.meta.put({ ...meta, status: 'undone' } as ActionMeta);
      return { changed: removed };
    });
  }
  return writeTransaction(db, ctx, 'Undo', [db.entries], async () => {
    const ids = token.entries.map((e) => e.id);
    const present = (await db.entries.bulkGet(ids)).filter(Boolean);
    if (present.length) throw new StorageError('StaleEdit', 'These entries already exist again. Nothing was changed.');
    await db.entries.bulkAdd(token.entries);
    return { changed: token.entries.length };
  });
}

/** Deletes entries in one transaction and returns an Undo token that restores them exactly. */
export async function deleteEntries(db: NutritionDb, ctx: WriteContext, ids: string[]): Promise<{ deleted: EntryRecord[]; undo: UndoToken }> {
  return writeTransaction(db, ctx, 'Deleting the entry', [db.entries], async () => {
    const found = (await db.entries.bulkGet(ids)).filter((e): e is EntryRecord => !!e);
    if (found.length !== ids.length) throw new StorageError('NotFound', 'An entry was already deleted, perhaps in another tab. Nothing was changed.');
    await db.entries.bulkDelete(ids);
    return { deleted: found, undo: { kind: 'delete', entries: found, epoch: ctx.epoch } };
  });
}

export interface EntryChanges {
  /** A new quantity in the same unit, rescaled from the entry's own snapshot. */
  quantity?: number;
  /** A new resolved amount (another unit); it must be usable with the snapshot. */
  amount?: ResolvedAmount;
  meal?: MealSlot;
  /** Today or an earlier date. */
  date?: string;
}

/**
 * Edits one entry. `expectedRev` is the rev the screen read: if another tab changed the entry since,
 * the edit is refused instead of overwriting the newer change. The snapshot itself never changes.
 */
export async function updateEntry(db: NutritionDb, ctx: WriteContext, id: string, expectedRev: number, changes: EntryChanges): Promise<EntryRecord> {
  if (changes.quantity !== undefined && changes.amount !== undefined) throw new StorageError('InvalidRecord', 'Give a quantity or an amount, not both');
  if (changes.date !== undefined) assertDate(changes.date, ctx.now);
  return writeTransaction(db, ctx, 'Saving the change', [db.entries], async () => {
    const current = await db.entries.get(id);
    if (!current) throw new StorageError('NotFound', 'This entry was deleted, perhaps in another tab.');
    if (current.rev !== expectedRev) throw new StorageError('StaleEdit', 'This entry was changed in another tab. Reload it to see the latest version.');
    let amount = current.amount;
    try {
      if (changes.quantity !== undefined) amount = withQuantity(current.amount, changes.quantity);
      if (changes.amount !== undefined) amount = changes.amount;
    } catch (e) {
      throw new StorageError('InvalidRecord', (e as Error).message);
    }
    const next: EntryRecord = {
      ...current,
      amount,
      meal: changes.meal ?? current.meal,
      date: changes.date ?? current.date,
      updatedAt: ctx.now.toISOString(),
      rev: current.rev + 1,
    };
    const problems = validateEntry(next).list;
    if (problems.length) throw new StorageError('InvalidRecord', 'The change could not be saved', problems);
    await db.entries.put(next);
    return next;
  });
}

/** Entries of one meal on one date, oldest first. */
export async function entriesForMeal(db: NutritionDb, date: string, meal: MealSlot): Promise<EntryRecord[]> {
  checkDate(date);
  return (await db.entries.where('[date+meal]').equals([date, meal]).toArray()).sort(byCreated);
}

/** Entries of one date, oldest first. */
export async function entriesForDate(db: NutritionDb, date: string): Promise<EntryRecord[]> {
  checkDate(date);
  return (await db.entries.where('date').equals(date).toArray()).sort(byCreated);
}

/** Entries from `from` to `to`, inclusive. */
export async function entriesInRange(db: NutritionDb, from: string, to: string): Promise<EntryRecord[]> {
  checkDate(from);
  checkDate(to);
  return (await db.entries.where('date').between(from, to, true, true).toArray()).sort(byCreated);
}

/** Removes action metadata older than the retention period. Run when the app opens. */
export async function pruneActions(db: NutritionDb, now: Date): Promise<number> {
  const cutoff = new Date(now.getTime() - ACTION_RETENTION_DAYS * 86_400_000).toISOString();
  return db.transaction('rw', db.meta, async () => {
    const old = (await db.meta.where('key').startsWith('action:').toArray()).filter((m) => (m as ActionMeta).createdAt < cutoff);
    await db.meta.bulkDelete(old.map((m) => m.key));
    return old.length;
  });
}

const byCreated = (a: EntryRecord, b: EntryRecord) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : a.id < b.id ? -1 : 1);
function checkDate(d: string) {
  if (!isValidDateKey(d)) throw new StorageError('InvalidRecord', 'Not a calendar date', [String(d)]);
}
