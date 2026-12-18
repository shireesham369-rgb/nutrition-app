// Approved curation rules (technical plan, "Curation rules for the build script").

/** SR Legacy food category "Baby Foods". */
export const SR_BABY_FOOD_CATEGORY = '3';

/**
 * FNDDS WWEIA categories for baby foods, baby drinks, infant formulas and human milk
 * (9002 to 9602). 9802 (protein and nutritional powders) and 9999 are kept.
 */
export function isFnddsBabyFood(wweiaCategory: string): boolean {
  const n = Number(wweiaCategory);
  return n >= 9002 && n <= 9602;
}

const MEANINGLESS_PORTIONS = [/quantity not specified/i, /surface inch/i, /guideline amount/i];

/** Household portions are kept unless meaningless or without a positive gram weight. */
export function keepPortion(label: string, grams: number): boolean {
  return label.trim() !== '' && Number.isFinite(grams) && grams > 0 && !MEANINGLESS_PORTIONS.some((re) => re.test(label));
}

/** SR Legacy stores the measure in `modifier` (its measure unit is always "undetermined"). */
export function srPortionLabel(amount: string, modifier: string, description: string): string {
  const measure = [modifier, description].filter((s) => s.trim() !== '').join(' ');
  const qty = amount.trim() === '' ? '' : String(Number(amount));
  return [qty, measure].filter(Boolean).join(' ').trim();
}
