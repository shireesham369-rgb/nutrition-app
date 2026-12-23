// Turns parsed USDA tables into food records. Pure: no file access, so every rule is testable.
import {
  NUTRIENTS,
  type FoodAlias,
  type FoodRecord,
  type NutrientKey,
  type NutrientSource,
  type Portion,
} from '../../../src/nutrition/foodRecord.ts';
import { SR_BABY_FOOD_CATEGORY, isFnddsBabyFood, keepPortion, srPortionLabel } from './curation.ts';
import { checkAddedSugar, tspEqToGrams } from './fped.ts';
import { OMEGA3_PARTS, USDA_NUTRIENTS, nutrientIndex } from './nutrientMap.ts';

export type Row = Record<string, string>;

export interface SrTables {
  food: Row[];
  foodNutrient: Row[];
  foodPortion: Row[];
  category: Row[];
}

export interface FnddsTables {
  food: Row[];
  surveyFood: Row[];
  foodNutrient: Row[];
  foodPortion: Row[];
  wweiaCategory: Row[];
}

export interface FoundationPairing {
  srFdcId: string;
  foundationFdcId: string;
  nutrients: NutrientKey[];
  reviewedBy: string;
  note: string;
}

export interface FoundationTables {
  food: Row[];
  foodNutrient: Row[];
}

export interface AliasRow {
  foodId: string;
  alias: FoodAlias;
}

/** A reviewed decision to withhold source values that are not reliable (data/curated/withheld-values.csv). */
export interface WithheldValues {
  foodId: string;
  nutrients: NutrientKey[];
  reason: string;
}

/**
 * A reviewed added-sugar decision for an SR Legacy food, which has no USDA added-sugar value
 * (data/curated/added-sugar-reviews.csv). `none`: a plain single ingredient reviewed as containing no
 * added sugar, stored as a genuine 0. `sweetener`: the food is itself an added sugar (table sugar), so
 * its added sugar equals its total sugar.
 */
export interface AddedSugarReview {
  foodId: string;
  status: 'none' | 'sweetener';
  usdaName: string;
  reason: string;
}

export interface BuildInput {
  sr: SrTables;
  fndds: FnddsTables;
  fped: Map<string, number>;
  pairings: FoundationPairing[];
  foundation: FoundationTables | null;
  aliases: AliasRow[];
  withheld?: WithheldValues[];
  addedSugarReviews?: AddedSugarReview[];
}

export interface Flag {
  id: string;
  name: string;
  check: string;
  detail: string;
}

export interface BuildResult {
  foods: FoodRecord[];
  categories: string[];
  removed: { srBabyFoods: number; fnddsBabyFoods: number };
  flags: Flag[];
}

const ADDED = nutrientIndex('addedSugar');

const OMEGA3 = nutrientIndex('omega3');

/** Collects the mapped nutrients per food. A nutrient with no row stays null (unknown). */
function nutrientsByFood(rows: Row[], idColumn: 'fdcId' | 'nutrientNbr'): Map<string, (number | null)[]> {
  // Omega-3's parts are collected after the app's nutrients, then added up and dropped.
  const slot = (key: (typeof USDA_NUTRIENTS)[number]['key']) =>
    key === 'epa' || key === 'dha' ? NUTRIENTS.length + OMEGA3_PARTS.indexOf(key) : nutrientIndex(key);
  const byUsdaId = new Map(USDA_NUTRIENTS.map((m) => [m[idColumn], slot(m.key)]));
  const out = new Map<string, (number | null)[]>();
  for (const r of rows) {
    const idx = byUsdaId.get(r.nutrient_id);
    if (idx === undefined) continue;
    if (r.amount.trim() === '') continue; // an empty amount is unknown, not zero
    const value = Number(r.amount);
    if (!Number.isFinite(value)) throw new Error(`Food ${r.fdc_id}: nutrient ${r.nutrient_id} is not a number: ${r.amount}`);
    let values = out.get(r.fdc_id);
    if (!values) out.set(r.fdc_id, (values = Array.from({ length: NUTRIENTS.length + OMEGA3_PARTS.length }, () => null)));
    if (values[idx] !== null) throw new Error(`Food ${r.fdc_id}: nutrient ${r.nutrient_id} listed twice`);
    values[idx] = value;
  }
  for (const values of out.values()) {
    const [epa, dha] = values.splice(NUTRIENTS.length);
    values[OMEGA3] = epa === null || dha === null ? null : Math.round((epa + dha) * 1e6) / 1e6;
  }
  return out;
}

