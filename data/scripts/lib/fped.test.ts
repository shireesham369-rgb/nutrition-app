// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { CONFLICT_TOLERANCE_G, GRAMS_PER_TSP_EQ, checkAddedSugar, parseFpedRows, tspEqToGrams } from './fped.ts';

describe('FPED added sugar', () => {
  it('converts teaspoon equivalents to grams at 4.2 g per teaspoon (FPED documentation, section 36)', () => {
    expect(GRAMS_PER_TSP_EQ).toBe(4.2);
    expect(tspEqToGrams(1)).toBe(4.2);
    expect(tspEqToGrams(1.5)).toBe(6.3);
    expect(tspEqToGrams(0)).toBe(0);
  });

  it('reads the sheet by column name and keeps genuine zeros', () => {
    const rows = [
      ['FOODCODE', 'DESCRIPTION', 'ADD_SUGARS (tsp. eq.)'],
      [11111000, 'Milk, whole', 0],
      [92306800, 'Tea, hot, with milk', 1.5],
    ];
    const map = parseFpedRows(rows);
    expect(map.get('11111000')).toBe(0);
    expect(map.get('92306800')).toBe(1.5);
  });

  it('rejects a missing column, negative value or duplicate food code', () => {
    expect(() => parseFpedRows([['FOODCODE', 'SUGARS']])).toThrow(/expected columns/);
    expect(() => parseFpedRows([['FOODCODE', 'ADD_SUGARS (tsp. eq.)'], [1, -1]])).toThrow(/invalid/);
    expect(() => parseFpedRows([['FOODCODE', 'ADD_SUGARS (tsp. eq.)'], [1, 1], [1, 2]])).toThrow(/duplicate/);
  });

  it('withholds added sugar materially above total sugar, and accepts rounding within the tolerance', () => {
    expect(checkAddedSugar(5, 5 + CONFLICT_TOLERANCE_G)).toEqual({ status: 'ok', grams: 5 });
    expect(checkAddedSugar(5.5, 5)).toEqual({ status: 'ok', grams: 5.5 });
    expect(checkAddedSugar(6, 5).status).toBe('conflict');
    expect(checkAddedSugar(6, null)).toEqual({ status: 'ok', grams: 6 });
  });
});
