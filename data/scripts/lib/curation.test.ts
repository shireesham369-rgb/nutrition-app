// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { SR_BABY_FOOD_CATEGORY, isFnddsBabyFood, keepPortion, srPortionLabel } from './curation.ts';

describe('curation rules', () => {
  it('removes SR baby foods and FNDDS baby foods, drinks, formulas and human milk only', () => {
    expect(SR_BABY_FOOD_CATEGORY).toBe('3');
    expect(isFnddsBabyFood('9002')).toBe(true);
    expect(isFnddsBabyFood('9602')).toBe(true);
    expect(isFnddsBabyFood('9802')).toBe(false); // protein and nutritional powders stay
    expect(isFnddsBabyFood('9999')).toBe(false);
    expect(isFnddsBabyFood('1002')).toBe(false);
  });

  it('drops meaningless portions and keeps household ones', () => {
    expect(keepPortion('1 cup', 240)).toBe(true);
    expect(keepPortion('Quantity not specified', 100)).toBe(false);
    expect(keepPortion('1 surface inch', 2)).toBe(false);
    expect(keepPortion('Guideline amount per fl oz of beverage', 30)).toBe(false);
    expect(keepPortion('1 slice', 0)).toBe(false);
    expect(keepPortion('', 10)).toBe(false);
  });

  it('labels SR portions from amount and modifier', () => {
    expect(srPortionLabel('1.0', 'cup', '')).toBe('1 cup');
    expect(srPortionLabel('0.5', 'cup, chopped', '')).toBe('0.5 cup, chopped');
    expect(srPortionLabel('', 'serving', '')).toBe('serving');
  });
});
