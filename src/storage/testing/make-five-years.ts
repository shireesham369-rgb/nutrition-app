// Makes the five-year test data (v1-five-years.json.gz and v1-five-years-totals.json.gz) with the released
// V1 code, so the upgrade is checked against what V1 really writes, not against this version's idea of it.
//
//   git worktree add /tmp/v1 <V1 commit> && ln -s "$PWD/node_modules" /tmp/v1/node_modules
//   node src/storage/testing/make-five-years.ts /tmp/v1 [folder for the plain .json backup]
//
// Made-up data, the same on every run: 22 Dec 2021 to 21 Dec 2026, real USDA foods and reference recipes,
// about 15 foods on a usual day with weekday habits, weekend variety, short days and days off. Every record goes
// through V1's own add, edit, delete, Repeat and My Menu functions, on the day it is dated.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';

const [v1Folder, plainFolder] = process.argv.slice(2);
if (!v1Folder) throw new Error('Give the folder of a V1 checkout.');
const v1 = <T>(file: string) => import(resolve(v1Folder, file)) as Promise<T>;
type Storage = typeof import('../index.ts');
const S = await v1<Storage>('src/storage/index.ts');
const { entryItem } = await v1<typeof import('../../app/logging.ts')>('src/app/logging.ts');
const { repeatLine } = await v1<typeof import('../../app/repeat.ts')>('src/app/repeat.ts');
const { resolveAmount } = await v1<typeof import('../../nutrition/amount.ts')>('src/nutrition/amount.ts');
const { addDays } = await v1<typeof import('../../nutrition/dates.ts')>('src/nutrition/dates.ts');
const { entryNutrition } = await v1<typeof import('../../nutrition/snapshot.ts')>('src/nutrition/snapshot.ts');
const { dayTotal } = await v1<typeof import('../../nutrition/totals.ts')>('src/nutrition/totals.ts');
type AmountInput = Parameters<typeof resolveAmount>[1];
type Slot = 'breakfast' | 'lunch' | 'dinner' | 'snacks';

const FIRST = '2021-12-22';
const LAST = '2026-12-21';

// mulberry32: small, seeded, the same everywhere.
let seed = 20261222;
function random(): number {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const chance = (p: number) => random() < p;
const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)];
const between = (from: number, to: number) => from + Math.floor(random() * (to - from + 1));
const uuid = () => {
  const hex = Array.from({ length: 32 }, (_, i) => (i === 12 ? 4 : i === 16 ? between(8, 11) : between(0, 15)).toString(16)).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};

const data = (name: string) => JSON.parse(readFileSync(join(v1Folder, 'public/data', name), 'utf8'));
const foodsFile = data('foods.json') as import('../../nutrition/foodRecord.ts').FoodsFile;
const recipes = (data('recipes.json') as import('../../nutrition/foodRecord.ts').RecipesFile).recipes;
const foods = new Map(foodsFile.foods.map((f) => [f.id, f]));
const catalog = {
  foods,
  recipes: new Map(recipes.map((r) => [r.id, r])),
  menu: new Map() as Map<string, import('../records.ts').MenuItemRecord>,
  datasetRelease: (f: { dataset: 'sr' | 'fndds' }) => foodsFile.datasets[f.dataset].release,
};

const db = await S.openDatabase({ now: new Date(`${FIRST}T06:00:00.000Z`), indexedDB: new IDBFactory(), IDBKeyRange });
const { epoch } = await S.readState(db);
let clock = 0; // ms
const ctx = () => ({ epoch, now: new Date((clock += between(5, 90) * 1000)) });
const refreshMenu = async () => {
  catalog.menu = new Map((await db.menuItems.toArray()).map((m) => [m.id, m]));
};

/** The curated common foods, the ones people meet first in search. */
const common = foodsFile.foods.filter((f) => f.alias && f.portions.length);
const named = (word: string) => common.filter((f) => new RegExp(`\\b${word}s?\\b`, 'i').test(f.alias!.displayName));
const pools: Record<Slot, typeof common> = {
  breakfast: ['oat', 'milk', 'yogurt', 'egg', 'bread', 'banana', 'idli', 'dosa', 'roti', 'tea', 'coffee', 'cereal'].flatMap(named),
  lunch: ['rice', 'roti', 'dal', 'chicken', 'yogurt', 'spinach', 'potato', 'beans', 'lentil', 'curry', 'tomato', 'onion', 'fish'].flatMap(named),
  dinner: ['rice', 'roti', 'dal', 'chicken', 'paneer', 'fish', 'egg', 'cauliflower', 'okra', 'pea', 'carrot', 'curry'].flatMap(named),
  snacks: ['apple', 'banana', 'almond', 'peanut', 'tea', 'coffee', 'orange', 'mango', 'milk', 'chocolate', 'cashews', 'cookie'].flatMap(named),
};
for (const [slot, pool] of Object.entries(pools)) if (pool.length < 10) throw new Error(`Too few foods for ${slot}`);
/** A person's usual foods: a few favourites most days, the pool sometimes, any common or database food now and then. */
const usual = Object.fromEntries(Object.entries(pools).map(([s, p]) => [s, Array.from({ length: 9 }, () => pick(p))])) as typeof pools;

