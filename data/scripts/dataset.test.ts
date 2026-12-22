// @vitest-environment node
// Checks the committed food data (public/data) without the raw USDA files, so it runs in every CI job.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { NUTRIENTS, type FoodRecord, type FoodsFile, type NutrientKey, type RecipesFile } from '../../src/nutrition/foodRecord.ts';

const path = (p: string) => new URL(`../../${p}`, import.meta.url);
const raw = (p: string) => readFileSync(path(p));
const foodsFile = JSON.parse(raw('public/data/foods.json').toString()) as FoodsFile;
const recipesFile = JSON.parse(raw('public/data/recipes.json').toString()) as RecipesFile;
const report = JSON.parse(raw('data/build-report.json').toString());
const foods = new Map(foodsFile.foods.map((f) => [f.id, f]));
const idx = (k: NutrientKey) => NUTRIENTS.findIndex((n) => n.key === k);
const v = (id: string, k: NutrientKey) => foods.get(id)!.nutrients[idx(k)];

describe('bundled foods', () => {
  it('has the measured counts: 7,448 SR Legacy and 5,280 FNDDS foods', () => {
    const all = foodsFile.foods;
    expect(all.filter((f) => f.dataset === 'sr')).toHaveLength(7448);
    expect(all.filter((f) => f.dataset === 'fndds')).toHaveLength(5280);
    expect(new Set(all.map((f) => f.id)).size).toBe(all.length);
  });

  it('keeps every value V1 released: all eight nutrients of all 12,728 foods, unknowns included', () => {
    const v1 = JSON.stringify(foodsFile.foods.map((f) => [f.id, f.nutrients.slice(0, 8)]));
    // The same calculation on public/data/foods.json of V1.0.0 (main at 33ceb9d).
    expect(createHash('sha256').update(v1).digest('hex')).toBe('f9150bc1f7c865e62cdcba1fb37adb2d9349624fee2abdcfddd7fca6c2729a88');
  });

  it('records the 29 nutrients per 100 g, the V1 ones first and in their V1 order, with their units, and each dataset release', () => {
    expect(foodsFile.nutrients.map((n) => `${n.key}:${n.unit}`)).toEqual([
      'energy:kcal', 'protein:g', 'carbs:g', 'fat:g', 'fiber:g', 'sugar:g', 'addedSugar:g', 'sodium:mg',
      'saturatedFat:g', 'omega3:g', 'vitaminA:µg', 'vitaminC:mg', 'vitaminD:µg', 'vitaminE:mg', 'vitaminK:µg',
      'thiamin:mg', 'riboflavin:mg', 'niacin:mg', 'vitaminB6:mg', 'folate:µg', 'vitaminB12:µg', 'calcium:mg',
      'iron:mg', 'magnesium:mg', 'phosphorus:mg', 'potassium:mg', 'zinc:mg', 'copper:mg', 'selenium:µg',
    ]);
    expect(foodsFile.format).toBe(2);
    expect(foodsFile.datasets.sr.release).toBe('2018-04');
    expect(foodsFile.datasets.fped.name).toMatch(/FPED/);
  });

  it('never stores a value as anything but a non-negative number or null', () => {
    for (const f of foodsFile.foods) {
      expect(f.nutrients).toHaveLength(29);
      for (const x of f.nutrients) expect(x === null || (typeof x === 'number' && x >= 0)).toBe(true);
    }
  });

  it('keeps unknown added sugar as null for SR ingredients and genuine zeros for FNDDS foods', () => {
    expect(v('sr:170720', 'addedSugar')).toBeNull(); // an unreviewed SR food: SR has no added sugar
    expect(v('fndds:51300175', 'addedSugar')).toBe(0); // roti
    expect(v('fndds:41305050', 'addedSugar')).toBe(0); // dal
    expect(v('fndds:55702000', 'addedSugar')).toBe(0); // idli
  });

  it('applies the reviewed added-sugar decisions, and only to the reviewed SR foods', () => {
    const reviews = raw('data/curated/added-sugar-reviews.csv').toString().trim().split('\n').slice(1).map((l) => l.split(','));
    const reviewed = new Map(reviews.map((c) => [c[0], c[1]]));
    expect(reviewed.size).toBe(45);
    for (const f of foodsFile.foods) {
      const status = reviewed.get(f.id);
      if (status) {
        expect(f.sources?.addedSugar).toBe('review');
        expect(f.reviews?.addedSugar?.status).toBe(status);
        expect(v(f.id, 'addedSugar')).toBe(status === 'none' ? 0 : v(f.id, 'sugar'));
      } else {
        expect(f.sources?.addedSugar).not.toBe('review');
        expect(f.reviews).toBeUndefined();
        if (f.dataset === 'sr') expect(v(f.id, 'addedSugar')).toBeNull();
      }
    }
    expect(v('sr:171265', 'addedSugar')).toBe(0); // whole milk: its sugar is naturally occurring lactose
    expect(v('sr:169655', 'addedSugar')).toBe(99.8); // granulated sugar: a sweetener
    // Every SR ingredient of a reference recipe is reviewed, so no recipe's added sugar is lost to an unreviewed food.
    for (const r of recipesFile.recipes) for (const i of r.ingredients) if (i.foodId?.startsWith('sr:')) expect(reviewed.has(i.foodId)).toBe(true);
  });

  it('matches the technical plan spot checks for FPED added sugar', () => {
    expect(v('fndds:92306800', 'addedSugar')).toBe(6.3); // tea with milk, 1.5 tsp eq
    expect(v('fndds:92306800', 'sugar')).toBe(8.72);
    expect(v('fndds:74401010', 'addedSugar')).toBe(18.9); // ketchup
    expect(foods.get('fndds:92306800')!.estimated).toEqual(['addedSugar']);
  });

  it('keeps Indian-sized household portions', () => {
    expect(foods.get('fndds:51300175')!.portions).toContainEqual({ label: '1 medium chappatti or roti (7")', grams: 40 });
    expect(foods.get('fndds:55702000')!.portions).toContainEqual({ label: '1 item', grams: 38 });
  });

  it('keeps fast-food and restaurant records', () => {
    const names = foodsFile.foods.map((f) => f.name);
    expect(names.filter((n) => /^(McDONALD'S|BURGER KING|PIZZA HUT|Fast foods?,)/.test(n)).length).toBeGreaterThan(100);
  });

  it('withholds every materially inconsistent value, keeping it for audit', () => {
    const withheld = (k: NutrientKey) => foodsFile.foods.filter((f) => f.audit?.[k]);
    expect(withheld('addedSugar')).toHaveLength(22);
    expect(withheld('sugar')).toHaveLength(9); // 8 consistency checks plus the reviewed paneer decision
    for (const f of [...withheld('addedSugar'), ...withheld('sugar')]) {
      for (const k of Object.keys(f.audit!) as NutrientKey[]) expect(f.nutrients[idx(k)]).toBeNull();
    }
    const sugar = idx('sugar');
    const added = idx('addedSugar');
    const carbs = idx('carbs');
    for (const f of foodsFile.foods) {
      const [s, a, c] = [f.nutrients[sugar], f.nutrients[added], f.nutrients[carbs]];
      if (s !== null && a !== null) expect(a).toBeLessThanOrEqual(s + 0.5);
      if (s !== null && c !== null) expect(s).toBeLessThanOrEqual(c + 0.5);
    }
  });

  it('withholds every nutrient of paneer that comes from the unreliable whole-milk model', () => {
    const paneer = foods.get('fndds:14110050')!;
    expect(NUTRIENTS.filter((_, i) => paneer.nutrients[i] !== null).map((n) => n.key)).toEqual(['fiber', 'addedSugar']);
    expect(paneer.audit?.calcium?.value).toBe(597);
  });

  it('holds plausible V2 nutrient values in the right units, keeping known zeros and unknowns apart', () => {
    const byName = (name: string) => foodsFile.foods.find((f) => f.name === name)!.id;
    const spinach = byName('Spinach, raw');
    expect(v(spinach, 'vitaminK')).toBe(482.9);
    expect(v(spinach, 'iron')).toBe(1.26);
    expect(v(spinach, 'vitaminB12')).toBe(0); // measured: none in a plant food
    const milk = 'sr:171265'; // whole milk
    expect(v(milk, 'calcium')).toBe(113);
    for (const f of foodsFile.foods) {
      const [fat, sat, omega3] = [f.nutrients[idx('fat')], f.nutrients[idx('saturatedFat')], f.nutrients[idx('omega3')]];
      if (fat !== null && sat !== null) expect(sat).toBeLessThanOrEqual(fat + 0.5);
      if (fat !== null && omega3 !== null) expect(omega3).toBeLessThanOrEqual(fat + 0.5);
      // Together, the minerals and vitamins in mg cannot weigh more than the food itself (100 g).
      const mg = foodsFile.nutrients.reduce((t, n, i) => (n.unit === 'mg' ? t + (f.nutrients[i] ?? 0) : t), 0);
      expect(mg).toBeLessThanOrEqual(100_000);
    }
  });

  it('states how complete each V2 nutrient is', () => {
    const known = Object.fromEntries(NUTRIENTS.map((n) => [n.key, report.completeness.all[n.key].knownPercent]));
    // Every V2 nutrient covers at least three foods in four; the gaps stay unknown.
    for (const n of NUTRIENTS.slice(8)) expect(known[n.key], n.key).toBeGreaterThan(75);
    NUTRIENTS.forEach((n, i) => {
      expect(report.completeness.all[n.key].unknown).toBe(foodsFile.foods.filter((f) => f.nutrients[i] === null).length);
    });
  });

  it('agrees with the build report', () => {
    expect(report.counts).toMatchObject({ sr: 7448, fndds: 5280, total: 12728, recipes: 18 });
    expect(report.removed).toEqual({ srBabyFoods: 345, fnddsBabyFoods: 152 });
  });

  it('stays within the download budget of 1 MB gzip per file', () => {
    for (const f of ['public/data/foods.json', 'public/data/search-index.json', 'public/data/recipes.json']) {
      expect(gzipSync(raw(f), { level: 9 }).length).toBeLessThan(1_000_000);
    }
  });
});

describe('aliases', () => {
  const aliased = foodsFile.foods.filter((f): f is FoodRecord & { alias: NonNullable<FoodRecord['alias']> } => !!f.alias);

  it('covers 200 to 300 common foods with unique display names', () => {
    expect(aliased.length).toBeGreaterThanOrEqual(200);
    expect(aliased.length).toBeLessThanOrEqual(300);
    const names = aliased.map((f) => f.alias.displayName.toLowerCase());
    expect(new Set(names).size).toBe(names.length);
  });

  it('explains every approximate alternative and never lists a name as both exact and approximate', () => {
    const closest = aliased.filter((f) => f.alias.closest);
    expect(closest.length).toBeGreaterThan(0);
    for (const f of closest) {
      expect(f.alias.closest!.note.length).toBeGreaterThan(20);
      const exact = new Set(f.alias.terms.map((t) => t.toLowerCase()));
      for (const t of f.alias.closest!.terms) expect(exact.has(t.toLowerCase())).toBe(false);
    }
  });

  it('withholds the paneer values that depend on the FNDDS whole-milk model, keeping them for audit', () => {
    const paneer = foods.get('fndds:14110050')!;
    for (const k of ['energy', 'protein', 'carbs', 'fat', 'sugar', 'sodium'] as NutrientKey[]) {
      expect(v('fndds:14110050', k)).toBeNull();
      expect(paneer.audit?.[k]).toBeDefined();
    }
    expect(paneer.audit?.carbs?.value).toBe(22.46);
    expect(v('fndds:14110050', 'fiber')).toBe(0);
    expect(v('fndds:14110050', 'addedSugar')).toBe(0);
  });

  it('keeps varieties and forms apart: no generic record carries a variety, form or different-food name as exact', () => {
    const exactOf = (id: string) => foods.get(id)!.alias!.terms;
    const forbidden: [string, string][] = [
      ['sr:169756', 'basmati rice'], ['sr:169756', 'sona masoori'], ['sr:168482', 'yam'], ['fndds:51300185', 'parotta'],
      ['fndds:41311020', 'pappu charu'], ['fndds:55702100', 'attu'], ['fndds:75101800', 'chikkudukaya'],
      ['fndds:72125310', 'saag paneer'], ['fndds:51300110', 'brown bread'], ['sr:167747', 'lemon'], ['sr:170922', 'coriander powder'],
    ];
    for (const [id, term] of forbidden) expect(exactOf(id)).not.toContain(term);
  });

  it('names split dals only as approximate alternatives of whole-seed records', () => {
    for (const [id, term] of [['sr:172436', 'toor dal'], ['sr:174256', 'moong dal'], ['sr:174259', 'urad dal'], ['sr:173756', 'chana dal']]) {
      const a = foods.get(id)!.alias!;
      expect(a.terms).not.toContain(term);
      expect(a.closest?.terms).toContain(term);
    }
  });
});

describe('reference recipes', () => {
  const recipes = recipesFile.recipes;

  it('has the 18 approved dishes, all estimated', () => {
    expect(recipes.map((r) => r.name)).toEqual([
      'Masala dosa', 'Pesarattu (moong dosa)', 'Coconut chutney', 'Tomato pappu (dal)', 'Rasam', 'Ven pongal',
      'Lemon rice', 'Curd rice', 'Gongura pachadi', 'Toor dal tadka', 'Rajma (kidney bean curry)', 'Chole (chana masala)',
      'Palak dal', 'Vegetable khichdi', 'Aloo sabzi (dry potato curry)', 'Bhindi fry', 'Aloo paratha',
      'Masala chai',
    ]);
    for (const r of recipes) expect(r.estimated).toBe(true);
  });

  it('never invents cooked or serving weights', () => {
    for (const r of recipes) {
      expect(r.cookedWeightGrams).toBeNull();
      expect(r.servingWeightGrams).toBeNull();
    }
  });

  it('uses only bundled foods, and lists missing ingredients by name with a reason', () => {
    for (const r of recipes) {
      for (const i of r.ingredients) {
        if (i.foodId === null) expect(i.missingData).toBeTruthy();
        else expect(foods.has(i.foodId)).toBe(true);
      }
    }
    const missing = new Set(recipes.flatMap((r) => r.ingredients.filter((i) => i.foodId === null).map((i) => i.name)));
    expect([...missing].sort()).toEqual([
      'Asafoetida (hing), ground', 'Curry leaves, fresh', 'Dried mango powder (amchur)', 'Gongura (roselle) leaves, fresh',
    ]);
  });

  it('discloses the substitutions named in the technical plan', () => {
    const sub = (id: string, name: RegExp) => recipes.find((r) => r.id === id)!.ingredients.find((i) => name.test(i.name))?.substitution;
    expect(sub('recipe:masala-dosa', /^Urad dal/)).toMatch(/Whole urad/);
    expect(sub('recipe:coconut-chutney', /Roasted chana/)).toMatch(/roasted/);
  });

  it('treats gongura as unavailable, because the plant part of the USDA roselle record is not stated', () => {
    const gongura = recipes.find((r) => r.id === 'recipe:gongura-pachadi')!.ingredients.find((i) => /Gongura/.test(i.name))!;
    expect(gongura.foodId).toBeNull();
    expect(gongura.missingData).toMatch(/part of the plant/);
    expect(foods.get('sr:168170')!.alias?.closest).toBeUndefined();
  });

  it('uses boiled peeled potato where the recipe boils and peels, and discloses raw potato with skin elsewhere', () => {
    for (const r of recipes) {
      for (const i of r.ingredients.filter((x) => /potato/i.test(x.name))) {
        if (/boiled and peeled/.test(i.name)) expect(i.foodId).toBe('sr:170440');
        else expect(i.substitution).toMatch(/no raw peeled potato/);
      }
    }
  });

  it('identifies every recipe as an app-authored estimate with assumptions and a serving description', () => {
    for (const r of recipes) {
      expect(r.provenance).toMatch(/^App-authored estimate/);
      expect(r.assumptions.length).toBeGreaterThan(0);
      expect(r.servingDescription.length).toBeGreaterThan(10);
    }
  });

  it('counts only table sugar in masala chai as added sugar', () => {
    const flagged = recipes.flatMap((r) => r.ingredients.filter((i) => i.countsAsAddedSugar).map((i) => `${r.id}:${i.foodId}`));
    expect(flagged).toEqual(['recipe:masala-chai:sr:169655']);
  });

  it('states no unmeasured volume in names or serving descriptions', () => {
    for (const r of recipes) expect(`${r.name} ${r.servingDescription}`).not.toMatch(/\d+\s*(ml|l|cups? of|g)\b/i);
  });

  it('lets milestone 2 tell complete, partial ("at least") and entirely unknown totals apart', () => {
    // Per recipe and nutrient: how many ingredients have a value and how many do not (no data, or a null nutrient).
    const coverage = (r: (typeof recipes)[number], k: NutrientKey) => {
      let known = 0;
      let missing = 0;
      for (const i of r.ingredients) {
        const value = i.foodId === null ? null : v(i.foodId, k);
        if (value === null) missing++;
        else known++;
      }
      return known === 0 ? 'unknown' : missing === 0 ? 'complete' : 'partial';
    };
    const all = recipes.flatMap((r) => (['energy', 'protein', 'carbs', 'fat', 'fiber', 'sugar', 'sodium'] as NutrientKey[]).map((k) => coverage(r, k)));
    expect(all).toContain('complete'); // e.g. pesarattu energy: every ingredient has a value
    expect(all).toContain('partial'); // e.g. gongura pachadi: the leaves have no data
    expect(coverage(recipes.find((r) => r.id === 'recipe:pesarattu')!, 'energy')).toBe('complete');
    expect(coverage(recipes.find((r) => r.id === 'recipe:gongura-pachadi')!, 'energy')).toBe('partial');
    // Reviewed ingredients have a known added sugar (0), so only the ingredients with no data leave rasam partial.
    expect(coverage(recipes.find((r) => r.id === 'recipe:rasam')!, 'addedSugar')).toBe('partial');
    expect(coverage(recipes.find((r) => r.id === 'recipe:pesarattu')!, 'addedSugar')).toBe('complete');
    // A missing ingredient is null, never zero, so it can only lower confidence, never the total.
    for (const r of recipes) for (const i of r.ingredients) if (i.foodId === null) expect('grams' in i && i.missingData).toBeTruthy();
  });

  it('leaves out poha, which no usable source covers', () => {
    expect(recipes.some((r) => /poha/i.test(r.name + r.aliases.join(' ')))).toBe(false);
  });
});