function groupBy<T>(rows: T[], key: (r: T) => string): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const r of rows) {
    const k = key(r);
    const list = out.get(k);
    if (list) list.push(r);
    else out.set(k, [r]);
  }
  return out;
}

function portions(rows: Row[] | undefined, label: (r: Row) => string): Portion[] {
  const out: Portion[] = [];
  for (const r of [...(rows ?? [])].sort((a, b) => Number(a.seq_num) - Number(b.seq_num))) {
    const p = { label: label(r), grams: Number(r.gram_weight) };
    if (keepPortion(p.label, p.grams) && !out.some((o) => o.label === p.label && o.grams === p.grams)) out.push(p);
  }
  return out;
}

export function buildFoods(input: BuildInput): BuildResult {
  const categories: string[] = [];
  const categoryIndex = (name: string) => {
    let i = categories.indexOf(name);
    if (i < 0) i = categories.push(name) - 1;
    return i;
  };
  const foods: FoodRecord[] = [];
  const flags: Flag[] = [];
  const removed = { srBabyFoods: 0, fnddsBabyFoods: 0 };

  // SR Legacy
  const srCategories = new Map(input.sr.category.map((c) => [c.id, c.description]));
  const srNutrients = nutrientsByFood(input.sr.foodNutrient, 'fdcId');
  const srPortions = groupBy(input.sr.foodPortion, (r) => r.fdc_id);
  for (const f of input.sr.food) {
    if (f.food_category_id === SR_BABY_FOOD_CATEGORY) {
      removed.srBabyFoods++;
      continue;
    }
    const category = srCategories.get(f.food_category_id);
    if (!category) throw new Error(`SR food ${f.fdc_id}: unknown category ${f.food_category_id}`);
    foods.push({
      id: `sr:${f.fdc_id}`,
      name: f.description,
      category: categoryIndex(category),
      dataset: 'sr',
      nutrients: srNutrients.get(f.fdc_id) ?? NUTRIENTS.map(() => null),
      portions: portions(srPortions.get(f.fdc_id), (r) => srPortionLabel(r.amount, r.modifier, r.portion_description)),
    });
  }

  // FNDDS, with FPED added sugar
  const wweia = new Map(input.fndds.wweiaCategory.map((c) => [c.wweia_food_category, c.wweia_food_category_description]));
  const codes = new Map(input.fndds.surveyFood.map((s) => [s.fdc_id, s]));
  const fnNutrients = nutrientsByFood(input.fndds.foodNutrient, 'nutrientNbr');
  const fnPortions = groupBy(input.fndds.foodPortion, (r) => r.fdc_id);
  for (const f of input.fndds.food) {
    const survey = codes.get(f.fdc_id);
    if (!survey) throw new Error(`FNDDS food ${f.fdc_id}: no food code`);
    if (isFnddsBabyFood(survey.wweia_category_number)) {
      removed.fnddsBabyFoods++;
      continue;
    }
    const category = wweia.get(survey.wweia_category_number);
    if (!category) throw new Error(`FNDDS food ${f.fdc_id}: unknown WWEIA category ${survey.wweia_category_number}`);
    const record: FoodRecord = {
      id: `fndds:${survey.food_code}`,
      name: f.description,
      category: categoryIndex(category),
      dataset: 'fndds',
      nutrients: fnNutrients.get(f.fdc_id) ?? NUTRIENTS.map(() => null),
      portions: portions(fnPortions.get(f.fdc_id), (r) => r.portion_description.trim()),
    };
    const tsp = input.fped.get(survey.food_code);
    if (tsp !== undefined) {
      const result = checkAddedSugar(tspEqToGrams(tsp), record.nutrients[nutrientIndex('sugar')]);
      record.sources = { addedSugar: 'fped' };
      record.estimated = ['addedSugar'];
      if (result.status === 'ok') {
        record.nutrients[ADDED] = result.grams;
      } else {
        record.audit = { addedSugar: { value: result.grams, reason: result.reason } };
        flags.push({ id: record.id, name: record.name, check: 'added-sugar-conflict', detail: result.reason });
      }
    } else {
      flags.push({ id: record.id, name: record.name, check: 'fped-missing', detail: 'No FPED row for this food code' });
    }
    foods.push(record);
  }

  applyFoundationPairings(foods, input.pairings, input.foundation);
  applyAliases(foods, input.aliases);
  flags.push(...applyWithheld(foods, input.withheld ?? []));
  flags.push(...applyAddedSugarReviews(foods, input.addedSugarReviews ?? []));
  foods.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  flags.push(...consistencyChecks(foods));
  validate(foods);
  return { foods, categories, removed, flags };
}