function databaseAmount(food: (typeof common)[number]): AmountInput {
  if (food.portions.length && chance(0.7)) {
    const p = pick(food.portions);
    return { quantity: pick([0.5, 1, 1, 1, 1.5, 2, 0.333]), unit: { kind: 'measure', label: p.label, grams: p.grams } };
  }
  return { quantity: chance(0.2) ? between(200, 2500) / 10 : between(2, 50) * 5, unit: { kind: 'grams', measured: chance(0.6) ? 'weighed' : 'estimated' } };
}
const serving = (quantity = 1): AmountInput => ({ quantity, unit: { kind: 'serving' } });

/** One choice of food for a meal, as a food key and an amount. */
function choose(slot: Slot): { key: string; amount: AmountInput } {
  const r = random();
  if (r < 0.1) {
    const item = pick([...catalog.menu.values()].filter((m) => m.status === 'active' && m.kind !== 'meal'));
    const units = (item.data as { personalUnits?: { label: string }[] }).personalUnits ?? [];
    if (units.length && chance(0.3)) return { key: item.id, amount: { quantity: between(1, 3), unit: { kind: 'personal', label: pick(units).label } } };
    return { key: item.id, amount: serving(pick([0.5, 1, 1, 1, 2])) };
  }
  if (r < 0.17) return { key: pick(recipes).id, amount: serving(pick([0.5, 1, 1, 1.5])) };
  const food = r < 0.72 ? pick(usual[slot]) : r < 0.88 ? pick(pools[slot]) : r < 0.96 ? pick(common) : pick(foodsFile.foods);
  return { key: food.id, amount: databaseAmount(food) };
}

function newItem({ key, amount }: { key: string; amount: AmountInput }) {
  const resolved = S.resolveFoodKey(key, catalog as never);
  if (!resolved.ok) throw new Error(`${key}: ${resolved.reason}`);
  return entryItem(resolved, resolveAmount(resolved.item, amount));
}
const add = async (date: string, meal: Slot, items: ReturnType<typeof newItem>[]) => {
  const c = ctx();
  return S.addEntries(db, c, { actionId: uuid(), createdAt: c.now.toISOString(), date, meal, items }, uuid);
};

// My Menu: what the person has on the first day, and what they add over the years.
type Draft = Parameters<Storage['createMenuItem']>[3];
const custom = (name: string, label: string, grams: number | null, nutrients: (number | null)[], personalUnits: { label: string; grams: number }[] = [], estimated: string[] = []): Draft =>
  ({ kind: 'custom-food', name, data: { serving: { label, grams }, nutrients, estimated, labelMeasures: [], personalUnits } }) as never;
const ingredient = (id: string, grams: number) => ({ name: foods.get(id)!.alias?.displayName ?? foods.get(id)!.name, ref: id, amount: { quantity: grams, unit: { kind: 'grams', measured: 'weighed' } } });
const recipe = (name: string, servings: number, cooked: number | null, ids: [string, number][], extra: object[] = []): Draft =>
  ({ kind: 'recipe', name, data: { servings, servingLabel: '1 bowl', cookedWeightGrams: cooked, personalUnits: cooked ? [{ label: 'ladle', grams: 110 }] : [], ingredients: [...ids.map(([id, g]) => ingredient(id, g)), ...extra] } }) as never;
const some = (name: string) => {
  const found = common.find((f) => f.alias!.displayName === name);
  if (!found) throw new Error(`No common food called ${name}`);
  return found.id;
};
const meal = (name: string, tags: Slot[], slot: Slot, n: number): Draft =>
  ({
    kind: 'meal',
    name,
    data: {
      tags,
      items: Array.from({ length: n }, () => {
        const f = pick(usual[slot]);
        return { ref: f.id, amount: { quantity: 1, unit: { kind: 'measure', label: f.portions[0].label, grams: f.portions[0].grams } } };
      }),
    },
  }) as never;
