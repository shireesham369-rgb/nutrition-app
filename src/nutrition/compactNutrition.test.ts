// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { compactAmount, compactAmountProblem, compactNutrition, expandAmount, expandNutrition } from './compactNutrition.ts';
import { known, nutritionFromValues, sumAmounts, unknown, type NutrientAmount } from './nutrientValue.ts';
import { values } from './testing/fixtures.ts';

const partial = sumAmounts([known(5, true), unknown(), unknown()]);
const allMissing = sumAmounts([unknown(), unknown()]);

describe('compact nutrient values', () => {
  it('has one distinct stored form for each state, and reads back exactly the same amount', () => {
    const cases: [NutrientAmount, unknown][] = [
      [known(12.5), 12.5],
      [known(0), 0],
      [unknown(), null],
      [known(12.5, true), [12.5, 0, 1]],
      [known(0, true), [0, 0, 1]],
      [partial, [5, 2, 1]],
      [sumAmounts([known(0), unknown()]), [0, 1, 0]],
      [allMissing, [null, 2, 0]],
    ];
    for (const [amount, stored] of cases) {
      const compact = compactAmount(amount);
      expect(compact).toEqual(stored);
      expect(compactAmountProblem(compact)).toBeNull();
      expect(expandAmount(JSON.parse(JSON.stringify(compact)))).toEqual(amount);
    }
  });

  it('keeps a known zero and an unknown apart, and reads a value that was never recorded as unknown', () => {
    expect(expandAmount(0)).toMatchObject({ value: 0, status: 'complete' });
    expect(expandAmount(null)).toMatchObject({ value: null, status: 'unknown', missing: 1 });
    expect(expandAmount(undefined)).toMatchObject({ value: null, status: 'unknown', missing: 1 });
  });

  it('keeps full precision', () => {
    for (const v of [1 / 3, 0.1 + 0.2, 1e-12, 130 / 100]) expect(expandAmount(JSON.parse(JSON.stringify(compactAmount(known(v))))).value).toBe(v);
  });

  it('refuses an amount whose value and status disagree instead of picking one', () => {
    const bad = (a: Partial<NutrientAmount>) => () => compactAmount({ value: 1, status: 'complete', missing: 0, estimated: false, ...a });
    expect(bad({ value: 0, status: 'unknown', missing: 1 })).toThrow(/disagree/); // an unknown written as 0
    expect(bad({ value: null })).toThrow(/disagree/); // a known value lost
    expect(bad({ status: 'partial' })).toThrow(/disagree/);
    expect(bad({ value: -1 })).toThrow(/at least 0/);
    expect(bad({ value: NaN })).toThrow();
    expect(bad({ value: null, status: 'unknown', missing: 0 })).toThrow();
    expect(bad({ value: null, status: 'unknown', missing: 1, estimated: true })).toThrow();
    expect(bad({ missing: undefined })).toThrow();
    expect(bad({ estimated: undefined })).toThrow();
  });

  it('refuses stored forms that are damaged or not the one form of their state', () => {
    for (const v of [undefined, '5', -1, NaN, Infinity, {}, [], [1], [1, 1, 0, 0], [1, -1, 0], [1, 1.5, 0], [1, 1, true], [null, 1, 0], [null, 2, 1], [1, 0, 0], [-1, 1, 0]]) {
      expect(compactAmountProblem(v), JSON.stringify(v)).not.toBeNull();
    }
  });

  it('round-trips all 29 nutrients', () => {
    const n = nutritionFromValues(values({ energy: 130, addedSugar: 0, vitaminB12: 0, iron: 1.2 }), ['iron']);
    const c = compactNutrition(n);
    expect(c).toMatchObject({ energy: 130, addedSugar: 0, vitaminB12: 0, iron: [1.2, 0, 1], calcium: null });
    expect(expandNutrition(JSON.parse(JSON.stringify(c)))).toEqual(n);
  });
});
