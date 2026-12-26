import { describe, expect, it } from 'vitest';
import type { DisplayValue } from '../../nutrition/index.ts';
import { remaining } from './goalText.ts';

const complete = (value: number): DisplayValue => ({ kind: 'value', value, decimals: 0, estimated: false, missing: 0 }) as DisplayValue;
const atLeast = (value: number): DisplayValue => ({ kind: 'at-least', value, decimals: 0, estimated: false, missing: 1 }) as DisplayValue;
const unknown = { kind: 'unknown', value: null, decimals: 0, estimated: false, missing: 2 } as DisplayValue;
const target = { type: 'target', value: 2000 } as const;
const range = { type: 'range', min: 1800, max: 2200 } as const;

describe('what remains of a calorie goal', () => {
  it('counts from zero when nothing is logged', () => {
    expect(remaining(null, target)).toEqual({ label: 'Remaining', prefix: '', number: '2,000', unit: 'kcal' });
  });
  it('never calculates from an unknown total', () => {
    expect(remaining(unknown, target).number).toBe('Unknown');
  });
  it('is an upper bound while some foods are unknown', () => {
    expect(remaining(atLeast(1200), target)).toMatchObject({ prefix: 'up to', number: '800' });
    expect(remaining(atLeast(2100), target)).toMatchObject({ label: 'Above target', prefix: 'at least', number: '100' });
    // A partial total inside a range is not confirmed to be in range.
    expect(remaining(atLeast(1900), range)).toMatchObject({ label: 'Remaining', prefix: 'up to', number: '300' });
  });
  it('follows a range from below, inside and above', () => {
    expect(remaining(complete(1500), range)).toMatchObject({ label: 'To reach range', number: '300' });
    expect(remaining(complete(1900), range)).toMatchObject({ label: 'In range', number: '300', unit: 'kcal left' });
    expect(remaining(complete(2300), range)).toMatchObject({ label: 'Above range', number: '100' });
  });
  it('says when a target is reached exactly', () => {
    expect(remaining(complete(2000), target)).toMatchObject({ label: 'Target reached', number: '0' });
  });
});