/** Reviewed Foundation pairings only. Energy is never replaced: Foundation uses different energy factors. */
export function applyFoundationPairings(
  foods: FoodRecord[],
  pairings: FoundationPairing[],
  foundation: FoundationTables | null,
): void {
  if (pairings.length === 0) return;
  if (!foundation) throw new Error('Foundation pairings listed but Foundation data not loaded');
  const values = nutrientsByFood(foundation.foodNutrient, 'fdcId');
  const known = new Set(foundation.food.map((f) => f.fdc_id));
  for (const p of pairings) {
    if (!p.reviewedBy.trim()) throw new Error(`Foundation pairing ${p.foundationFdcId}: not reviewed`);
    if (p.nutrients.includes('energy')) throw new Error(`Foundation pairing ${p.foundationFdcId}: energy cannot be paired`);
    if (p.nutrients.includes('addedSugar')) throw new Error(`Foundation pairing ${p.foundationFdcId}: Foundation has no added sugar`);
    if (!known.has(p.foundationFdcId)) throw new Error(`Foundation pairing: unknown Foundation food ${p.foundationFdcId}`);
    const food = foods.find((f) => f.id === `sr:${p.srFdcId}`);
    if (!food) throw new Error(`Foundation pairing: unknown SR food ${p.srFdcId}`);
    const fv = values.get(p.foundationFdcId);
    for (const key of p.nutrients) {
      const v = fv?.[nutrientIndex(key)];
      if (v === null || v === undefined) continue; // keep the SR value where Foundation has none
      food.nutrients[nutrientIndex(key)] = v;
      food.sources = { ...food.sources, [key]: 'foundation' as NutrientSource };
    }
  }
}

export function applyAliases(foods: FoodRecord[], aliases: AliasRow[]): void {
  const byId = new Map(foods.map((f) => [f.id, f]));
  const displayNames = new Map<string, string>();
  for (const { foodId, alias } of aliases) {
    const food = byId.get(foodId);
    if (!food) throw new Error(`Alias "${alias.displayName}": unknown food ${foodId}`);
    if (food.alias) throw new Error(`Food ${foodId} has two alias rows`);
    const key = alias.displayName.toLowerCase();
    const other = displayNames.get(key);
    if (other) throw new Error(`Display name "${alias.displayName}" used by both ${other} and ${foodId}`);
    displayNames.set(key, foodId);
    food.alias = alias;
  }
  // A curated display name may not introduce a new collision with another food's USDA name.
  // (When the display name is the food's own USDA name, any duplicate already exists in USDA.)
  for (const f of foods) {
    const owner = displayNames.get(f.name.toLowerCase());
    if (!owner || owner === f.id) continue;
    if (byId.get(owner)!.name.toLowerCase() === f.name.toLowerCase()) continue;
    throw new Error(`Display name "${f.name}" collides with USDA name of ${f.id}`);
  }
}

