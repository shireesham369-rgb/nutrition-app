// @vitest-environment node
// Meal and day totals: full precision, missing-data counts, and "No entries" distinct from 0.
import { describe, expect, it } from 'vitest';
import { known, nutritionFrom, nutritionFromValues, unknown } from './nutrientValue.ts';
import { displayValue } from './rounding.ts';
import { dayTotal, dayTotals, mealTotal, type EntryNutrition } from './totals.ts';
import { expectAmount, values } from './testing/fixtures.ts';

const entry = (date: string, meal: string, v: Parameters<typeof values>[0], estimated: ('energy' | 'addedSugar')[] = []): EntryNutrition => ({
  date,
  meal,
  nutrition: nutritionFromValues(values(v), estimated),
});

describe('meal and day totals', () => {
  const entries = [
    entry('2026-12-18', 'breakfast', { energy: 300, protein: 10 }),
    entry('2026-12-18', 'breakfast', { energy: 65, protein: null }, ['energy']),
    entry('2026-12-18', 'lunch', { energy: 500, protein: 20 }),
    entry('2026-12-17', 'lunch', { energy: 700, protein: 30 }),
  ];

  it('sums a meal on one date', () => {
    const t = mealTotal(entries, '2026-12-18', 'breakfast');
    expect(t.entryCount).toBe(2);
    expectAmount(t.nutrition!.energy, { value: 365, status: 'complete', estimated: true });
    expectAmount(t.nutrition!.protein, { value: 10, status: 'partial', missing: 1 });
  });

  it('sums a day from all its entries, counting each entry missing data once', () => {
    const t = dayTotal(entries, '2026-12-18');
    expect(t.state).toBe('logged');
    expect(t.entryCount).toBe(3);
    expectAmount(t.nutrition!.energy, { value: 865, status: 'complete' });
    expectAmount(t.nutrition!.protein, { value: 30, status: 'partial', missing: 1 });
  });

  it('distinguishes No entries, a genuine zero, partial and unknown', () => {
    const empty = dayTotal(entries, '2026-12-01');
    expect(empty.state).toBe('no-entries');
    expect(empty.nutrition).toBeNull();
    const zero = dayTotal([entry('2026-12-02', 'snack', { energy: 0, sodium: 0 })], '2026-12-02');
    expectAmount(zero.nutrition!.energy, { value: 0, status: 'complete', missing: 0 });
    expect(zero.nutrition!.protein.status).toBe('unknown');
    expect(zero.nutrition!.protein.value).toBeNull();
  });

  it('lists every date asked for, including days with no entries', () => {
    expect(dayTotals(entries, ['2026-12-16', '2026-12-17', '2026-12-18']).map((d) => d.state)).toEqual(['no-entries', 'logged', 'logged']);
  });

  it('sums the day from full precision, so rounded meal totals can add up differently', () => {
    // Three meals of 0.4 g fat: each rounds to 0 g, but the day is 1.2 g, shown as 1 g. Rounding
    // differences can accumulate across meals (up to half a display step per meal), so screens must
    // show the day total from the engine, never the sum of rounded meals.
    const meals = ['breakfast', 'lunch', 'dinner'].map((m) => entry('2026-12-18', m, { fat: 0.4 }));
    const roundedMeals = ['breakfast', 'lunch', 'dinner'].map((m) => displayValue('fat', mealTotal(meals, '2026-12-18', m).nutrition!.fat).value!);
    expect(roundedMeals).toEqual([0, 0, 0]);
    expect(displayValue('fat', dayTotal(meals, '2026-12-18').nutrition!.fat).value).toBe(1);
  });

  it('rejects dates that are not calendar dates', () => {
    expect(() => dayTotal(entries, '2026-13-01')).toThrow(/date/);
    expect(() => mealTotal(entries, '18/12/2026', 'lunch')).toThrow(/date/);
  });

  it('keeps an all-unknown nutrient unknown across a day', () => {
    const n = nutritionFrom((k) => (k === 'energy' ? known(1) : unknown()));
    const t = dayTotal([{ date: '2026-12-18', meal: 'a', nutrition: n }, { date: '2026-12-18', meal: 'b', nutrition: n }], '2026-12-18');
    expectAmount(t.nutrition!.sodium, { value: null, status: 'unknown', missing: 2 });
  });
});
