// Record types for the five tables, and strict validators used before every write and on restore.
// Validators reject unknown fields, wrong types, non-finite numbers and inconsistent nutrient states.
// They never turn null into 0 and never treat a genuine 0 as missing data.
import type { AmountBasis, AmountInput, ResolvedAmount, UnitChoice } from '../nutrition/amount.ts';
import { isValidDateKey } from '../nutrition/dates.ts';
import { NUTRIENTS, type NutrientKey } from '../nutrition/foodRecord.ts';
import type { NutrientAmount, Nutrition } from '../nutrition/nutrientValue.ts';
import { entryNutrition, type NutritionSnapshot } from '../nutrition/snapshot.ts';
import { validateTarget, type Target } from '../nutrition/targets.ts';
import { LIMITS, RELATIVE_TOLERANCE } from '../nutrition/validate.ts';

/** Schema version of the database, of `meta.format` and of backup files. Raised by every schema change. */
export const FORMAT_VERSION = 1;

export const MEAL_SLOTS = ['breakfast', 'lunch', 'dinner', 'snacks'] as const;
export type MealSlot = (typeof MEAL_SLOTS)[number];

export const GOALS = ['lose-weight', 'build-muscle', 'maintain-weight', 'eat-healthier', 'more-energy', 'custom'] as const;
export type Goal = (typeof GOALS)[number];

const NUTRIENT_KEYS = NUTRIENTS.map((n) => n.key) as NutrientKey[];

/** One logged food. Its nutrition is its own snapshot scaled to its amount; the source is never needed. */
export interface EntryRecord {
  id: string;
  /** The add or repeat action that created it (spec "Duplicates"). */
  actionId: string;
  /** Local calendar date it was logged for, YYYY-MM-DD, never re-derived from a timestamp. */
  date: string;
  meal: MealSlot;
  /** `sr:…`, `fndds:…`, `recipe:…` (reference recipe) or `menu:…` (My Menu item). Equals snapshot.source.id. */
  foodKey: string;
  amount: ResolvedAmount;
  snapshot: NutritionSnapshot;
  /** Set when a Repeat copied the snapshot of a permanently deleted source: the date the values come from. */
  valuesFrom?: string;
  /**
   * Position within the action that created it (0 = first), so a saved meal or a repeat keeps its foods'
   * order. Absent on entries written before Milestone 6; they keep their earlier order.
   */
  position?: number;
  createdAt: string;
  updatedAt: string;
  /** Raised by every edit; an edit based on an older rev is refused (another tab changed it). */
  rev: number;
}

export interface CustomFoodData {
  serving: { label: string; grams: number | null };
  /** Per serving in NUTRIENTS order; null = not on the label (unknown). */
  nutrients: (number | null)[];
  estimated: NutrientKey[];
  labelMeasures: { label: string; grams: number }[];
  personalUnits: { label: string; grams: number }[];
}

export interface RecipeIngredientData {
  name: string;
  /** `sr:…`, `fndds:…` or `menu:…` (a custom food), or null when the ingredient has no data. */
  ref: string | null;
  amount: AmountInput | null;
  substitution?: string;
  missingData?: string;
  countsAsAddedSugar?: boolean;
}

export interface RecipeData {
  servings: number;
  servingLabel: string;
  cookedWeightGrams: number | null;
  ingredients: RecipeIngredientData[];
  personalUnits: { label: string; grams: number }[];
}

export interface MealData {
  /** Organise only: never restrict where the meal is logged. */
  tags: MealSlot[];
  items: { ref: string; amount: AmountInput }[];
}

interface MenuItemBase {
  /** `menu:<uuid>` */
  id: string;
  name: string;
  status: 'active' | 'archived';
  /** Raised by every edit (spec "Updated since [date]"); an edit based on an older version is refused. */
  version: number;
  createdAt: string;
  updatedAt: string;
}
export type MenuItemRecord =
  | (MenuItemBase & { kind: 'custom-food'; data: CustomFoodData })
  | (MenuItemBase & { kind: 'recipe'; data: RecipeData })
  | (MenuItemBase & { kind: 'meal'; data: MealData });

