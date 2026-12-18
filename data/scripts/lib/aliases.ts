// Reads data/curated/aliases.csv. Columns:
//   food_id       a food in foods.json (sr:<FDC ID> or fndds:<food code>)
//   display_name  the familiar name, always stating the actual food and its preparation state
//   match         exact: other names for this same food in this same state
//                 closest: names of a related food USDA lacks, for which this is the nearest record
//   aliases_en, aliases_hi, aliases_te   search terms, separated by "|"
//   note          required for closest rows: how this record differs from the food those names mean
//   evidence      why the names fit this record (USDA description, common-name reference)
// A food may have one exact row and one closest row, with the same display_name.
import type { AliasRow } from './buildFoods.ts';
import { parseCsv } from './io.ts';

const split = (s: string | undefined) =>
  (s ?? '')
    .split('|')
    .map((t) => t.trim())
    .filter(Boolean);

export function readAliases(text: string): AliasRow[] {
  const byFood = new Map<string, AliasRow>();
  parseCsv(text).forEach((r, i) => {
    const line = i + 2;
    const foodId = r.food_id?.trim();
    const displayName = r.display_name?.trim();
    if (!foodId) throw new Error(`aliases.csv line ${line}: food_id is required`);
    if (!displayName) throw new Error(`aliases.csv line ${line}: display_name is required`);
    if (!r.evidence?.trim()) throw new Error(`aliases.csv line ${line}: evidence is required`);
    if (r.match !== 'exact' && r.match !== 'closest') throw new Error(`aliases.csv line ${line}: match must be exact or closest`);
    const terms = [...new Set([...split(r.aliases_en), ...split(r.aliases_hi), ...split(r.aliases_te)])];
    let row = byFood.get(foodId);
    if (!row) byFood.set(foodId, (row = { foodId, alias: { displayName, terms: [] } }));
    if (row.alias.displayName !== displayName) throw new Error(`aliases.csv line ${line}: ${foodId} has two display names`);
    if (r.match === 'exact') {
      if (row.alias.terms.length > 0) throw new Error(`aliases.csv line ${line}: ${foodId} has two exact rows`);
      row.alias.terms = terms;
    } else {
      if (row.alias.closest) throw new Error(`aliases.csv line ${line}: ${foodId} has two closest rows`);
      if (!r.note?.trim()) throw new Error(`aliases.csv line ${line}: a closest match needs a note explaining the difference`);
      if (terms.length === 0) throw new Error(`aliases.csv line ${line}: a closest row needs terms`);
      row.alias.closest = { terms, note: r.note.trim() };
    }
  });
  const rows = [...byFood.values()];
  for (const { foodId, alias } of rows) {
    const exact = new Set(alias.terms.map((t) => t.toLowerCase()));
    for (const t of alias.closest?.terms ?? []) {
      if (exact.has(t.toLowerCase())) throw new Error(`aliases.csv: "${t}" is both exact and closest for ${foodId}`);
    }
  }
  return rows;
}
