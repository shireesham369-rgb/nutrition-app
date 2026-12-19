// How the eight V1 nutrients are named on screen (Figma wording), with their units and bar tones.
// Calorie visibility is applied here once, so every screen hides calories the same way.
import type { NutrientRowProps } from '../components/index.ts';
import type { NutrientPart } from '../components/shared/nutrientText.ts';
import { displayValue, NUTRIENT_KEYS, type NutrientAmount, type Nutrition, type Target } from '../nutrition/index.ts';
import type { NutrientKey } from '../nutrition/foodRecord.ts';

export interface NutrientMeta {
  key: NutrientKey;
  /** As on the Figma screens: "Calories", "Carbs", "Total sugars". */
  name: string;
  /** Lower case, after a value: "25 g protein". Empty for calories ("412 kcal"). */
  short: string;
  unit: string;
  tone: NonNullable<NutrientRowProps['tone']>;
}

export const NUTRIENT_META: Readonly<Record<NutrientKey, NutrientMeta>> = {
  energy: { key: 'energy', name: 'Calories', short: '', unit: 'kcal', tone: 'calories' },
  protein: { key: 'protein', name: 'Protein', short: 'protein', unit: 'g', tone: 'protein' },
  carbs: { key: 'carbs', name: 'Carbs', short: 'carbs', unit: 'g', tone: 'carbs' },
  fat: { key: 'fat', name: 'Fat', short: 'fat', unit: 'g', tone: 'fat' },
  fiber: { key: 'fiber', name: 'Fiber', short: 'fiber', unit: 'g', tone: 'default' },
  sugar: { key: 'sugar', name: 'Total sugars', short: 'total sugars', unit: 'g', tone: 'default' },
  addedSugar: { key: 'addedSugar', name: 'Added sugars', short: 'added sugars', unit: 'g', tone: 'default' },
  sodium: { key: 'sodium', name: 'Sodium', short: 'sodium', unit: 'mg', tone: 'default' },
};

/** Explains why added sugar is often unknown (spec: limited-data explanation). */
export const ADDED_SUGAR_NOTE =
  'USDA gives added sugar for prepared foods, not for most basic ingredients, so it is often unknown. Total sugar is never used in its place.';

/** The nutrients a person sees, in their order, without calories when calorie visibility is off. */
export function visiblePriorities(nutrients: readonly NutrientKey[], showCalories: boolean): NutrientKey[] {
  return nutrients.filter((k) => showCalories || k !== 'energy');
}

/** Every V1 nutrient not among the priorities (shown under More nutrients), calories hidden when off. */
export function otherNutrients(priorities: readonly NutrientKey[], showCalories: boolean): NutrientKey[] {
  return NUTRIENT_KEYS.filter((k) => !priorities.includes(k) && (showCalories || k !== 'energy'));
}

/** A compact value part for rows and cards, e.g. "25 g protein". */
export function nutrientPart(key: NutrientKey, amount: NutrientAmount | null): NutrientPart {
  const m = NUTRIENT_META[key];
  return { nutrient: key, label: m.short, unit: m.unit, value: amount ? displayValue(key, amount) : null };
}

/** The top two priority parts for compact rows (spec "Display"). None when no priorities are chosen. */
export function rowParts(nutrition: Nutrition | null, priorities: readonly NutrientKey[], showCalories: boolean): NutrientPart[] {
  return visiblePriorities(priorities, showCalories)
    .slice(0, 2)
    .map((k) => nutrientPart(k, nutrition ? nutrition[k] : null));
}

const NUMBER = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });

/** "1,420", "7.5": a target value as the person entered it. */
export function formatTargetNumber(n: number): string {
  return NUMBER.format(n);
}

/** The Nutrient Row goal and its label: "Target 140 g", "Range 250–320 g", "Limit 80 g". */
export function goalFor(key: NutrientKey, target: Target | undefined): Pick<NutrientRowProps, 'goal' | 'goalText'> {
  const unit = NUTRIENT_META[key].unit;
  if (!target || target.type === 'none') return {};
  switch (target.type) {
    case 'minimum':
      return { goal: { type: 'target', value: target.min }, goalText: `Target ${formatTargetNumber(target.min)} ${unit}` };
    case 'maximum':
      return { goal: { type: 'limit', value: target.max }, goalText: `Limit ${formatTargetNumber(target.max)} ${unit}` };
    case 'range':
      return {
        goal: { type: 'range', min: target.min, max: target.max },
        goalText: `Range ${formatTargetNumber(target.min)}–${formatTargetNumber(target.max)} ${unit}`,
      };
  }
}

/** A Nutrient Row for a total (null = nothing logged). */
export function nutrientRow(key: NutrientKey, total: Nutrition | null, target: Target | undefined): NutrientRowProps {
  const m = NUTRIENT_META[key];
  return {
    name: m.name,
    unit: m.unit,
    tone: m.tone,
    value: total ? displayValue(key, total[key]) : null,
    ...goalFor(key, target),
  };
}