export interface GoalsRecord {
  id: 'current';
  goal: Goal | null;
  /** Chosen nutrients in the person's order. */
  nutrients: NutrientKey[];
  /** Only targets the person entered. The app never creates one. */
  targets: Partial<Record<NutrientKey, Target>>;
  updatedAt: string;
  rev: number;
}

export interface SettingsRecord {
  id: 'current';
  /** On by default (approved 18 Dec). Off hides calories in every view; the data stays stored. */
  calorieVisibility: boolean;
  mealSlots: { id: MealSlot; name: string; time: string | null }[];
  onboardingComplete: boolean;
  updatedAt: string;
  rev: number;
}

/** Database state: format, the data epoch (replaced by restore and delete all) and the change counter. */
export interface StateMeta {
  key: 'state';
  format: number;
  /** New on every restore and delete all, so older Undo actions and pending writes are refused. */
  epoch: string;
  /** Raised by every write, so a restore can tell whether data changed since its preview or backup. */
  changeCounter: number;
  createdAt: string;
  /** Only set when the browser confirmed that a backup file was saved. */
  lastBackupSavedAt: string | null;
  /**
   * The latest cutoff `pruneActions` used: actions tapped before it may have lost their records, so they are
   * refused even if the device clock is later set back. null until the first prune.
   */
  actionsPrunedBefore: string | null;
}

/** Lightweight action metadata, kept for the retry period after its entries are deleted or undone. */
export interface ActionMeta {
  key: `action:${string}`;
  actionId: string;
  /** SHA-256 of the action's payload: a retry must match it exactly. */
  fingerprint: string;
  entryIds: string[];
  status: 'applied' | 'undone';
  createdAt: string;
}

export type MetaRecord = StateMeta | ActionMeta;

// ---------------------------------------------------------------------------------------------------
// Validation helpers

export class Problems {
  readonly list: string[] = [];
  add(path: string, message: string) {
    if (this.list.length < 200) this.list.push(`${path}: ${message}`);
  }
  get ok() {
    return this.list.length === 0;
  }
}

type Obj = Record<string, unknown>;

function isObj(v: unknown): v is Obj {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** An object with exactly these required keys and, optionally, these optional keys. */
function shape(v: unknown, path: string, p: Problems, required: string[], optional: string[] = []): v is Obj {
  if (!isObj(v)) {
    p.add(path, 'must be an object');
    return false;
  }
  for (const k of required) if (!(k in v)) p.add(path, `missing field "${k}"`);
  for (const k of Object.keys(v)) if (!required.includes(k) && !optional.includes(k)) p.add(path, `unknown field "${k}"`);
  return true;
}

const str = (v: unknown, path: string, p: Problems, max = 500) => {
  if (typeof v !== 'string' || v.trim() === '') p.add(path, 'must be non-empty text');
  else if (v.length > max) p.add(path, `must be at most ${max} characters`);
};
const optStr = (v: unknown, path: string, p: Problems, max = 2000) => {
  if (v !== undefined) str(v, path, p, max);
};
const bool = (v: unknown, path: string, p: Problems) => {
  if (typeof v !== 'boolean') p.add(path, 'must be true or false');
};
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const positive = (v: unknown, path: string, p: Problems, max: number) => {
  if (!finite(v) || v <= 0 || v > max) p.add(path, `must be a number above 0 and at most ${max}`);
};
const nonNegative = (v: unknown, path: string, p: Problems, max: number) => {
  if (!finite(v) || v < 0 || v > max) p.add(path, `must be a number from 0 to ${max}`);
};
const intAtLeast = (v: unknown, path: string, p: Problems, min: number) => {
  if (!Number.isSafeInteger(v) || (v as number) < min) p.add(path, `must be a whole number of at least ${min}`);
};
const timestamp = (v: unknown, path: string, p: Problems) => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/.test(v) || Number.isNaN(Date.parse(v))) {
    p.add(path, 'must be an ISO timestamp in UTC');
  }
};
const dateKey = (v: unknown, path: string, p: Problems) => {
  if (!isValidDateKey(v)) p.add(path, 'must be a calendar date YYYY-MM-DD');
};
const oneOf = <T extends string>(v: unknown, path: string, p: Problems, values: readonly T[]) => {
  if (typeof v !== 'string' || !values.includes(v as T)) p.add(path, `must be one of ${values.join(', ')}`);
};
const close = (a: number, b: number) => Math.abs(a - b) <= RELATIVE_TOLERANCE * Math.max(1, Math.abs(b));

