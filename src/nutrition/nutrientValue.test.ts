// @vitest-environment node
// Spec rule 4: complete, partial ("at least") and unknown sums.
import { describe, expect, it } from 'vitest';
import {
  fromStored,
  known,
  markEstimated,
  nutritionFromValues,
  scaleAmount,
  sumAmounts,
  sumNutrition,
  unknown,
} from './nutrientValue.ts';
import { expectAmount, expectClose, values } from './testing/fixtures.ts';

describe('sumAmounts (spec rule 4)', () => {
  it('adds known values into a complete total', () => {
    expectAmount(sumAmounts([known(100), known(20.5)]), { value: 120.5, status: 'complete', missing: 0 });
  });

  it('gives "at least" the known part, with a count of the items missing data', () => {
    expectAmount(sumAmounts([known(100), unknown(), known(50), unknown()]), { value: 150, status: 'partial', missing: 2 });
  });

  it('is unknown, never 0, when every item is unknown', () => {
    const s = sumAmounts([unknown(), unknown()]);
    expect(s.value).toBeNull();
    expect(s.status).toBe('unknown');
    expect(s.missing).toBe(2);
  });

  it('keeps a genuine 0 as a known value that is not missing', () => {
    expectAmount(sumAmounts([known(0), known(0)]), { value: 0, status: 'complete', missing: 0 });
    expectAmount(sumAmounts([known(0), unknown()]), { value: 0, status: 'partial', missing: 1 });
  });

  it('counts a partial item as one item missing data and carries its lower bound', () => {
    const inner = sumAmounts([known(10), unknown(), unknown()]); // at least 10, 2 missing
    expectAmount(sumAmounts([inner, known(5)]), { value: 15, status: 'partial', missing: 1 });
  });

  it('keeps Estimated separate from partial', () => {
    const s = sumAmounts([known(10, true), known(5)]);
    expect(s.status).toBe('complete');
    expect(s.estimated).toBe(true);
    const p = sumAmounts([known(10), unknown()]);
    expect(p.status).toBe('partial');
    expect(p.estimated).toBe(false);
  });

  it('ignores the Estimated flag of an unknown item (it contributes nothing)', () => {
    expect(sumAmounts([known(1), markEstimated(unknown())]).estimated).toBe(false);
  });

  it('refuses an empty sum: no entries is not 0', () => {
    expect(() => sumAmounts([])).toThrow(/at least one item/);
  });

  it('stays accurate over long sums (a year of entries)', () => {
    const items = Array.from({ length: 365 * 20 }, () => known(0.1));
    expectClose(sumAmounts(items).value, 730, 1e-12);
  });
});

describe('scaling and stored values', () => {
  it('scales known values and leaves unknown unknown', () => {
    expectAmount(scaleAmount(known(299), 0.8), { value: 239.2, status: 'complete' });
    expect(scaleAmount(unknown(), 3).value).toBeNull();
  });

  it('rejects invalid factors and values instead of producing NaN or Infinity', () => {
    expect(() => scaleAmount(known(1), Number.NaN)).toThrow();
    expect(() => scaleAmount(known(1), Number.POSITIVE_INFINITY)).toThrow();
    expect(() => scaleAmount(known(1), -1)).toThrow();
    expect(() => known(Number.NaN)).toThrow();
    expect(() => known(-0.1)).toThrow();
    expect(() => scaleAmount(known(Number.MAX_VALUE), 10)).toThrow(/finite/); // overflow
  });

  it('reads null as unknown and 0 as zero', () => {
    expect(fromStored(null).status).toBe('unknown');
    expectAmount(fromStored(0), { value: 0, status: 'complete' });
  });

  it('builds all eight nutrients from a stored array, with estimated keys', () => {
    const n = nutritionFromValues(values({ energy: 51, addedSugar: 6.3 }), ['addedSugar']);
    expectAmount(n.energy, { value: 51, status: 'complete', estimated: false });
    expectAmount(n.addedSugar, { value: 6.3, status: 'complete', estimated: true });
    expect(n.sodium.status).toBe('unknown');
    expect(() => nutritionFromValues([1, 2, 3])).toThrow(/8 values/);
  });

  it('sums every nutrient independently', () => {
    const a = nutritionFromValues(values({ energy: 100, fiber: 2 }));
    const b = nutritionFromValues(values({ energy: 50 }));
    const s = sumNutrition([a, b]);
    expectAmount(s.energy, { value: 150, status: 'complete' });
    expectAmount(s.fiber, { value: 2, status: 'partial', missing: 1 });
    expectAmount(s.sodium, { value: null, status: 'unknown', missing: 2 });
  });
});
