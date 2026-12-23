// Display text for nutrient values in components. Numbers are already rounded by the nutrition
// engine's displayValue(); this file only words them. The three states stay distinct:
//   complete  → "86 g"            (estimated: "≈86 g", read as "about 86 g, estimated")
//   at least  → "at least 86 g"   (a lower bound, always with its missing-data count)
//   unknown   → "unknown"         (never 0)
//   at least 0 → "Incomplete data" (a partial total whose known sum is 0; the engine keeps value 0)
// "No entries" (nothing logged, so there is no total at all) shows "—", as in the Figma empty states.
import type { DisplayValue } from '../../nutrition/index.ts';
import type { NutrientKey } from '../../nutrition/foodRecord.ts';

/**
 * One nutrient in a compact summary (Food Row values, Saved Meal Card values, Meal Card Header summary).
 * The nutrient, its label and unit come from the person's chosen nutrients (connected in a later
 * milestone); nothing here assumes protein or any other nutrient.
 */
export interface NutrientPart {
  readonly nutrient: NutrientKey;
  /** Shown after the value, e.g. "protein" → "25 g protein". Empty for calories ("412 kcal"). */
  readonly label: string;
  readonly unit: string;
  /** The engine's display value, or null when there is no total (nothing logged). */
  readonly value: DisplayValue | null;
}

export type SummaryPart = string | NutrientPart;

/** At most this many nutrient values appear on compact rows and cards (spec: the top two nutrients). */
export const MAX_SUMMARY_NUTRIENTS = 2;

/**
 * The nutrient parts a compact row shows (Food Row): calories left out when hidden, then the first two.
 * Saved Meal Card shows calories on their own instead: see SavedMealCard.
 */
export function visibleNutrients(parts: readonly NutrientPart[], showCalories: boolean): NutrientPart[] {
  return parts.filter((p) => showCalories || p.nutrient !== 'energy').slice(0, MAX_SUMMARY_NUTRIENTS);
}

const NUMBER = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1, minimumFractionDigits: 0 });

/** The number of a display value with its decimals and thousands separator, e.g. "1,420" or "7.9". */
export function formatNumber(d: DisplayValue): string {
  if (d.value === null) return '';
  return d.decimals > 0 ? d.value.toFixed(d.decimals) : NUMBER.format(d.value);
}

export interface ValueWords {
  /** Short prefix shown before the number: "at least", "≈" or nothing. */
  readonly prefix: '' | 'at least' | '≈';
  /** The number, "unknown", "Incomplete data" or "—". */
  readonly number: string;
  /** Whether a unit follows the number. */
  readonly hasUnit: boolean;
  /** The whole value as a screen reader should hear it, e.g. "at least 86 g, unknown for 2 foods". */
  readonly spoken: (unit: string, missingNoun?: string) => string;
}

export function valueWords(d: DisplayValue | null): ValueWords {
  if (d === null) return { prefix: '', number: '—', hasUnit: false, spoken: () => 'no entries' };
  if (d.kind === 'unknown') return { prefix: '', number: 'unknown', hasUnit: false, spoken: () => 'unknown' };
  const number = formatNumber(d);
  // A known sum of 0 with missing data: "at least 0 g" would read as zero, so it is worded as
  // incomplete. The lower bound stays in the engine's value for any calculation.
  if (d.kind === 'at-least' && d.value === 0) {
    return {
      prefix: '',
      number: INCOMPLETE,
      hasUnit: false,
      spoken: (_unit, noun = 'item') => `incomplete data, ${missingText(d.missing, noun)}`,
    };
  }
  if (d.kind === 'at-least') {
    return {
      prefix: 'at least',
      number,
      hasUnit: true,
      spoken: (unit, noun = 'item') =>
        `at least ${number} ${unit}${d.estimated ? ', estimated' : ''}, ${missingText(d.missing, noun)}`,
    };
  }
  return {
    prefix: d.estimated ? '≈' : '',
    number,
    hasUnit: true,
    spoken: (unit) => (d.estimated ? `about ${number} ${unit}, estimated` : `${number} ${unit}`),
  };
}

/** Shown instead of "at least 0" for a partial total whose known sum is 0. */
export const INCOMPLETE = 'Incomplete data';

/** Whether a value is a partial total whose known sum is 0 (shown as "Incomplete data"). */
export function isIncompleteZero(d: DisplayValue | null): boolean {
  return d?.kind === 'at-least' && d.value === 0;
}

/** "unknown for 1 food" / "unknown for 3 foods". */
export function missingText(count: number, noun = 'item'): string {
  return `unknown for ${count} ${noun}${count === 1 ? '' : 's'}`;
}

/** Plain one-line text for a value, e.g. "at least 86 g", "≈3 g", "unknown" or "—". */
export function valueText(d: DisplayValue | null, unit: string): string {
  const w = valueWords(d);
  if (!w.hasUnit) return w.number;
  const n = `${w.number} ${unit}`;
  return w.prefix === '≈' ? `≈${n}` : w.prefix ? `${w.prefix} ${n}` : n;
}

/**
 * Compact text for one nutrient part:
 * "25 g protein", "≈25 g protein", "at least 25 g protein (1 missing)", "protein unknown", "412 kcal",
 * "fiber: incomplete data (1 missing)".
 * The missing count keeps a partial value from reading as complete, even in a compact row.
 */
export function partText(p: NutrientPart): string {
  const label = p.label ? ` ${p.label}` : '';
  if (p.value === null) return `${p.label || p.unit} —`;
  if (p.value.kind === 'unknown') return `${p.label || p.unit} unknown`;
  if (isIncompleteZero(p.value)) return `${p.label || 'calories'}: incomplete data (${p.value.missing} missing)`;
  const text = `${valueText(p.value, p.unit)}${label}`;
  return p.value.kind === 'at-least' ? `${text} (${p.value.missing} missing)` : text;
}

/** Joins summary parts with " · ", leaving out calorie parts when calories are hidden. */
export function joinParts(parts: readonly SummaryPart[], showCalories: boolean): string {
  return parts
    .filter((p) => typeof p === 'string' || showCalories || p.nutrient !== 'energy')
    .map((p) => (typeof p === 'string' ? p : partText(p)))
    .join(' · ');
}