const noData = { name: 'Curry leaves', ref: null, amount: null, missingData: 'No data' };
const drafts: Draft[] = [
  custom('Granola bar, from the pack', '1 bar', 45, [190, 4, 29, 7, 3, 12, 9, 95], [{ label: 'half', grams: 22.5 }]),
  custom('Family dal', 'ordinary bowl', 240, [210, 11, 30, 5, null, null, null, null], [{ label: 'ladle', grams: 110 }]),
  recipe('Weeknight khichdi', 4, 1200, [[some('Rice, brown, long-grain, raw'), 200], [some('Red lentils (masoor dal), dry'), 150], [some('Olive oil'), 20]]),
  meal('Weekday breakfast', ['breakfast'], 'breakfast', 3),
  meal('Office lunch', ['lunch'], 'lunch', 4),
  custom('Protein powder', '1 scoop', 30, [120, 24, 3, 1.5, 0, 1, 0, 130]),
  recipe('Chicken curry', 5, null, [[some('Fried chicken breast, coated, skin eaten'), 800], [some('Onion, raw'), 250], [some('Tomato, red, raw'), 300], [some('Olive oil'), 30]], [noData]),
  meal('Quick dinner', ['dinner'], 'dinner', 3),
  custom('Bakery biscuit', '1 biscuit', null, [85, 1.2, 11, 4, null, 4.5, 4, null], [], ['addedSugar']),
  recipe('Overnight oats', 2, 620, [[some('Oats, rolled, dry'), 100], [some('Milk, reduced fat (2%)'), 400], [some('Banana, raw'), 120]]),
  meal('Tea and something', ['snacks'], 'snacks', 2),
  custom('Mango lassi, cafe', '1 glass', 300, [260, 7, 44, 6, null, 41, null, 90]),
  recipe('Vegetable soup', 6, 1800, [[some('Carrot, raw'), 300], [some('Sweet potato, raw'), 300], [some('Onion, raw'), 150]], [noData]),
  meal('Sunday brunch', ['breakfast', 'lunch'], 'breakfast', 5),
  custom('Pickle, home', '1 tsp', 5, [12, 0.1, 0.5, 1.1, null, null, 0, 180]),
];
const createNext = async () => {
  const draft = drafts.shift();
  if (draft) await S.createMenuItem(db, ctx(), `menu:${uuid()}`, draft);
  await refreshMenu();
};

let day = FIRST;
clock = Date.parse(`${day}T06:00:00.000Z`);
for (let i = 0; i < 5; i++) await createNext();
// One saved food that is deleted later: its entries keep their values.
const gone = `menu:${uuid()}`;
await S.createMenuItem(db, ctx(), gone, custom('Discontinued cereal', '1 bowl', 40, [150, 3, 33, 1, 2, 10, 9, 200]));
await refreshMenu();