export const FOOD_KEY = /^(sr:\d+|fndds:\d+|recipe:[a-z0-9-]+|menu:[A-Za-z0-9-]+)$/;
const MENU_ID = /^menu:[A-Za-z0-9-]+$/;
const ID = /^[A-Za-z0-9-]{8,80}$/;
const id = (v: unknown, path: string, p: Problems, pattern = ID) => {
  if (typeof v !== 'string' || !pattern.test(v)) p.add(path, 'is not a valid id');
};

// ---------------------------------------------------------------------------------------------------
// Nutrition values and amounts (Milestone 2 shapes)

function nutrientAmount(v: unknown, path: string, p: Problems) {
  if (!shape(v, path, p, ['value', 'status', 'missing', 'estimated'])) return;
  oneOf(v.status, `${path}.status`, p, ['complete', 'partial', 'unknown'] as const);
  bool(v.estimated, `${path}.estimated`, p);
  intAtLeast(v.missing, `${path}.missing`, p, 0);
  if (v.value === null) {
    if (v.status !== 'unknown') p.add(path, 'a null value must be unknown');
    if (v.estimated === true) p.add(path, 'an unknown value cannot be estimated');
    if (Number.isSafeInteger(v.missing) && (v.missing as number) < 1) p.add(path, 'an unknown value is missing data');
  } else {
    if (!finite(v.value) || v.value < 0) p.add(`${path}.value`, 'must be null or a finite number of at least 0');
    if (v.status === 'unknown') p.add(path, 'an unknown value must be null, never a number');
    if (v.status === 'complete' && v.missing !== 0) p.add(path, 'a complete value has nothing missing');
    if (v.status === 'partial' && !((v.missing as number) > 0)) p.add(path, 'a partial value needs its missing count');
  }
}

function nutrition(v: unknown, path: string, p: Problems) {
  if (!shape(v, path, p, NUTRIENT_KEYS)) return;
  for (const k of NUTRIENT_KEYS) nutrientAmount(v[k], `${path}.${k}`, p);
}

const PROVENANCE = ['usda-fped', 'reviewed-no-added-sugar', 'reviewed-sweetener', 'label', 'recipe', 'unavailable'] as const;

function snapshot(v: unknown, path: string, p: Problems) {
  if (!shape(v, path, p, ['per', 'nutrients', 'servingGrams', 'source', 'addedSugarProvenance'], ['missingIngredients', 'substitutions'])) return;
  oneOf(v.per, `${path}.per`, p, ['gram', 'serving'] as const);
  nutrition(v.nutrients, `${path}.nutrients`, p);
  if (v.servingGrams !== null) positive(v.servingGrams, `${path}.servingGrams`, p, LIMITS.grams);
  if (v.per === 'gram' && v.servingGrams !== null) p.add(`${path}.servingGrams`, 'is only for per-serving snapshots');
  oneOf(v.addedSugarProvenance, `${path}.addedSugarProvenance`, p, PROVENANCE);
  if (shape(v.source, `${path}.source`, p, ['kind', 'id', 'name'], ['datasetRelease', 'version'])) {
    const s = v.source;
    oneOf(s.kind, `${path}.source.kind`, p, ['database-food', 'custom-food', 'recipe'] as const);
    id(s.id, `${path}.source.id`, p, FOOD_KEY);
    str(s.name, `${path}.source.name`, p);
    optStr(s.datasetRelease, `${path}.source.datasetRelease`, p, 100);
    if (s.version !== undefined) intAtLeast(s.version, `${path}.source.version`, p, 1);
  }
  if (v.missingIngredients !== undefined) {
    if (!Array.isArray(v.missingIngredients)) p.add(`${path}.missingIngredients`, 'must be a list');
    else v.missingIngredients.forEach((m, i) => str(m, `${path}.missingIngredients[${i}]`, p));
  }
  if (v.substitutions !== undefined) {
    if (!Array.isArray(v.substitutions)) p.add(`${path}.substitutions`, 'must be a list');
    else
      v.substitutions.forEach((s, i) => {
        if (shape(s, `${path}.substitutions[${i}]`, p, ['name', 'note'])) {
          str(s.name, `${path}.substitutions[${i}].name`, p);
          str(s.note, `${path}.substitutions[${i}].note`, p, 2000);
        }
      });
  }
}

