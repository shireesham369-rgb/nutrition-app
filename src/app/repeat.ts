// Repeat a previous meal (spec "Repeat a previous meal", M6 plan 3.4): how each food of the source
// meal is offered again. Pure, so every rule has a unit test.
// - The food at its current version, at its previous portion (like quick add and saved meals), with
//   "Updated since [date]" when the item changed since.
// - If the previous unit no longer exists, the same gram amount; with no gram weight, the person
//   chooses a portion first.
// - Only a permanently deleted source copies the historical snapshot, marked "Values from [date]".
import { resolveAmount, withQuantity, type ResolvedAmount } from '../nutrition/amount.ts';
import { resolveFoodKey, type Catalog, type EntryRecord, type NewEntryItem } from '../storage/index.ts';
import { entryItem, type ResolvedOk } from './logging.ts';
import { itemFromEntry } from './units.ts';

export type RepeatLine =
  | { kind: 'current'; entry: EntryRecord; resolved: ResolvedOk; amount: ResolvedAmount; updated: boolean; gramsFallback: boolean }
  | { kind: 'snapshot'; entry: EntryRecord; amount: ResolvedAmount; valuesFrom: string }
  | { kind: 'needs-portion'; entry: EntryRecord; resolved: ResolvedOk };

/** True when the item changed since the entry was logged: a new My Menu version, or a new USDA release. */
export function changedSince(entry: EntryRecord, resolved: ResolvedOk): boolean {
  const was = entry.snapshot.source;
  if (resolved.version !== undefined && was.version !== undefined) return resolved.version !== was.version;
  if (resolved.datasetRelease && was.datasetRelease) return resolved.datasetRelease !== was.datasetRelease;
  return false;
}

export function repeatLine(entry: EntryRecord, sourceDate: string, catalog: Catalog): RepeatLine {
  const resolved = resolveFoodKey(entry.foodKey, catalog);
  if (!resolved.ok) {
    // Permanently deleted: the entry's own snapshot, at the same amount.
    return { kind: 'snapshot', entry, amount: entry.amount, valuesFrom: entry.valuesFrom ?? sourceDate };
  }
  const updated = changedSince(entry, resolved);
  try {
    return { kind: 'current', entry, resolved, amount: resolveAmount(resolved.item, { quantity: entry.amount.quantity, unit: entry.amount.unit }), updated, gramsFallback: false };
  } catch {
    // The previous unit no longer exists on the item.
  }
  if (entry.amount.grams !== null && resolved.item.perGram) {
    try {
      const amount = resolveAmount(resolved.item, { quantity: entry.amount.grams, unit: { kind: 'grams', measured: entry.amount.estimated ? 'estimated' : 'weighed' } });
      return { kind: 'current', entry, resolved, amount, updated, gramsFallback: true };
    } catch {
      // Fall through to portion selection.
    }
  }
  return { kind: 'needs-portion', entry, resolved };
}

export function repeatLines(source: { date: string; entries: EntryRecord[] }, catalog: Catalog): RepeatLine[] {
  return source.entries.map((e) => repeatLine(e, source.date, catalog));
}

export function lineName(line: RepeatLine): string {
  return line.kind === 'snapshot' ? line.entry.snapshot.source.name : line.resolved.item.name;
}

/** The line at a new quantity, or null when that quantity cannot be used. */
export function withLineQuantity(line: RepeatLine, quantity: number): RepeatLine | null {
  if (line.kind === 'needs-portion') return null;
  try {
    return { ...line, amount: withQuantity(line.amount, quantity) };
  } catch {
    return null;
  }
}

/** The new entry for a line, or null for a food that still needs a portion. */
export function repeatItem(line: RepeatLine): NewEntryItem | null {
  if (line.kind === 'needs-portion') return null;
  if (line.kind === 'snapshot') return { amount: line.amount, snapshot: line.entry.snapshot, valuesFrom: line.valuesFrom, ...(line.entry.origin ? { origin: line.entry.origin } : {}) };
  return entryItem(line.resolved, line.amount, line.entry.origin);
}

/** The loggable item behind a line, for nutrition previews. */
export function lineItem(line: RepeatLine) {
  return line.kind === 'snapshot' ? itemFromEntry(line.entry) : line.resolved.item;
}