/**
 * Reviewed withholdings: the source value moves to `audit` with the reason and is stored as unknown,
 * so it is shown as unavailable. Nothing replaces it.
 */
export function applyWithheld(foods: FoodRecord[], withheld: WithheldValues[]): Flag[] {
  const byId = new Map(foods.map((f) => [f.id, f]));
  const flags: Flag[] = [];
  for (const w of withheld) {
    const food = byId.get(w.foodId);
    if (!food) throw new Error(`Withheld values: unknown food ${w.foodId}`);
    if (!w.reason.trim()) throw new Error(`Withheld values for ${w.foodId}: a reason is required`);
    for (const key of w.nutrients) {
      const i = nutrientIndex(key);
      const value = food.nutrients[i];
      if (value === null) throw new Error(`Withheld values for ${w.foodId}: ${key} is already unknown`);
      food.audit = { ...food.audit, [key]: { value, reason: w.reason } };
      food.nutrients[i] = null;
    }
    flags.push({ id: food.id, name: food.name, check: 'reviewed-withheld', detail: `${w.nutrients.join(', ')} withheld: ${w.reason}` });
  }
  return flags;
}

/**
 * Reviewed added-sugar values for SR Legacy foods. Only foods whose added sugar is unknown can be
 * reviewed, the USDA name must match (so a review cannot drift onto another food), and a sweetener
 * needs a known total sugar. The value is tagged `sources.addedSugar = "review"`.
 */
/** USDA names that may hide added sugar: such foods are never reviewed as having none. */
export const AMBIGUOUS_FOR_NO_ADDED_SUGAR =
  /sweet|sugar|syrup|honey|molasses|flavou?r|candied|glazed|frosted|dessert|jam\b|jelly|chocolate|cocoa|\bmix|dressing|sauce|ketchup|cereal|cookie|cake|snack|beverage, .*drink|juice drink|nectar|cocktail|canned/i;

export function applyAddedSugarReviews(foods: FoodRecord[], reviews: AddedSugarReview[]): Flag[] {
  const byId = new Map(foods.map((f) => [f.id, f]));
  const seen = new Set<string>();
  const flags: Flag[] = [];
  for (const r of reviews) {
    const food = byId.get(r.foodId);
    if (!food) throw new Error(`Added-sugar review: unknown food ${r.foodId}`);
    if (seen.has(r.foodId)) throw new Error(`Added-sugar review: ${r.foodId} listed twice`);
    seen.add(r.foodId);
    if (food.dataset !== 'sr') throw new Error(`Added-sugar review for ${r.foodId}: only SR Legacy foods lack added sugar`);
    if (food.name !== r.usdaName) throw new Error(`Added-sugar review for ${r.foodId}: name "${r.usdaName}" does not match "${food.name}"`);
    if (!r.reason.trim()) throw new Error(`Added-sugar review for ${r.foodId}: a reason is required`);
    if (food.nutrients[ADDED] !== null || food.audit?.addedSugar) {
      throw new Error(`Added-sugar review for ${r.foodId}: added sugar is not unknown`);
    }
    let value: number;
    if (r.status === 'none' && AMBIGUOUS_FOR_NO_ADDED_SUGAR.test(food.name)) {
      throw new Error(`Added-sugar review for ${r.foodId}: "${food.name}" may be sweetened, flavored or mixed, so no zero is inferred`);
    }
    if (r.status === 'none') value = 0;
    else if (r.status === 'sweetener') {
      const sugar = food.nutrients[nutrientIndex('sugar')];
      if (sugar === null) throw new Error(`Added-sugar review for ${r.foodId}: a sweetener needs a known total sugar`);
      value = sugar;
    } else throw new Error(`Added-sugar review for ${r.foodId}: unknown status "${String(r.status)}"`);
    food.nutrients[ADDED] = value;
    food.sources = { ...food.sources, addedSugar: 'review' };
    food.reviews = { addedSugar: { status: r.status, reason: r.reason } };
    flags.push({ id: food.id, name: food.name, check: 'reviewed-added-sugar', detail: `${r.status}: ${r.reason}` });
  }
  return flags;
}

