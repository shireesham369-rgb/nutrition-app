// Practical portions as picker options. Only units with a real gram weight (or a defined serving) are
// offered; nothing is invented (spec rule 2 and the practical portions table).
import { availableUnits, type LoggableItem, type UnitChoice } from '../nutrition/amount.ts';
import type { ResolvedAmount } from '../nutrition/amount.ts';
import { snapshotNutrition } from '../nutrition/snapshot.ts';
import type { EntryRecord } from '../storage/index.ts';
import { unitWord } from './entries.ts';

export interface UnitOption {
  key: string;
  label: string;
  detail?: string;
}

const GRAMS = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });

export function unitKey(u: UnitChoice): string {
  switch (u.kind) {
    case 'grams':
      return 'g';
    case 'measure':
      return `m:${u.label}`;
    case 'serving':
      return 's';
    case 'personal':
      return `p:${u.label}`;
  }
}

/** The unit options of an item, grams once (Weighed or Estimated is chosen separately). */
export function unitOptions(item: LoggableItem): UnitOption[] {
  const seen = new Set<string>();
  const out: UnitOption[] = [];
  for (const u of availableUnits(item)) {
    const key = unitKey(u);
    if (seen.has(key)) continue;
    seen.add(key);
    if (u.kind === 'grams') out.push({ key, label: 'grams', detail: 'Weighed or estimated' });
    else if (u.kind === 'measure') {
      const m = item.measures.find((x) => x.label === u.label);
      out.push({ key, label: `${unitWord(u.label)} (${GRAMS.format(u.grams)} g)`, detail: m?.basis === 'label-measure' ? 'Label measure' : 'Database measure' });
    } else if (u.kind === 'serving') {
      const g = item.serving?.grams;
      out.push({ key, label: `${unitWord(item.serving?.label ?? 'serving')}${g ? ` (${GRAMS.format(g)} g)` : ''}`, detail: 'Serving, as defined' });
    } else {
      const p = item.personalUnits.find((x) => x.label === u.label);
      out.push({ key, label: `${u.label}${p ? ` (${GRAMS.format(p.grams)} g)` : ''}`, detail: 'Your measure' });
    }
  }
  return out;
}

/** The unit choice for an option key; grams carry Weighed or Estimated (the default is Estimated). */
export function choiceFor(item: LoggableItem, key: string, measured: 'weighed' | 'estimated' = 'estimated'): UnitChoice {
  if (key === 'g') return { kind: 'grams', measured };
  if (key === 's') return { kind: 'serving' };
  if (key.startsWith('p:')) return { kind: 'personal', label: key.slice(2) };
  const label = key.slice(2);
  const m = item.measures.find((x) => x.label === label);
  if (!m) throw new Error(`No measure ${label}`);
  return { kind: 'measure', label, grams: m.grams };
}

/** The label of the current option for a unit pill. */
export function unitPillLabel(options: readonly UnitOption[], key: string): string {
  return options.find((o) => o.key === key)?.label ?? key;
}

/** The first unit offered: a serving, then the first household measure, else grams. */
export function defaultUnitKey(item: LoggableItem): string {
  const opts = unitOptions(item);
  return (opts.find((o) => o.key === 's') ?? opts.find((o) => o.key.startsWith('m:')) ?? opts[0])?.key ?? 'g';
}

/**
 * A loggable item rebuilt from an entry's own snapshot, so an entry can be edited without its source
 * (which may since have changed or been deleted). It offers the entry's own unit, and grams when the
 * snapshot is per gram.
 */
export function itemFromEntry(entry: EntryRecord): LoggableItem {
  const s = entry.snapshot;
  const a: ResolvedAmount = entry.amount;
  const nutrients = snapshotNutrition(s);
  const perGram = s.per === 'gram' ? nutrients : null;
  return {
    kind: s.source.kind,
    id: s.source.id,
    name: s.source.name,
    perGram,
    perServing: s.per === 'serving' ? nutrients : null,
    serving: s.per === 'serving' ? { label: a.unitLabel, grams: s.servingGrams } : null,
    measures: perGram && a.unit.kind === 'measure' ? [{ label: a.unit.label, grams: a.unit.grams, basis: a.basis === 'label-measure' ? 'label-measure' : 'database-measure' }] : [],
    personalUnits: perGram && a.unit.kind === 'personal' && a.gramsPerUnit ? [{ label: a.unit.label, grams: a.gramsPerUnit }] : [],
    addedSugarProvenance: s.addedSugarProvenance,
  };
}
