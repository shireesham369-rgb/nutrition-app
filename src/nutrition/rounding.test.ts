// @vitest-environment node
// Spec rule 6 and approved decision 1: display rounding only; partial values round down.
import { describe, expect, it } from 'vitest';
import type { NutrientKey } from './foodRecord.ts';
import { known, sumAmounts, unknown } from './nutrientValue.ts';
import { displayValue, formatDisplay } from './rounding.ts';

const show = (key: NutrientKey, v: number) => {
  const d = displayValue(key, known(v));
  return d.value!.toFixed(d.decimals);
};
const atLeast = (key: NutrientKey, v: number) => {
  const d = displayValue(key, sumAmounts([known(v), unknown()]));
  expect(d.kind).toBe('at-least');
  return d.value!.toFixed(d.decimals);
};

describe('display rounding', () => {
  it.each([
    ['energy', 64.993, '65'],
    ['energy', 2.5, '3'],
    ['energy', 0.4, '0'],
    ['protein', 7.5, '8'],
    ['carbs', 46.49, '46'],
    ['fat', 0.5, '1'],
    ['sodium', 24.894, '25'],
    ['sodium', 389.5, '390'],
    ['fiber', 9.7, '9.7'],
    ['fiber', 0.15, '0.2'], // 0.15 × 10 is 1.4999999999999998 in binary; still rounds up
    ['fiber', 9.94, '9.9'],
    ['fiber', 9.96, '10'], // rounds to 10.0, shown whole
    ['fiber', 10, '10'],
    ['fiber', 12.5, '13'],
    ['sugar', 7.984, '8.0'],
    ['sugar', 10.543, '11'],
    ['addedSugar', 6.3, '6.3'],
    ['addedSugar', 15.12, '15'],
    ['addedSugar', 0, '0.0'],
    // V2 nutrients
    ['saturatedFat', 9.96, '10'],
    ['iron', 2.71, '2.7'],
    ['vitaminB12', 0.45, '0.5'],
    ['thiamin', 0.078, '0.08'],
    ['thiamin', 0.996, '1.0'], // rounds to 1.00, shown with one decimal
    ['thiamin', 1.24, '1.2'],
    ['omega3', 0.3, '0.30'],
    ['copper', 14.6, '15'],
    ['calcium', 113.4, '113'],
  ] as [NutrientKey, number, string][])('%s %d shows as %s', (key, v, text) => {
    expect(show(key, v)).toBe(text);
  });

  it.each([
    ['energy', 41.99, '41'],
    ['energy', 41.32625, '41'],
    ['sodium', 389.9, '389'],
    ['fiber', 9.99, '9.9'],
    ['fiber', 0.19, '0.1'],
    ['sugar', 10.543, '10'],
    ['addedSugar', 0, '0.0'],
    ['fat', 0.3, '0'], // a genuine lower bound under 1 g shows as "at least 0"
  ] as [NutrientKey, number, string][])('partial %s %d shows as "at least %s" (rounded down)', (key, v, text) => {
    expect(atLeast(key, v)).toBe(text);
  });

  it('rounds a partial value down even when floating-point noise sits just under the step', () => {
    expect(atLeast('fiber', 0.1 + 0.2)).toBe('0.3'); // 0.30000000000000004
    expect(atLeast('fiber', 0.7 * 3)).toBe('2.1'); // 2.0999999999999996
  });

  it('shows unknown with no number at all, never 0', () => {
    const d = displayValue('energy', unknown());
    expect(d.kind).toBe('unknown');
    expect(d.value).toBeNull();
    expect(formatDisplay('energy', unknown(), 'kcal')).toBe('unknown');
  });

  it('formats for reports', () => {
    expect(formatDisplay('energy', known(64.993, true), 'kcal')).toBe('65 kcal');
    expect(formatDisplay('sugar', sumAmounts([known(7.95), unknown(), unknown()]), 'g')).toBe('at least 7.9 g (2 missing)');
  });

  it('carries the missing count and the Estimated flag through', () => {
    const d = displayValue('energy', sumAmounts([known(10, true), unknown()]));
    expect(d.missing).toBe(1);
    expect(d.estimated).toBe(true);
  });
});
