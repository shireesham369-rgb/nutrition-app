// Builds the bundled food data from the verified USDA files in data/raw/.
//   node data/scripts/build-foods.ts            writes public/data/ and data/build-report.json
//   node data/scripts/build-foods.ts --out DIR  writes the same files under DIR (used by data:verify)
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { NUTRIENTS, type FoodsFile } from '../../src/nutrition/foodRecord.ts';
import { buildFoods, type AddedSugarReview, type FoundationPairing, type WithheldValues } from './lib/buildFoods.ts';
import { parseFpedRows } from './lib/fped.ts';
import { openZip, parseCsv, readFpedSheet } from './lib/io.ts';
import { verifyNutrientTable } from './lib/nutrientMap.ts';
import { readAliases } from './lib/aliases.ts';
import { readRecipes } from './lib/recipes.ts';
import { buildSearchIndex } from '../../src/search/searchIndex.ts';
import { dataDir, readSources, readVerified, type SourceFile } from './sources.ts';
import { completeness, serializeFoods } from './lib/output.ts';

const EXPECTED = { sr: 7448, fndds: 5280 };

const outIdx = process.argv.indexOf('--out');
const outRoot = outIdx > 0 ? resolve(process.argv[outIdx + 1]) : resolve(dataDir, '..');
const curated = join(dataDir, 'curated');

const sources = readSources();
const src = (id: SourceFile['id']) => sources.files.find((f) => f.id === id)!;

const sr = openZip(readVerified(src('sr_legacy')));
const fn = openZip(readVerified(src('fndds')));
verifyNutrientTable(sr('nutrient.csv'), 'SR Legacy');
verifyNutrientTable(fn('nutrient.csv'), 'FNDDS');

const pairings: FoundationPairing[] = parseCsv(readFileSync(join(curated, 'foundation-pairings.csv'), 'utf8')).map((r) => ({
  srFdcId: r.sr_fdc_id,
  foundationFdcId: r.foundation_fdc_id,
  nutrients: r.nutrients.split('|').filter(Boolean) as FoundationPairing['nutrients'],
  reviewedBy: r.reviewed_by,
  note: r.note,
}));
let foundation = null;
if (pairings.length > 0) {
  const fd = openZip(readVerified(src('foundation')));
  verifyNutrientTable(fd('nutrient.csv'), 'Foundation');
  foundation = { food: fd('food.csv'), foodNutrient: fd('food_nutrient.csv') };
}

const withheld: WithheldValues[] = parseCsv(readFileSync(join(curated, 'withheld-values.csv'), 'utf8')).map((r) => {
  if (!r.evidence?.trim() || !r.reviewed_by?.trim()) throw new Error(`withheld-values.csv: ${r.food_id} needs evidence and reviewed_by`);
  return { foodId: r.food_id, nutrients: r.nutrients.split('|').filter(Boolean) as WithheldValues['nutrients'], reason: r.reason };
});
const addedSugarReviews: AddedSugarReview[] = parseCsv(readFileSync(join(curated, 'added-sugar-reviews.csv'), 'utf8')).map((r) => {
  if (!r.reviewed_by?.trim()) throw new Error(`added-sugar-reviews.csv: ${r.food_id} needs reviewed_by`);
  return { foodId: r.food_id, status: r.status as AddedSugarReview['status'], usdaName: r.usda_name, reason: r.reason };
});
const aliases = readAliases(readFileSync(join(curated, 'aliases.csv'), 'utf8'));
const result = buildFoods({
  sr: {
    food: sr('food.csv'),
    foodNutrient: sr('food_nutrient.csv'),
    foodPortion: sr('food_portion.csv'),
    category: sr('food_category.csv'),
  },
  fndds: {
    food: fn('food.csv'),
    surveyFood: fn('survey_fndds_food.csv'),
    foodNutrient: fn('food_nutrient.csv'),
    foodPortion: fn('food_portion.csv'),
    wweiaCategory: fn('wweia_food_category.csv'),
  },
  fped: parseFpedRows(readFpedSheet(readVerified(src('fped')))),
  pairings,
  foundation,
  aliases,
  withheld,
  addedSugarReviews,
});

const counts = {
  sr: result.foods.filter((f) => f.dataset === 'sr').length,
  fndds: result.foods.filter((f) => f.dataset === 'fndds').length,
};
if (counts.sr !== EXPECTED.sr || counts.fndds !== EXPECTED.fndds) {
  throw new Error(`Food count changed: ${JSON.stringify(counts)}, expected ${JSON.stringify(EXPECTED)}`);
}

const info = (id: SourceFile['id']) => ({ name: src(id).dataset, release: src(id).release, url: src(id).url });
const foodsFile: FoodsFile = {
  format: 1,
  nutrients: NUTRIENTS,
  datasets: { sr: info('sr_legacy'), fndds: info('fndds'), fped: info('fped'), foundation: info('foundation') },
  categories: result.categories,
  foods: result.foods,
};
const recipesFile = readRecipes(readFileSync(join(curated, 'recipes.json'), 'utf8'), result.foods);
const index = buildSearchIndex(result.foods, recipesFile.recipes);

const searchNotes = parseCsv(readFileSync(join(curated, 'search-notes.csv'), 'utf8')).map((r) => {
  const terms = r.terms.split('|').map((t) => t.trim()).filter(Boolean);
  if (terms.length === 0 || !r.note?.trim()) throw new Error('search-notes.csv: every row needs terms and a note');
  return { terms, note: r.note.trim() };
});

const outputs: Record<string, string> = {
  'public/data/foods.json': serializeFoods(foodsFile),
  'public/data/recipes.json': JSON.stringify(recipesFile, null, 2) + '\n',
  'public/data/search-index.json': JSON.stringify(index) + '\n',
  'public/data/search-notes.json': JSON.stringify({ format: 1, notes: searchNotes }, null, 2) + '\n',
};
const sizes = Object.fromEntries(
  Object.entries(outputs).map(([p, text]) => [p, { bytes: Buffer.byteLength(text), gzipBytes: gzipSync(text, { level: 9 }).length }]),
);
const byCheck = (check: string) => result.flags.filter((f) => f.check === check);
const report = {
  counts: { ...counts, total: counts.sr + counts.fndds, recipes: recipesFile.recipes.length, aliasedFoods: aliases.length },
  removed: result.removed,
  completeness: completeness(result.foods),
  aliases: {
    foodsWithExactTerms: aliases.filter((a) => a.alias.terms.length > 0).length,
    foodsWithClosestTerms: aliases.filter((a) => a.alias.closest).length,
    exactTerms: aliases.reduce((n, a) => n + a.alias.terms.length, 0),
    closestTerms: aliases.reduce((n, a) => n + (a.alias.closest?.terms.length ?? 0), 0),
  },
  foundationPairings: pairings.length,
  sizes,
  flags: {
    summary: Object.fromEntries([...new Set(result.flags.map((f) => f.check))].sort().map((c) => [c, byCheck(c).length])),
    items: result.flags,
  },
};
outputs['data/build-report.json'] = JSON.stringify(report, null, 2) + '\n';

for (const [path, text] of Object.entries(outputs)) {
  const full = join(outRoot, path);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, text);
}
console.log(JSON.stringify({ counts: report.counts, flags: report.flags.summary, sizes }, null, 2));
