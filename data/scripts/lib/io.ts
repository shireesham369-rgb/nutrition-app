// File reading helpers for the build: zipped USDA CSVs, the FPED spreadsheet and curated CSVs.
import { parse } from 'csv-parse/sync';
import { unzipSync, strFromU8 } from 'fflate';
import * as XLSX from 'xlsx';
import type { Row } from './buildFoods.ts';

export function parseCsv(text: string): Row[] {
  return parse(text, { columns: true, skip_empty_lines: true, bom: true, trim: false }) as Row[];
}

/** Opens a FoodData Central zip and returns a reader for its CSV files by base name. */
export function openZip(buf: Uint8Array): (name: string) => Row[] {
  const files = unzipSync(buf, { filter: (f) => f.name.endsWith('.csv') });
  return (name: string) => {
    const path = Object.keys(files).find((p) => p.endsWith(`/${name}`) || p === name);
    if (!path) throw new Error(`${name} not found in zip`);
    return parseCsv(strFromU8(files[path]));
  };
}

/** Rows of the FPED data sheet, as arrays, header first. */
export function readFpedSheet(buf: Uint8Array): unknown[][] {
  const wb = XLSX.read(buf, { type: 'buffer' });
  const sheet = wb.Sheets['FPED_2123'];
  if (!sheet) throw new Error(`FPED: sheet FPED_2123 not found (sheets: ${wb.SheetNames.join(', ')})`);
  return XLSX.utils.sheet_to_json(sheet, { header: 1, raw: true }) as unknown[][];
}
