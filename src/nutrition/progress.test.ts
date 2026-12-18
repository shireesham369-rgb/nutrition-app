// @vitest-environment node
// Average logged intake (approved decision 4).
import { describe, expect, it } from 'vitest';
import { nutritionFromValues } from './nutrientValue.ts';
import { averageLoggedIntake } from './progress.ts';
import { dayTotals, type EntryNutrition } from './totals.ts';
import { expectAmount, values } from './testing/fixtures.ts';

const e = (date: string, v: Parameters<typeof values>[0], estimated: 'energy'[] = []): EntryNutrition => ({ date, meal: 'lunch', nutrition: nutritionFromValues(values(v), estimated) });
const range = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18'];

describe('averageLoggedIntake', () => {
  it('averages over logged days only; days with no entries are left out', () => {
    const avg = averageLoggedIntake(dayTotals([e('2026-12-14', { energy: 1800 }), e('2026-12-16', { energy: 2200 })], range))!;
    expect(avg.loggedDays).toBe(2);
    expectAmount(avg.nutrients.energy, { value: 2000, status: 'complete', missing: 0 });
  });

  it('keeps every logged day in the denominator, and gives a partial lower bound with the days missing data', () => {
    const days = dayTotals([
      e('2026-12-14', { energy: 1800, sodium: 2000 }),
      e('2026-12-15', { energy: 2100, sodium: null }), // sodium unknown that day
      e('2026-12-16', { energy: 1500, sodium: 1000 }),
    ], range);
    const avg = averageLoggedIntake(days)!;
    expect(avg.loggedDays).toBe(3);
    expectAmount(avg.nutrients.sodium, { value: 1000, status: 'partial', missing: 1 }); // (2000 + 1000) ÷ 3
    expectAmount(avg.nutrients.energy, { value: 1800, status: 'complete' });
  });

  it('counts a partial day as a day missing data', () => {
    const days = dayTotals([e('2026-12-14', { fiber: 10 }), e('2026-12-14', { fiber: null }), e('2026-12-15', { fiber: 20 })], range);
    expectAmount(averageLoggedIntake(days)!.nutrients.fiber, { value: 15, status: 'partial', missing: 1 });
  });

  it('is unknown when every logged day is unknown for the nutrient', () => {
    const avg = averageLoggedIntake(dayTotals([e('2026-12-14', { energy: 100 }), e('2026-12-15', { energy: 200 })], range))!;
    expectAmount(avg.nutrients.addedSugar, { value: null, status: 'unknown', missing: 2 });
  });

  it('keeps a genuine zero day as a known 0 in the average', () => {
    const avg = averageLoggedIntake(dayTotals([e('2026-12-14', { addedSugar: 0 }), e('2026-12-15', { addedSugar: 10 })], range))!;
    expectAmount(avg.nutrients.addedSugar, { value: 5, status: 'complete' });
  });

  it('returns nothing when no day has entries (never an average of 0)', () => {
    expect(averageLoggedIntake(dayTotals([], range))).toBeNull();
  });

  it('carries Estimated separately from missing data', () => {
    const avg = averageLoggedIntake(dayTotals([e('2026-12-14', { energy: 100 }, ['energy']), e('2026-12-15', { energy: 200 })], range))!;
    expectAmount(avg.nutrients.energy, { value: 150, status: 'complete', estimated: true });
  });
});
