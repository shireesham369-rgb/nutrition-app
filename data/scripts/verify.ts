// Verifies the committed food data against the official USDA files:
//   1. every downloaded file matches its recorded checksum;
//   2. a fresh build reproduces the committed outputs byte for byte;
//   3. source-level spot checks: selected values are read straight from the raw files, by a separate
//      simple reader that shares no code with the build, and compared with public/data/foods.json.
// Run with: npm run data:verify (after npm run data:download).
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { strFromU8, unzipSync } from 'fflate';
import * as XLSX from 'xlsx';
import type { FoodsFile, NutrientKey } from '../../src/nutrition/foodRecord.ts';
import { dataDir, readVerified, requiredSources, type SourceFile } from './sources.ts';

const root = resolve(dataDir, '..');
const failures: string[] = [];
const check = (ok: boolean, message: string) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${message}`);
  if (!ok) failures.push(message);
};

// 1. Checksums
const files = new Map<SourceFile['id'], Buffer>();
for (const src of requiredSources()) {
  try {
    files.set(src.id, readVerified(src));
    check(true, `checksum ${src.file}`);
  } catch (e) {
    check(false, (e as Error).message);
  }
}
if (failures.length) finish();

// 2. Reproducibility
const outputs = ['public/data/foods.json', 'public/data/recipes.json', 'public/data/search-index.json', 'public/data/search-notes.json', 'data/build-report.json'];
const tmp = mkdtempSync(join(tmpdir(), 'foods-verify-'));
try {
  execFileSync(process.execPath, [join(dataDir, 'scripts/build-foods.ts'), '--out', tmp], { stdio: 'ignore' });
  for (const p of outputs) check(readFileSync(join(tmp, p)).equals(readFileSync(join(root, p))), `rebuild reproduces ${p}`);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

// 3. Source-level spot checks
const foods = new Map((JSON.parse(readFileSync(join(root, 'public/data/foods.json'), 'utf8')) as FoodsFile).foods.map((f) => [f.id, f]));
const keys: NutrientKey[] = ['energy', 'protein', 'carbs', 'fat', 'fiber', 'sugar', 'addedSugar', 'sodium',
  // V2 nutrients
  'saturatedFat', 'omega3', 'vitaminA', 'vitaminC', 'vitaminD', 'vitaminE', 'vitaminK', 'thiamin', 'riboflavin', 'niacin', 'vitaminB6', 'folate', 'vitaminB12', 'calcium', 'iron', 'magnesium', 'phosphorus', 'potassium', 'zinc', 'copper', 'selenium',
];

/** Minimal reader: quoted CSV lines without embedded commas in the columns used here. */
function csvLines(zip: Buffer, name: string): string[][] {
  const entries = unzipSync(zip, { filter: (f) => f.name.endsWith(`/${name}`) });
  const text = strFromU8(Object.values(entries)[0]);
  return text.split('\n').slice(1).filter(Boolean).map((l) => l.split('","').map((c) => c.replace(/^"|"\r?$|"$/g, '')));
}

/** EPA and DHA are read separately: the stored omega-3 must equal their sum, and be unknown if either is. */
type RawKey = NutrientKey | 'epa' | 'dha';
const SR_IDS: Record<string, RawKey> = { '1008': 'energy', '1003': 'protein', '1005': 'carbs', '1004': 'fat', '1079': 'fiber', '2000': 'sugar', '1093': 'sodium',
  '1258': 'saturatedFat', '1278': 'epa', '1272': 'dha', '1106': 'vitaminA', '1162': 'vitaminC', '1114': 'vitaminD', '1109': 'vitaminE', '1185': 'vitaminK', '1165': 'thiamin', '1166': 'riboflavin', '1167': 'niacin', '1175': 'vitaminB6', '1190': 'folate', '1178': 'vitaminB12', '1087': 'calcium', '1089': 'iron', '1090': 'magnesium', '1091': 'phosphorus', '1092': 'potassium', '1095': 'zinc', '1098': 'copper', '1103': 'selenium' };
const FN_NBRS: Record<string, RawKey> = { '208': 'energy', '203': 'protein', '205': 'carbs', '204': 'fat', '291': 'fiber', '269': 'sugar', '307': 'sodium',
  '606': 'saturatedFat', '629': 'epa', '621': 'dha', '320': 'vitaminA', '401': 'vitaminC', '328': 'vitaminD', '323': 'vitaminE', '430': 'vitaminK', '404': 'thiamin', '405': 'riboflavin', '406': 'niacin', '415': 'vitaminB6', '435': 'folate', '418': 'vitaminB12', '301': 'calcium', '303': 'iron', '304': 'magnesium', '305': 'phosphorus', '306': 'potassium', '309': 'zinc', '312': 'copper', '317': 'selenium' };

function rawValues(rows: string[][], fdcId: string, ids: Record<string, RawKey>): Partial<Record<NutrientKey, number>> {
  const out: Partial<Record<RawKey, number>> = {};
  for (const r of rows) if (r[1] === fdcId && ids[r[2]] && r[3] !== '') out[ids[r[2]]] = Number(r[3]);
  const { epa, dha, ...app } = out;
  if (epa !== undefined && dha !== undefined) app.omega3 = Math.round((epa + dha) * 1e6) / 1e6;
  return app;
}

function compare(id: string, expected: Partial<Record<NutrientKey, number | null>>) {
  const food = foods.get(id);
  if (!food) return check(false, `${id} missing from foods.json`);
  for (const k of keys) {
    // A value withheld for consistency is kept in audit instead; compare the audited value.
    const stored = food.audit?.[k] ? food.audit[k]!.value : food.nutrients[keys.indexOf(k)];
    const want = expected[k] ?? null;
    check(stored === want, `${id} ${k}: raw ${want}, stored ${stored}`);
  }
}

// SR Legacy has no added sugar. It is unknown unless data/curated/added-sugar-reviews.csv reviews the food:
// "none" is a genuine 0 and "sweetener" equals the raw total sugar. (Read here with a separate simple parser.)
const reviews = new Map(
  readFileSync(join(root, 'data/curated/added-sugar-reviews.csv'), 'utf8').split('\n').slice(1).filter(Boolean)
    .map((l) => l.split(',')).map((c) => [c[0].replace('sr:', ''), c[1]]),
);
function srExpected(fdc: string) {
  const raw = rawValues(srRows, fdc, SR_IDS);
  const status = reviews.get(fdc);
  const addedSugar = status === 'none' ? 0 : status === 'sweetener' ? (raw.sugar ?? NaN) : null;
  return { ...raw, addedSugar };
}

// SR Legacy: whole milk, raw pigeon peas, table salt, white rice (all reviewed: no added sugar),
// granulated sugar (reviewed sweetener), a fast-food item (not reviewed: unknown)
const srRows = csvLines(files.get('sr_legacy')!, 'food_nutrient.csv');
for (const fdc of ['171265', '172436', '173468', '169756', '169655', '170720']) {
  compare(`sr:${fdc}`, srExpected(fdc));
}
check(reviews.get('170720') === undefined, 'sr:170720 has no added-sugar review, so its added sugar stays unknown');

// Foods chosen for the V2 nutrients: raw spinach, salmon, cod liver oil, sage and yeast extract spread
// (among the highest values of several vitamins and minerals).
{
  const wanted = ['Spinach, raw', 'Fish, salmon, Atlantic, farmed, cooked, dry heat', 'Fish oil, cod liver', 'Spices, sage, ground', 'Yeast extract spread'];
  for (const name of wanted) {
    const food = [...foods.values()].find((f) => f.dataset === 'sr' && f.name === name);
    if (!food) check(false, `no SR food named ${name}`);
    else compare(food.id, srExpected(food.id.slice(3)));
  }
}

// FNDDS + FPED: tea with milk, ketchup, roti, idli, dal, paneer
const fnRows = csvLines(files.get('fndds')!, 'food_nutrient.csv');
const codes = new Map(csvLines(files.get('fndds')!, 'survey_fndds_food.csv').map((r) => [r[1], r[0]]));
const wb = XLSX.read(files.get('fped')!, { type: 'buffer' });
const fpedRows = XLSX.utils.sheet_to_json<Record<string, number>>(wb.Sheets['FPED_2123']);
const fped = new Map(fpedRows.map((r) => [String(r.FOODCODE), r['ADD_SUGARS (tsp. eq.)']]));
for (const code of ['92306800', '74401010', '51300175', '55702000', '41305050', '14110050']) {
  const tsp = fped.get(code);
  const added = tsp === undefined ? null : Math.round(tsp * 4.2 * 1e6) / 1e6;
  compare(`fndds:${code}`, { ...rawValues(fnRows, codes.get(code)!, FN_NBRS), addedSugar: added });
}

finish();

function finish(): never {
  console.log(failures.length ? `\n${failures.length} check(s) failed` : '\nAll checks passed');
  process.exit(failures.length ? 1 : 0);
}
