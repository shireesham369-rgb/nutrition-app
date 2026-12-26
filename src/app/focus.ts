// The insight on Today (V1's Home Focus card): factual sentences about the person's own first priority and target
// (approved 19 Dec). No praise, scores or advice. No percentage and no "biggest source" meal unless
// the data supports it, and never calories when calorie visibility is off. Pure: no UI or storage.
import { displayValue, evaluateTarget, type NutrientAmount, type Nutrition, type Target } from '../nutrition/index.ts';
import type { NutrientKey } from '../nutrition/foodRecord.ts';
import type { Goal, MealSlot } from '../storage/index.ts';
import { formatNumber } from '../components/shared/nutrientText.ts';
import { formatTargetNumber, NUTRIENT_META, visiblePriorities } from './nutrients.ts';

export const GOAL_NAMES: Record<Goal, string> = {
  'lose-weight': 'Lose weight',
  'build-muscle': 'Build muscle',
  'maintain-weight': 'Maintain weight',
  'eat-healthier': 'Eat healthier',
  'more-energy': 'More energy',
  custom: 'Custom',
};

export interface FocusInput {
  goal: Goal | null;
  priorities: readonly NutrientKey[];
  targets: Partial<Record<NutrientKey, Target>>;
  showCalories: boolean;
  /** A past day is spoken of in the past tense. */
  past?: boolean;
  /** The day's total, or null when nothing is logged. */
  day: Nutrition | null;
  /** Totals of the meals that have entries that day, with the person's meal names. */
  meals: readonly { slot: MealSlot; name: string; nutrition: Nutrition }[];
}

export interface FocusContent {
  eyebrow: string;
  observation: string;
  support?: string;
  /** "See protein by food" (opens Nutrition Details), or "Choose nutrients" (opens Profile). */
  action?: { kind: 'details'; nutrient: NutrientKey; label: string } | { kind: 'profile'; label: string };
}

const PLURAL: ReadonlySet<NutrientKey> = new Set(['energy', 'carbs', 'sugar', 'addedSugar']);

/** "protein", "calories", "total sugars". */
function noun(key: NutrientKey): string {
  return key === 'energy' ? 'calories' : NUTRIENT_META[key].short;
}

/** "86 g" or "1,420 kcal", from the engine's display rounding (lower bounds round down). */
function amount(key: NutrientKey, a: NutrientAmount): string {
  return `${formatNumber(displayValue(key, a))} ${NUTRIENT_META[key].unit}`;
}

/** "86 g protein", "1,420 kcal". */
function amountOf(key: NutrientKey, a: NutrientAmount): string {
  return key === 'energy' ? amount(key, a) : `${amount(key, a)} ${noun(key)}`;
}

const foods = (n: number) => `${n} ${n === 1 ? 'food' : 'foods'}`;

function targetWords(key: NutrientKey, t: Exclude<Target, { type: 'none' }>): string {
  const unit = NUTRIENT_META[key].unit;
  if (t.type === 'minimum') return `${formatTargetNumber(t.min)} ${unit}`;
  if (t.type === 'maximum') return `${formatTargetNumber(t.max)} ${unit}`;
  return `${formatTargetNumber(t.min)}–${formatTargetNumber(t.max)} ${unit}`;
}

/** The target as it stands before anything is logged (the Empty frame: "Your daily protein target is 140 g."). */
function targetStatement(key: NutrientKey, t: Exclude<Target, { type: 'none' }>): string {
  const kind = t.type === 'minimum' ? 'target' : t.type === 'maximum' ? 'limit' : 'range';
  return `Your daily ${noun(key)} ${kind} is ${targetWords(key, t)}.`;
}