const BASES: readonly AmountBasis[] = ['weighed', 'estimated', 'database-measure', 'label-measure', 'serving', 'your-measure'];

function unitChoice(v: unknown, path: string, p: Problems) {
  if (!isObj(v)) return p.add(path, 'must be an object');
  switch (v.kind) {
    case 'grams':
      if (shape(v, path, p, ['kind'], ['measured']) && v.measured !== undefined) oneOf(v.measured, `${path}.measured`, p, ['weighed', 'estimated'] as const);
      return;
    case 'measure':
      if (shape(v, path, p, ['kind', 'label', 'grams'])) {
        str(v.label, `${path}.label`, p);
        positive(v.grams, `${path}.grams`, p, LIMITS.grams);
      }
      return;
    case 'serving':
      shape(v, path, p, ['kind']);
      return;
    case 'personal':
      if (shape(v, path, p, ['kind', 'label'])) str(v.label, `${path}.label`, p);
      return;
    default:
      p.add(`${path}.kind`, 'must be grams, measure, serving or personal');
  }
}

export function amountInput(v: unknown, path: string, p: Problems) {
  if (!shape(v, path, p, ['quantity', 'unit'])) return;
  positive(v.quantity, `${path}.quantity`, p, LIMITS.quantity);
  unitChoice(v.unit, `${path}.unit`, p);
}

function resolvedAmount(v: unknown, path: string, p: Problems) {
  if (!shape(v, path, p, ['quantity', 'unit', 'unitLabel', 'basis', 'gramsPerUnit', 'grams', 'servings', 'estimated'])) return;
  positive(v.quantity, `${path}.quantity`, p, LIMITS.quantity);
  unitChoice(v.unit, `${path}.unit`, p);
  str(v.unitLabel, `${path}.unitLabel`, p);
  oneOf(v.basis, `${path}.basis`, p, BASES);
  bool(v.estimated, `${path}.estimated`, p);
  if (v.gramsPerUnit !== null) positive(v.gramsPerUnit, `${path}.gramsPerUnit`, p, LIMITS.grams);
  if (v.grams !== null) positive(v.grams, `${path}.grams`, p, LIMITS.quantity * LIMITS.grams);
  if (v.servings !== null) positive(v.servings, `${path}.servings`, p, LIMITS.quantity);
  if (v.estimated !== (v.basis === 'estimated')) p.add(`${path}.estimated`, 'must match the amount source');
  if (finite(v.quantity) && finite(v.gramsPerUnit) && finite(v.grams) && !close(v.grams, v.quantity * v.gramsPerUnit)) {
    p.add(`${path}.grams`, 'must equal quantity × grams per unit');
  }
  if ((v.gramsPerUnit === null) !== (v.grams === null)) p.add(`${path}.grams`, 'grams and grams per unit must both be known or both unknown');
  if (v.basis === 'serving' ? v.servings !== v.quantity : v.servings !== null) p.add(`${path}.servings`, 'must equal the quantity for serving units only');
}

// ---------------------------------------------------------------------------------------------------
// Records

