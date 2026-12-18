// USDA Food Patterns Equivalents Database (FPED) 2021–2023: added sugar for FNDDS foods.
// FPED gives each component per 100 g of food (documentation, "Overview"). Added sugars
// are in teaspoon equivalents, where "Added sugars (g) / 4.2 = teaspoon equivalents"
// (documentation, section 36 "Added Sugars", p. 40). So grams = teaspoon equivalents × 4.2.

export const GRAMS_PER_TSP_EQ = 4.2;

/** Added sugar above total sugar by more than this many grams per 100 g is treated as inconsistent. */
export const CONFLICT_TOLERANCE_G = 0.5;

export const ADDED_SUGARS_COLUMN = 'ADD_SUGARS (tsp. eq.)';

export function tspEqToGrams(tspEq: number): number {
  return Math.round(tspEq * GRAMS_PER_TSP_EQ * 1e6) / 1e6;
}

/** Reads the FPED sheet rows (first row is the header) into food code → added sugar teaspoon equivalents. */
export function parseFpedRows(rows: unknown[][]): Map<string, number> {
  const header = rows[0].map((h) => String(h).trim());
  const codeCol = header.indexOf('FOODCODE');
  const sugarCol = header.indexOf(ADDED_SUGARS_COLUMN);
  if (codeCol < 0 || sugarCol < 0) throw new Error(`FPED: expected columns FOODCODE and ${ADDED_SUGARS_COLUMN}`);
  const out = new Map<string, number>();
  for (const row of rows.slice(1)) {
    if (row[codeCol] === undefined || row[codeCol] === '') continue;
    const code = String(row[codeCol]);
    const value = Number(row[sugarCol]);
    if (!Number.isFinite(value) || value < 0) throw new Error(`FPED: invalid added sugar for ${code}: ${row[sugarCol]}`);
    if (out.has(code)) throw new Error(`FPED: duplicate food code ${code}`);
    out.set(code, value);
  }
  return out;
}

export type AddedSugarResult =
  | { status: 'ok'; grams: number }
  | { status: 'conflict'; grams: number; reason: string };

/**
 * Applies the approved safeguard: an FPED value materially above the food's total sugar
 * is kept for audit but shown as unavailable.
 */
export function checkAddedSugar(addedGrams: number, totalSugar: number | null): AddedSugarResult {
  if (totalSugar !== null && addedGrams > totalSugar + CONFLICT_TOLERANCE_G) {
    return {
      status: 'conflict',
      grams: addedGrams,
      reason: `FPED added sugar ${addedGrams} g exceeds total sugar ${totalSugar} g by more than ${CONFLICT_TOLERANCE_G} g`,
    };
  }
  return { status: 'ok', grams: addedGrams };
}