/**
 * Consistency checks, listed in the build report for review. A total sugar materially above
 * total carbohydrate is impossible, so that sugar value is withheld (kept in `audit`, shown as
 * unavailable); the same goes for saturated fat or omega-3 above total fat. The other checks are reported only.
 */
export function consistencyChecks(foods: FoodRecord[]): Flag[] {
  const flags: Flag[] = [];
  const at = (f: FoodRecord, k: NutrientKey) => f.nutrients[nutrientIndex(k)];
  for (const f of foods) {
    const carbs = at(f, 'carbs');
    const sugar = at(f, 'sugar');
    const fiber = at(f, 'fiber');
    const macro = [at(f, 'protein'), carbs, at(f, 'fat')];
    if (carbs !== null && sugar !== null && sugar > carbs + 0.5) {
      const reason = `total sugar ${sugar} g exceeds carbohydrate ${carbs} g by more than 0.5 g`;
      f.audit = { ...f.audit, sugar: { value: sugar, reason } };
      f.nutrients[nutrientIndex('sugar')] = null;
      flags.push({ id: f.id, name: f.name, check: 'sugar-above-carbs', detail: `${reason}; shown as unavailable` });
    }
    if (carbs !== null && fiber !== null && fiber > carbs + 0.5) {
      flags.push({ id: f.id, name: f.name, check: 'fiber-above-carbs', detail: `fiber ${fiber} g > carbohydrate ${carbs} g` });
    }
    // Saturated fat and omega-3 are parts of total fat, so a larger value cannot be right and is withheld.
    const fat = at(f, 'fat');
    for (const [key, label] of [['saturatedFat', 'saturated fat'], ['omega3', 'omega-3']] as const) {
      const part = at(f, key);
      if (fat === null || part === null || part <= fat + 0.5) continue;
      const reason = `${label} ${part} g exceeds total fat ${fat} g by more than 0.5 g`;
      f.audit = { ...f.audit, [key]: { value: part, reason } };
      f.nutrients[nutrientIndex(key)] = null;
      flags.push({ id: f.id, name: f.name, check: `${key === 'omega3' ? 'omega3' : 'saturated-fat'}-above-fat`, detail: `${reason}; shown as unavailable` });
    }
    if (macro.every((v) => v !== null)) {
      const sum = (macro as number[]).reduce((a, b) => a + b, 0);
      if (sum > 100.5) flags.push({ id: f.id, name: f.name, check: 'macros-above-100g', detail: `protein + carbs + fat = ${sum.toFixed(2)} g per 100 g` });
    }
  }
  return flags;
}

/** Blocking checks: any failure stops the build. */
export function validate(foods: FoodRecord[]): void {
  const ids = new Set<string>();
  for (const f of foods) {
    if (!/^(sr:\d+|fndds:\d{8})$/.test(f.id)) throw new Error(`Bad food id ${f.id}`);
    if (ids.has(f.id)) throw new Error(`Duplicate food id ${f.id}`);
    ids.add(f.id);
    if (f.nutrients.length !== NUTRIENTS.length) throw new Error(`${f.id}: wrong number of nutrients`);
    f.nutrients.forEach((v, i) => {
      if (v !== null && (!Number.isFinite(v) || v < 0)) throw new Error(`${f.id}: ${NUTRIENTS[i].key} is ${v}`);
    });
    const energy = f.nutrients[nutrientIndex('energy')];
    if (energy !== null && energy > 902) throw new Error(`${f.id}: energy ${energy} kcal per 100 g is impossible`);
    for (const p of f.portions) if (!(p.grams > 0)) throw new Error(`${f.id}: portion "${p.label}" weighs ${p.grams} g`);
  }
}