const counts = { edited: 0, moved: 0, deleted: 0, repeated: 0, meals: 0, daysOff: 0 };
for (let n = 0; day <= LAST; n++, day = addDays(day, 1)) {
  clock = Date.parse(`${day}T06:30:00.000Z`);
  if (n > 0 && n % 120 === 0) await createNext();
  if (n === 400) {
    await S.deleteMenuItem(db, ctx(), gone, catalog.menu.get(gone)!.version);
    await refreshMenu();
    // Repeating it after that copies the values it had.
    for (const e of (await db.entries.toArray()).filter((x) => x.foodKey === gone).sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 3)) {
      const line = repeatLine(e, e.date, catalog as never);
      if (line.kind !== 'snapshot') throw new Error('Expected the values of the deleted food');
      await add(day, 'breakfast', [{ amount: line.amount, snapshot: e.snapshot, valuesFrom: line.valuesFrom }] as never);
    }
  }
  if (n % 300 === 299) {
    // A new pack or a changed recipe: entries already logged keep the old values.
    const item = pick([...catalog.menu.values()].filter((m) => m.kind === 'custom-food'));
    const d = structuredClone(item.data) as { nutrients: (number | null)[] };
    d.nutrients[0] = d.nutrients[0]! + 10;
    await S.updateMenuItem(db, ctx(), item.id, item.version, { data: d as never });
    await refreshMenu();
  }
  if (n === 1500) {
    const old = [...catalog.menu.values()].find((m) => m.kind === 'meal')!;
    await S.setMenuItemStatus(db, ctx(), old.id, old.version, 'archived');
    await refreshMenu();
  }
  if (n === 30) {
    const goals = await S.getGoals(db);
    await S.updateGoals(db, ctx(), goals.rev, { goal: 'build-muscle', nutrients: ['protein', 'fiber', 'energy', 'sodium'], targets: { protein: { type: 'range', min: 80, max: 120 }, fiber: { type: 'minimum', min: 28 }, sodium: { type: 'maximum', max: 2300 } } } as never);
    const settings = await S.getSettings(db);
    const slots = (settings as unknown as { mealSlots: { id: string; name: string }[] }).mealSlots.map((s) => (s.id === 'snacks' ? { ...s, name: 'Tea time' } : s));
    await S.updateSettings(db, ctx(), settings.rev, { onboardingComplete: true, mealSlots: slots } as never);
  }
  if (chance(0.03)) {
    counts.daysOff += 1;
    continue;
  }
  const short = chance(0.06);
  for (const [slot, hour, most] of [['breakfast', 7, 4], ['lunch', 12, 5], ['snacks', 16, 4], ['dinner', 19, 6]] as const) {
    if (short && slot !== 'breakfast' && slot !== 'lunch') continue;
    clock = Math.max(clock, Date.parse(`${day}T${String(hour).padStart(2, '0')}:00:00.000Z`));
    let left = between(most - 1, most);
    if (chance(0.12)) {
      // Repeat this meal from an earlier day.
      const from = addDays(day, -between(1, 14));
      const source = await S.entriesForMeal(db, from, slot);
      const items = source.map((e) => repeatLine(e, from, catalog as never)).flatMap((l) =>
        l.kind === 'current' ? [entryItem(l.resolved, l.amount)] : l.kind === 'snapshot' ? [{ amount: l.amount, snapshot: l.entry.snapshot, valuesFrom: l.valuesFrom }] : [],
      );
      if (items.length) {
        await add(day, slot, items as never);
        counts.repeated += 1;
        left -= items.length;
      }
    } else if (chance(0.15)) {
      const saved = [...catalog.menu.values()].filter((m) => m.kind === 'meal' && m.status === 'active' && (m.data as { tags: string[] }).tags.includes(slot));
      if (saved.length) {
        const lines = S.resolveMeal(pick(saved), catalog as never).filter((l) => l.resolved.ok);
        await add(day, slot, lines.map((l) => newItem({ key: l.ref, amount: l.amount as AmountInput })));
        counts.meals += 1;
        left -= lines.length;
      }
    }
    for (; left > 0; left--) await add(day, slot, [newItem(slot === 'breakfast' && n < 400 && chance(0.1) ? { key: gone, amount: serving() } : choose(slot))]);
  }
  // Second thoughts: another amount, another meal, or removed.
  const today = await S.entriesForDate(db, day);
  if (chance(0.3)) {
    const e = pick(today);
    await S.updateEntry(db, ctx(), e.id, e.rev, { quantity: e.amount.quantity * 2 });
    counts.edited += 1;
  }
  if (chance(0.05)) {
    const e = pick(await S.entriesForDate(db, day));
    await S.updateEntry(db, ctx(), e.id, e.rev, { meal: 'snacks' });
    counts.moved += 1;
  }
  if (chance(0.08)) {
    await S.deleteEntries(db, ctx(), [pick(today).id]);
    counts.deleted += 1;
  }
  if (n % 60 === 0) await S.pruneActions(db, new Date(clock));
}

const now = new Date(`${LAST}T22:00:00.000Z`);
const { text } = await S.generateBackup(db, now, '1.0.0');
const validated = S.validateBackup(text, now);
if (!validated.ok) throw new Error(validated.errors.join('\n'));
const entries = validated.backup.data.entries;
const byDate = Map.groupBy(entries, (e) => e.date);
const totals = Object.fromEntries(
  [...byDate].sort(([a], [b]) => (a < b ? -1 : 1)).map(([date, list]) => [date, dayTotal(list.map((e) => ({ date, meal: e.meal, nutrition: entryNutrition(e.snapshot, e.amount) })), date).nutrition]),
);
const here = import.meta.dirname;
// No time or name in the gzip header, so the same data gives the same file.
writeFileSync(join(here, 'v1-five-years.json.gz'), gzipSync(text, { level: 9 }));
writeFileSync(join(here, 'v1-five-years-totals.json.gz'), gzipSync(JSON.stringify(totals), { level: 9 }));
if (plainFolder) {
  mkdirSync(plainFolder, { recursive: true });
  writeFileSync(join(plainFolder, 'v1-five-years-backup.json'), text);
}
console.log({ entries: entries.length, days: byDate.size, foods: new Set(entries.map((e) => e.foodKey)).size, menuItems: validated.backup.data.menuItems.length, mb: +(Buffer.byteLength(text) / 1e6).toFixed(1), ...counts });
process.exit(0);