function supportLine(key: NutrientKey, total: NutrientAmount, t: Exclude<Target, { type: 'none' }>, past: boolean): string {
  const r = evaluateTarget(total, t);
  const words = targetWords(key, t);
  const partial = total.status === 'partial';
  const sofar = `${partial ? 'At least ' : ''}${amount(key, total)}${past ? '' : ' so far'}`;
  const reached = past ? 'You reached' : "You've reached";
  const unknownFor = `while ${foods(total.missing)} ${total.missing === 1 ? 'is' : 'are'} unknown`;
  switch (t.type) {
    case 'minimum':
      if (r.outcome === 'met') return `${reached} your daily ${noun(key)} target of ${words}${partial ? ` (at least ${amount(key, total)})` : ''}.`;
      if (r.outcome === 'below') {
        // Rounded down, so the share is never overstated.
        const pct = Math.floor(((total.value ?? 0) / t.min) * 100);
        // A share of estimated amounts is approximate, and "about" says so (product owner, 26 Dec 2026).
        return `${reached} ${total.estimated ? 'about ' : ''}${pct}% of your ${noun(key)} target.`;
      }
      return `Your ${words} target can't be confirmed ${unknownFor}.`;
    case 'maximum':
      if (r.outcome === 'above') return `${sofar}, above your ${words} daily limit.`;
      if (r.outcome === 'within') return `${sofar} of your ${words} daily limit.`;
      return `Your ${words} daily limit can't be checked ${unknownFor}.`;
    case 'range':
      if (r.outcome === 'above') return `${sofar}, above your daily range of ${words}.`;
      if (r.outcome === 'within') return `Within your daily range of ${words}.`;
      if (r.outcome === 'below') return `${sofar}. Your daily range is ${words}.`;
      return `Your ${words} daily range can't be checked ${unknownFor}.`;
  }
}

/** The meal that gave the most, only when every value today is known and one meal clearly leads. */
function biggestMeal(key: NutrientKey, day: NutrientAmount, meals: FocusInput['meals']): string | null {
  if (day.status !== 'complete' || meals.length < 2) return null;
  const ranked = meals.map((m) => ({ name: m.name, v: m.nutrition[key].value ?? 0 })).sort((a, b) => b.v - a.v);
  if (ranked[0].v <= 0 || ranked[0].v === ranked[1].v) return null;
  return ranked[0].name;
}

export function focusContent(input: FocusInput): FocusContent {
  const eyebrow = input.goal ? `Your focus · ${GOAL_NAMES[input.goal]}` : 'Your focus';
  const key = visiblePriorities(input.priorities, input.showCalories)[0];
  if (!key) {
    return { eyebrow, observation: "Choose nutrients to see how today's food adds up.", action: { kind: 'profile', label: 'Choose nutrients' } };
  }
  const target = input.targets[key];
  const t = target && target.type !== 'none' ? target : null;
  const past = input.past ?? false;
  if (!input.day) {
    return {
      eyebrow,
      observation: `Log your first meal to see where your ${noun(key)} ${PLURAL.has(key) ? 'come' : 'comes'} from.`,
      ...(t ? { support: targetStatement(key, t) } : {}),
    };
  }
  const total = input.day[key];
  if (total.status === 'unknown') {
    const name = key === 'energy' ? 'Calories' : NUTRIENT_META[key].name;
    return { eyebrow, observation: `${name} ${PLURAL.has(key) ? 'are' : 'is'} unknown for the foods logged ${past ? 'that day' : 'today'}.` };
  }
  const leader = biggestMeal(key, total, input.meals);
  const observation = leader
    ? past
      ? `${leader} was your biggest source of ${noun(key)}.`
      : `${leader} has been your biggest source of ${noun(key)} so far.`
    : `${total.status === 'partial' ? 'At least ' : ''}${amountOf(key, total)} ${past ? 'that day' : 'so far today'}.`;
  const support = t
    ? supportLine(key, total, t, past)
    : total.status === 'partial'
      ? `Unknown for ${foods(total.missing)}, so this is a lower bound.`
      : undefined;
  return {
    eyebrow,
    observation,
    ...(support ? { support } : {}),
    action: { kind: 'details', nutrient: key, label: `See ${noun(key)} by food` },
  };
}