export function validateEntry(v: unknown, path = 'entry', p = new Problems()): Problems {
  if (!shape(v, path, p, ['id', 'actionId', 'date', 'meal', 'foodKey', 'amount', 'snapshot', 'createdAt', 'updatedAt', 'rev'], ['valuesFrom', 'position'])) return p;
  id(v.id, `${path}.id`, p);
  id(v.actionId, `${path}.actionId`, p);
  dateKey(v.date, `${path}.date`, p);
  oneOf(v.meal, `${path}.meal`, p, MEAL_SLOTS);
  id(v.foodKey, `${path}.foodKey`, p, FOOD_KEY);
  resolvedAmount(v.amount, `${path}.amount`, p);
  snapshot(v.snapshot, `${path}.snapshot`, p);
  if (v.valuesFrom !== undefined) dateKey(v.valuesFrom, `${path}.valuesFrom`, p);
  if (v.position !== undefined) intAtLeast(v.position, `${path}.position`, p, 0);
  timestamp(v.createdAt, `${path}.createdAt`, p);
  timestamp(v.updatedAt, `${path}.updatedAt`, p);
  intAtLeast(v.rev, `${path}.rev`, p, 1);
  if (p.ok) {
    const e = v as unknown as EntryRecord;
    if (e.foodKey !== e.snapshot.source.id) p.add(`${path}.foodKey`, 'must equal the snapshot source id');
    try {
      entryNutrition(e.snapshot, e.amount); // the amount must be usable with the snapshot
    } catch (err) {
      p.add(`${path}.amount`, (err as Error).message);
    }
  }
  return p;
}

function units(v: unknown, path: string, p: Problems) {
  if (!Array.isArray(v)) return p.add(path, 'must be a list');
  const labels = new Set<string>();
  v.forEach((u, i) => {
    if (!shape(u, `${path}[${i}]`, p, ['label', 'grams'])) return;
    str(u.label, `${path}[${i}].label`, p);
    positive(u.grams, `${path}[${i}].grams`, p, LIMITS.grams);
    if (labels.has(u.label as string)) p.add(`${path}[${i}].label`, 'is listed twice');
    labels.add(u.label as string);
  });
}

function customFoodData(v: unknown, path: string, p: Problems) {
  if (!shape(v, path, p, ['serving', 'nutrients', 'estimated', 'labelMeasures', 'personalUnits'])) return;
  if (shape(v.serving, `${path}.serving`, p, ['label', 'grams'])) {
    str(v.serving.label, `${path}.serving.label`, p);
    if (v.serving.grams !== null) positive(v.serving.grams, `${path}.serving.grams`, p, LIMITS.grams);
  }
  if (!Array.isArray(v.nutrients) || v.nutrients.length !== NUTRIENT_KEYS.length) p.add(`${path}.nutrients`, `must list ${NUTRIENT_KEYS.length} values`);
  else v.nutrients.forEach((x, i) => x !== null && nonNegative(x, `${path}.nutrients.${NUTRIENT_KEYS[i]}`, p, LIMITS.nutrient));
  if (!Array.isArray(v.estimated)) p.add(`${path}.estimated`, 'must be a list');
  else v.estimated.forEach((k, i) => oneOf(k, `${path}.estimated[${i}]`, p, NUTRIENT_KEYS));
  units(v.labelMeasures, `${path}.labelMeasures`, p);
  units(v.personalUnits, `${path}.personalUnits`, p);
  const noGrams = isObj(v.serving) && v.serving.grams === null;
  if (noGrams && ((Array.isArray(v.labelMeasures) && v.labelMeasures.length) || (Array.isArray(v.personalUnits) && v.personalUnits.length))) {
    p.add(`${path}.serving.grams`, 'label measures and personal units need the serving’s gram weight');
  }
}

