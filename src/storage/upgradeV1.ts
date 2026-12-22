// Storage format 1 (app V1) to format 2 (app V2). Pure functions, used both for the on-device database and
// for V1 backup files, so the two can never differ. Nothing logged is dropped, rounded or filled in:
// - nutrient amounts change form only (see compactNutrition.ts). A V1 amount whose number and status
//   disagree stops the upgrade instead of becoming a believable value.
// - the V2 nutrients are left out of V1 entries ("not recorded"), never written as 0.
// - each entry gets its meal's name as the person has it now, the only name V1 ever showed.
import { compactAmount, expandAmount, type CompactNutrition } from '../nutrition/compactNutrition.ts';
import { localDateKey } from '../nutrition/dates.ts';
import { NUTRIENTS, V1_NUTRIENT_COUNT, type NutrientKey } from '../nutrition/foodRecord.ts';
import type { NutrientAmount } from '../nutrition/nutrientValue.ts';

type Obj = Record<string, unknown>;

/** Data read once before the records are upgraded. */
export interface UpgradeContext {
  /** The settings as they were in the version being upgraded from; undefined when there are none. */
  settings: Obj | undefined;
}

export const V1_KEYS: readonly NutrientKey[] = NUTRIENTS.slice(0, V1_NUTRIENT_COUNT).map((n) => n.key);

const DEFAULT_NAMES: Record<string, string> = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snacks: 'Snacks' };

function obj(v: unknown, what: string): Obj {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new Error(`${what} is damaged`);
  return v as Obj;
}

function compactV1Nutrients(v: unknown, what: string): CompactNutrition {
  const nutrients = obj(v, `${what}: its nutrition`);
  const extra = Object.keys(nutrients).filter((k) => !(V1_KEYS as readonly string[]).includes(k));
  if (extra.length) throw new Error(`${what}: unexpected nutrient ${extra[0]}`);
  return Object.fromEntries(V1_KEYS.map((k) => [k, compactAmount(obj(nutrients[k], `${what}: ${k}`) as unknown as NutrientAmount, `${what}: ${k}`)]));
}

export function upgradeEntry(r: Obj, context: UpgradeContext): Obj {
  const what = `entry ${String(r.id)}`;
  const snapshot = obj(r.snapshot, `${what}: its snapshot`);
  const slots = Array.isArray(context.settings?.mealSlots) ? (context.settings.mealSlots as Obj[]) : [];
  const mealLabel = slots.find((s) => s?.id === r.meal)?.name ?? DEFAULT_NAMES[String(r.meal)];
  if (typeof mealLabel !== 'string') throw new Error(`${what}: unknown meal ${String(r.meal)}`);
  return { ...r, mealLabel, snapshot: { ...snapshot, nutrients: compactV1Nutrients(snapshot.nutrients, what) } };
}

/** Custom foods gain the V2 nutrients as null: not on the label as far as the app knows. */
export function upgradeMenuItem(r: Obj): Obj {
  if (r.kind !== 'custom-food') return r;
  const what = `saved food ${String(r.id)}`;
  const data = obj(r.data, what);
  const values = data.nutrients;
  if (!Array.isArray(values) || values.length !== V1_NUTRIENT_COUNT) throw new Error(`${what}: needs ${V1_NUTRIENT_COUNT} nutrient values`);
  return { ...r, data: { ...data, nutrients: [...(values as unknown[]), ...NUTRIENTS.slice(V1_NUTRIENT_COUNT).map(() => null)] } };
}

/** The history starts on the day the targets were last changed: V1 did not record earlier ones. */
export function upgradeGoals(r: Obj): Obj {
  const targets = obj(r.targets, 'goals: the targets');
  const updated = new Date(String(r.updatedAt));
  if (Number.isNaN(updated.getTime())) throw new Error('goals: the date is damaged');
  return {
    ...r,
    additionalGoal: null,
    customText: null,
    targetHistory: Object.keys(targets).length ? [{ from: localDateKey(updated), targets: structuredClone(targets) }] : [],
  };
}

export function upgradeSettings(r: Obj): Obj {
  const { mealSlots, ...rest } = r;
  if (!Array.isArray(mealSlots)) throw new Error('settings: the meals are damaged');
  return { ...rest, categories: (mealSlots as Obj[]).map((s) => ({ ...s, status: 'active' })), units: 'metric', personal: null };
}

// ---------------------------------------------------------------------------------------------------
// The reverse, used only to prove that an upgrade lost nothing: undoing it must give the V1 record back.

/** The V1 form of an upgraded entry. */
function entryBack(r: Obj): Obj {
  const { mealLabel, ...rest } = r;
  void mealLabel;
  const snapshot = r.snapshot as Obj;
  const compact = snapshot.nutrients as CompactNutrition;
  return { ...rest, snapshot: { ...snapshot, nutrients: Object.fromEntries(Object.entries(compact).map(([k, v]) => [k, expandAmount(v)])) } };
}

function menuItemBack(r: Obj): Obj {
  if (r.kind !== 'custom-food') return r;
  const data = r.data as Obj;
  const values = data.nutrients as unknown[];
  // Any V2 nutrient with a value would be invented: keep it, so the comparison fails.
  return { ...r, data: { ...data, nutrients: values.filter((v, i) => i < V1_NUTRIENT_COUNT || v !== null) } };
}

function goalsBack(r: Obj): Obj {
  const { additionalGoal, customText, targetHistory, ...rest } = r;
  void [additionalGoal, customText, targetHistory];
  return rest;
}

function settingsBack(r: Obj): Obj {
  const { categories, units, personal, ...rest } = r;
  void [units, personal];
  return { ...rest, mealSlots: (categories as Obj[]).map(({ status, ...slot }) => (status === 'active' ? slot : { ...slot, status })) };
}

/** JSON with sorted keys, so records compare by content. */
function content(v: unknown): string {
  return JSON.stringify(v, (_, x: unknown) => (typeof x === 'object' && x !== null && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
}

export interface PersonalRecords {
  entries: readonly unknown[];
  menuItems: readonly unknown[];
  goals: unknown;
  settings: unknown;
}

/**
 * Compares V1 records with their upgraded versions: the same records, every logged value identical to the
 * last digit, unknown still unknown and 0 still 0. Returns what differs; an empty list means nothing was lost.
 */
export function upgradeDifferences(before: PersonalRecords, after: PersonalRecords): string[] {
  const out: string[] = [];
  for (const [table, back] of [['entries', entryBack], ['menuItems', menuItemBack]] as const) {
    const a = before[table] as Obj[];
    const b = after[table] as Obj[];
    if (a.length !== b.length) {
      out.push(`${table}: ${a.length} before, ${b.length} after`);
      continue;
    }
    const upgraded = new Map(b.map((r) => [r.id, r]));
    for (const r of a) {
      const u = upgraded.get(r.id);
      if (!u || content(back(u)) !== content(r)) out.push(`${table}: ${String(r.id)} would change`);
    }
  }
  if (content(goalsBack(after.goals as Obj)) !== content(before.goals)) out.push('goals: would change');
  if (content(settingsBack(after.settings as Obj)) !== content(before.settings)) out.push('settings: would change');
  return out;
}
