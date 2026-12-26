// The demo day's numbers, as a check on what the layouts show: the day is added up from exact amounts, and
// only the numbers on screen are rounded, so meals can differ from the day by rounding alone.
import { expect, test } from 'vitest';
import { displayValue } from '../../nutrition/index.ts';
import { DAYS, totalOf } from './days.ts';

test.each(Object.entries(DAYS))('%s: the meals add up to the day exactly, before rounding', (_, day) => {
  const total = totalOf(day.meals.flatMap((m) => m.entries));
  if (!total) return;
  const meals = day.meals.flatMap((m) => totalOf(m.entries) ?? []);
  for (const key of ['energy', 'carbs', 'protein', 'fat'] as const) {
    const sum = meals.reduce((n, m) => n + (m[key].value ?? 0), 0);
    expect(total[key].value).toBeCloseTo(sum, 9);
    // Each number shown is at most half a unit out (one unit for partial totals, which round down).
    const shown = meals.reduce((n, m) => n + (displayValue(key, m[key]).value ?? 0), 0);
    expect(Math.abs(shown - displayValue(key, total[key]).value!)).toBeLessThanOrEqual((meals.length + 1) * (total[key].status === 'partial' ? 1 : 0.5));
  }
});

test('the populated day: 1,056 kcal by rounded meals is 1,055 kcal by exact amounts', () => {
  const meals = DAYS.populated.meals.flatMap((m) => totalOf(m.entries) ?? []);
  const day = totalOf(DAYS.populated.meals.flatMap((m) => m.entries))!;
  expect(meals.map((m) => displayValue('energy', m.energy).value)).toEqual([351, 525, 180]);
  expect(displayValue('energy', day.energy).value).toBe(1055);
});
