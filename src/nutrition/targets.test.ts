// @vitest-environment node
// Target evaluation, including the approved refinement for partial maximum and range targets.
import { describe, expect, it } from 'vitest';
import { known, sumAmounts, unknown, type NutrientAmount } from './nutrientValue.ts';
import { evaluateTarget, fractionOf, validateTarget, type Target } from './targets.ts';

const complete = (v: number) => known(v);
const partial = (v: number, missing = 1): NutrientAmount => sumAmounts([known(v), ...Array.from({ length: missing }, () => unknown())]);
const none = sumAmounts([unknown(), unknown()]);
const out = (total: NutrientAmount | null, t: Target) => evaluateTarget(total, t).outcome;

const min: Target = { type: 'minimum', min: 60 };
const max: Target = { type: 'maximum', max: 2000 };
const range: Target = { type: 'range', min: 25, max: 35 };

describe('evaluateTarget', () => {
  it('minimum: met or below with a complete total; a lower bound can meet it', () => {
    expect(out(complete(60), min)).toBe('met');
    expect(out(complete(59.9), min)).toBe('below');
    const r = evaluateTarget(partial(61), min);
    expect(r.outcome).toBe('met');
    expect(r.fromLowerBound).toBe(true);
    expect(out(partial(40), min)).toBe('undetermined'); // the missing items may reach it
  });

  it('maximum: within or above with a complete total', () => {
    expect(out(complete(2000), max)).toBe('within');
    expect(out(complete(2000.5), max)).toBe('above');
  });

  it('maximum, partial: a confirmed exceedance is "above"; otherwise undetermined', () => {
    const over = evaluateTarget(partial(2100, 2), max);
    expect(over.outcome).toBe('above');
    expect(over.fromLowerBound).toBe(true);
    expect(over.missing).toBe(2);
    expect(out(partial(1500), max)).toBe('undetermined'); // never "within" while data is missing
    expect(out(partial(2000), max)).toBe('undetermined');
  });

  it('range: below, within or above with a complete total', () => {
    expect(out(complete(20), range)).toBe('below');
    expect(out(complete(25), range)).toBe('within');
    expect(out(complete(35), range)).toBe('within');
    expect(out(complete(36), range)).toBe('above');
  });

  it('range, partial: only a confirmed exceedance is judged', () => {
    expect(out(partial(40), range)).toBe('above');
    expect(out(partial(30), range)).toBe('undetermined');
    expect(out(partial(10), range)).toBe('undetermined'); // never "below" while data is missing
  });

  it('unknown totals are undetermined; days with no entries have no bar', () => {
    for (const t of [min, max, range]) {
      expect(out(none, t)).toBe('undetermined');
      expect(out(null, t)).toBe('no-entries');
    }
    expect(out(complete(10), { type: 'none' })).toBe('no-target');
  });

  it('compares unrounded values, ignoring only floating-point noise', () => {
    expect(out(complete(59.6), min)).toBe('below'); // would display as 60, but is below 60
    expect(out(complete(0.1 + 0.2), { type: 'minimum', min: 0.3 })).toBe('met'); // 0.30000000000000004
    expect(out(complete(2000.001), max)).toBe('above');
    expect(out(complete(2000 * (1 + 1e-12)), max)).toBe('within'); // noise only
  });

  it('validates target values and ranges', () => {
    for (const bad of [
      { type: 'minimum', min: 0 },
      { type: 'minimum', min: -5 },
      { type: 'maximum', max: Number.NaN },
      { type: 'maximum', max: Number.POSITIVE_INFINITY },
      { type: 'maximum', max: 1e7 },
      { type: 'range', min: 35, max: 25 },
      { type: 'range', min: 30, max: 30 },
      { type: 'daily' },
    ]) {
      expect(() => validateTarget(bad as Target)).toThrow();
    }
    expect(validateTarget({ type: 'range', min: 0.5, max: 2.5 })).toBeTruthy(); // fractions allowed
  });

  it('gives the known fraction of a limit for drawing, using the lower bound when partial', () => {
    expect(fractionOf(complete(30), 60)).toBe(0.5);
    expect(fractionOf(partial(90), 60)).toBe(1.5);
    expect(fractionOf(none, 60)).toBeNull();
    expect(fractionOf(null, 60)).toBeNull();
  });
});