function recipeData(v: unknown, path: string, p: Problems, selfId: unknown) {
  if (!shape(v, path, p, ['servings', 'servingLabel', 'cookedWeightGrams', 'ingredients', 'personalUnits'])) return;
  positive(v.servings, `${path}.servings`, p, LIMITS.servings);
  str(v.servingLabel, `${path}.servingLabel`, p);
  if (v.cookedWeightGrams !== null) positive(v.cookedWeightGrams, `${path}.cookedWeightGrams`, p, LIMITS.grams);
  units(v.personalUnits, `${path}.personalUnits`, p);
  if (v.cookedWeightGrams === null && Array.isArray(v.personalUnits) && v.personalUnits.length) {
    p.add(`${path}.personalUnits`, 'a recipe needs a cooked weight before it can have personal units');
  }
  if (!Array.isArray(v.ingredients) || v.ingredients.length === 0) return p.add(`${path}.ingredients`, 'needs at least one ingredient');
  v.ingredients.forEach((ing, i) => {
    const ip = `${path}.ingredients[${i}]`;
    if (!shape(ing, ip, p, ['name', 'ref', 'amount'], ['substitution', 'missingData', 'countsAsAddedSugar'])) return;
    str(ing.name, `${ip}.name`, p);
    optStr(ing.substitution, `${ip}.substitution`, p);
    optStr(ing.missingData, `${ip}.missingData`, p);
    if (ing.countsAsAddedSugar !== undefined) bool(ing.countsAsAddedSugar, `${ip}.countsAsAddedSugar`, p);
    if (ing.ref === null) {
      if (ing.countsAsAddedSugar === true) p.add(ip, 'an ingredient without data cannot count as added sugar');
      if (ing.amount !== null) amountInput(ing.amount, `${ip}.amount`, p);
    } else {
      id(ing.ref, `${ip}.ref`, p, /^(sr:\d+|fndds:\d+|menu:[A-Za-z0-9-]+)$/); // never a recipe (V1: no nested recipes)
      if (ing.ref === selfId) p.add(`${ip}.ref`, 'a recipe cannot contain itself');
      amountInput(ing.amount, `${ip}.amount`, p);
    }
  });
}

function mealData(v: unknown, path: string, p: Problems, selfId: unknown) {
  if (!shape(v, path, p, ['tags', 'items'])) return;
  if (!Array.isArray(v.tags)) p.add(`${path}.tags`, 'must be a list');
  else {
    v.tags.forEach((t, i) => oneOf(t, `${path}.tags[${i}]`, p, MEAL_SLOTS));
    if (new Set(v.tags).size !== v.tags.length) p.add(`${path}.tags`, 'lists a tag twice');
  }
  if (!Array.isArray(v.items) || v.items.length === 0) return p.add(`${path}.items`, 'needs at least one food');
  v.items.forEach((it, i) => {
    if (!shape(it, `${path}.items[${i}]`, p, ['ref', 'amount'])) return;
    id(it.ref, `${path}.items[${i}].ref`, p, FOOD_KEY);
    if (it.ref === selfId) p.add(`${path}.items[${i}].ref`, 'a meal cannot contain itself');
    amountInput(it.amount, `${path}.items[${i}].amount`, p);
  });
}

export function validateMenuItem(v: unknown, path = 'menuItem', p = new Problems()): Problems {
  if (!shape(v, path, p, ['id', 'kind', 'name', 'status', 'version', 'createdAt', 'updatedAt', 'data'])) return p;
  id(v.id, `${path}.id`, p, MENU_ID);
  str(v.name, `${path}.name`, p);
  oneOf(v.status, `${path}.status`, p, ['active', 'archived'] as const);
  intAtLeast(v.version, `${path}.version`, p, 1);
  timestamp(v.createdAt, `${path}.createdAt`, p);
  timestamp(v.updatedAt, `${path}.updatedAt`, p);
  if (v.kind === 'custom-food') customFoodData(v.data, `${path}.data`, p);
  else if (v.kind === 'recipe') recipeData(v.data, `${path}.data`, p, v.id);
  else if (v.kind === 'meal') mealData(v.data, `${path}.data`, p, v.id);
  else p.add(`${path}.kind`, 'must be custom-food, recipe or meal');
  return p;
}

