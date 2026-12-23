// Sample data for pull request previews only (approved 19 Dec). It is reachable only when the app runs
// from a preview path, so it writes only to that preview's own database (see dbName.ts) and can never
// touch the production database. It matches the Figma sample: a partly logged week with protein,
// calories, a carbs range and a fat limit, one estimated portion and one custom food with a blank value.
import { addDays, storedValues, type Target } from '../nutrition/index.ts';
import { resolveAmount, type AmountInput } from '../nutrition/amount.ts';
import type { NutrientKey } from '../nutrition/foodRecord.ts';
import {
  addEntries,
  createMenuItem,
  currentStamp,
  DATABASE_NAME,
  deleteAllData,
  resolveFoodKey,
  updateGoals,
  updateSettings,
  getGoals,
  getSettings,
  type Catalog,
  type MealSlot,
  type NutritionDb,
} from '../storage/index.ts';
import { entryItem } from './logging.ts';

export const SAMPLE_TARGETS: Partial<Record<NutrientKey, Target>> = {
  protein: { type: 'minimum', min: 140 },
  energy: { type: 'minimum', min: 2400 },
  carbs: { type: 'range', min: 250, max: 320 },
  fat: { type: 'maximum', max: 80 },
};

const measure = (label: string, grams: number, quantity = 1): AmountInput => ({ quantity, unit: { kind: 'measure', label, grams } });
const grams = (quantity: number, measured: 'weighed' | 'estimated' = 'weighed'): AmountInput => ({ quantity, unit: { kind: 'grams', measured } });

const OATS = 'sr:173904';
const YOGURT = 'sr:170903';
const CHICKEN = 'sr:171477';
const RICE = 'sr:169704';
const SALAD = 'fndds:75143000';
const APPLE = 'fndds:63101000';
const PEANUT_BUTTER = 'sr:172470';
const SALMON = 'fndds:26137120';

type Plan = { meal: MealSlot; items: { key: string; amount: AmountInput }[] };

/** One day of the sample. `custom` is the id of the sample custom food. */
function dayPlan(offset: number, custom: string): Plan[] {
  const breakfast: Plan = { meal: 'breakfast', items: [{ key: OATS, amount: measure('0.33 cup', 27, 2) }, { key: YOGURT, amount: measure('1 container (7 oz)', 200) }] };
  const lunch: Plan = { meal: 'lunch', items: [{ key: CHICKEN, amount: grams(150) }, { key: RICE, amount: measure('1 cup', 202) }, { key: SALAD, amount: grams(120, 'estimated') }] };
  const snack: Plan = { meal: 'snacks', items: [{ key: APPLE, amount: measure('1 medium', 200) }, { key: PEANUT_BUTTER, amount: measure('2 tbsp', 32) }] };
  const dinner: Plan = { meal: 'dinner', items: [{ key: SALMON, amount: measure('1 small/regular fillet', 140) }, { key: RICE, amount: measure('1 cup', 202) }] };
  const bar: Plan = { meal: 'snacks', items: [{ key: custom, amount: { quantity: 1, unit: { kind: 'serving' } } }] };
  switch (offset) {
    case 0:
      return [breakfast, lunch]; // today: partly logged, as on the Home frame
    case 1:
      return [breakfast, lunch, snack, dinner];
    case 2:
      return [breakfast, lunch, bar, dinner]; // the custom food's blank fiber makes this day "at least"
    case 4:
      return [breakfast, snack, dinner];
    case 5:
      return [breakfast, lunch, snack, dinner];
    default:
      return []; // days 3 and 6 have no entries
  }
}

export type SampleResult = { status: 'loaded'; entries: number } | { status: 'needs-confirmation' };

/** True when the database already holds anything the person made. */
export async function hasPersonalData(db: NutritionDb): Promise<boolean> {
  const [entries, menu] = await Promise.all([db.entries.count(), db.menuItems.count()]);
  return entries > 0 || menu > 0;
}

/**
 * Replaces this preview's data with the sample week ending today. When data already exists it is
 * replaced only with `confirmed`; otherwise the result asks for confirmation and nothing changes.
 */
export async function loadSampleData(db: NutritionDb, catalog: Catalog, now: () => Date, today: string, confirmed: boolean): Promise<SampleResult> {
  if (!db.name.startsWith(`${DATABASE_NAME}-preview-`)) throw new Error('Only a preview can do this.');
  if (!confirmed && (await hasPersonalData(db))) return { status: 'needs-confirmation' };
  const { epoch } = await deleteAllData(db, { confirmed: true, expectedStamp: await currentStamp(db), now: now() });
  const ctx = () => ({ epoch, now: now() });

  const customId = `menu:${crypto.randomUUID()}`;
  await createMenuItem(db, ctx(), customId, {
    kind: 'custom-food',
    name: 'Homemade granola bar',
    // Fiber, sugars and sodium were not on the label: unknown, never zero.
    data: { serving: { label: '1 bar', grams: 45 }, nutrients: storedValues({ energy: 190, protein: 5, carbs: 24, fat: 8 }), estimated: [], labelMeasures: [], personalUnits: [] },
  });
  await createMenuItem(db, ctx(), `menu:${crypto.randomUUID()}`, {
    kind: 'meal',
    name: 'Weekday breakfast',
    data: { tags: ['breakfast'], items: [{ ref: OATS, amount: measure('0.33 cup', 27, 2) }, { ref: YOGURT, amount: measure('1 container (7 oz)', 200) }] },
  });
  await createMenuItem(db, ctx(), `menu:${crypto.randomUUID()}`, {
    kind: 'meal',
    name: 'Chicken and rice bowl',
    data: { tags: ['lunch', 'dinner'], items: [{ ref: CHICKEN, amount: grams(150) }, { ref: RICE, amount: measure('1 cup', 202) }] },
  });

  const menu = new Map((await db.menuItems.toArray()).map((m) => [m.id, m]));
  const withMenu: Catalog = { ...catalog, menu };
  // Each food is its own add, a second apart, so the diary lists them in the order shown here.
  const start = now().getTime() - 10 * 60 * 1000;
  let count = 0;
  for (let offset = 6; offset >= 0; offset--) {
    const date = addDays(today, -offset);
    for (const plan of dayPlan(offset, customId)) {
      for (const { key, amount } of plan.items) {
        const resolved = resolveFoodKey(key, withMenu);
        if (!resolved.ok) throw new Error(`Sample food missing: ${key}`);
        const item = entryItem(resolved, resolveAmount(resolved.item, amount));
        await addEntries(db, ctx(), { actionId: crypto.randomUUID(), createdAt: new Date(start + count * 1000).toISOString(), date, meal: plan.meal, items: [item] });
        count += 1;
      }
    }
  }

  const goals = await getGoals(db);
  await updateGoals(db, ctx(), goals.rev, { goal: 'build-muscle', nutrients: ['protein', 'energy', 'carbs', 'fat'], targets: SAMPLE_TARGETS });
  const settings = await getSettings(db);
  await updateSettings(db, ctx(), settings.rev, { onboardingComplete: true });
  return { status: 'loaded', entries: count };
}