export function validateGoals(v: unknown, path = 'goals', p = new Problems()): Problems {
  if (!shape(v, path, p, ['id', 'goal', 'nutrients', 'targets', 'updatedAt', 'rev'])) return p;
  if (v.id !== 'current') p.add(`${path}.id`, 'must be "current"');
  if (v.goal !== null) oneOf(v.goal, `${path}.goal`, p, GOALS);
  if (!Array.isArray(v.nutrients)) p.add(`${path}.nutrients`, 'must be a list');
  else {
    v.nutrients.forEach((k, i) => oneOf(k, `${path}.nutrients[${i}]`, p, NUTRIENT_KEYS));
    if (new Set(v.nutrients).size !== v.nutrients.length) p.add(`${path}.nutrients`, 'lists a nutrient twice');
  }
  if (!isObj(v.targets)) p.add(`${path}.targets`, 'must be an object');
  else
    for (const [k, t] of Object.entries(v.targets)) {
      oneOf(k, `${path}.targets`, p, NUTRIENT_KEYS);
      try {
        if (!isObj(t)) throw new Error('must be an object');
        const allowed = t.type === 'range' ? ['type', 'min', 'max'] : t.type === 'minimum' ? ['type', 'min'] : t.type === 'maximum' ? ['type', 'max'] : ['type'];
        if (shape(t, `${path}.targets.${k}`, p, allowed)) validateTarget(t as unknown as Target);
      } catch (err) {
        p.add(`${path}.targets.${k}`, (err as Error).message);
      }
    }
  timestamp(v.updatedAt, `${path}.updatedAt`, p);
  intAtLeast(v.rev, `${path}.rev`, p, 1);
  return p;
}

export function validateSettings(v: unknown, path = 'settings', p = new Problems()): Problems {
  if (!shape(v, path, p, ['id', 'calorieVisibility', 'mealSlots', 'onboardingComplete', 'updatedAt', 'rev'])) return p;
  if (v.id !== 'current') p.add(`${path}.id`, 'must be "current"');
  bool(v.calorieVisibility, `${path}.calorieVisibility`, p);
  bool(v.onboardingComplete, `${path}.onboardingComplete`, p);
  if (!Array.isArray(v.mealSlots) || v.mealSlots.length !== MEAL_SLOTS.length) p.add(`${path}.mealSlots`, 'must list the four meal slots');
  else
    v.mealSlots.forEach((s, i) => {
      if (!shape(s, `${path}.mealSlots[${i}]`, p, ['id', 'name', 'time'])) return;
      if (s.id !== MEAL_SLOTS[i]) p.add(`${path}.mealSlots[${i}].id`, `must be ${MEAL_SLOTS[i]}`);
      str(s.name, `${path}.mealSlots[${i}].name`, p, 40);
      if (s.time !== null && (typeof s.time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(s.time))) p.add(`${path}.mealSlots[${i}].time`, 'must be HH:MM or empty');
    });
  timestamp(v.updatedAt, `${path}.updatedAt`, p);
  intAtLeast(v.rev, `${path}.rev`, p, 1);
  return p;
}

/** Throws InvalidRecord-style messages as a list; used before writes. */
export function problemsOf(check: (p: Problems) => void): string[] {
  const p = new Problems();
  check(p);
  return p.list;
}

export function defaultGoals(now: Date): GoalsRecord {
  return { id: 'current', goal: null, nutrients: [], targets: {}, updatedAt: now.toISOString(), rev: 1 };
}

export function defaultSettings(now: Date): SettingsRecord {
  return {
    id: 'current',
    calorieVisibility: true,
    mealSlots: [
      { id: 'breakfast', name: 'Breakfast', time: null },
      { id: 'lunch', name: 'Lunch', time: null },
      { id: 'dinner', name: 'Dinner', time: null },
      { id: 'snacks', name: 'Snacks', time: null },
    ],
    onboardingComplete: false,
    updatedAt: now.toISOString(),
    rev: 1,
  };
}

export type { Nutrition, NutrientAmount, UnitChoice };
