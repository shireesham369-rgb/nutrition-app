import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { NutrientRow } from './NutrientRow.tsx';
import { TodaysNutrition } from '../TodaysNutrition/TodaysNutrition.tsx';
import { atLeast, unknown, value } from '../shared/testing.ts';

afterEach(cleanup);

const row = (v: Parameters<typeof NutrientRow>[0]['value']) =>
  render(<NutrientRow name="Fiber" goalText="Target 30 g" goal={{ type: 'target', value: 30 }} value={v} unit="g" />).container;

describe('NutrientRow', () => {
  it('complete', () => {
    const c = row(value(18));
    expect(c.firstElementChild?.getAttribute('data-data')).toBe('complete');
    expect(c.textContent).toContain('18 g');
  });

  it('incomplete reads "at least" with the missing count and a hollow marker', () => {
    const c = row(atLeast(16, 1));
    expect(c.firstElementChild?.getAttribute('data-data')).toBe('incomplete');
    expect(c.textContent).toContain('at least16g');
    expect(c.textContent).toContain('Unknown for 1 food');
    expect(c.textContent).toContain('at least 16 g, unknown for 1 food');
  });

  it('a zero known part with missing data reads "Incomplete data", never 0', () => {
    const c = row(atLeast(0, 2));
    expect(c.firstElementChild?.getAttribute('data-data')).toBe('incomplete');
    expect(c.textContent).toContain('Incomplete data');
    expect(c.textContent).toContain('Unknown for 2 foods');
    expect(c.textContent).toContain('incomplete data, unknown for 2 foods');
    expect(c.textContent).not.toMatch(/at least|\b0 g/);
  });

  it('unknown is never zero and plots no marker', () => {
    const c = row(unknown());
    expect(c.textContent).toContain('unknown');
    expect(c.textContent).not.toMatch(/\b0\b/);
    expect(c.querySelector('circle')).toBeNull();
  });

  it('estimated is marked and spoken as estimated', () => {
    const c = row(value(12, true));
    expect(c.textContent).toContain('≈12');
    expect(c.textContent).toContain('about 12 g, estimated');
  });
});

describe('TodaysNutrition calorie visibility', () => {
  it('removes the calorie row and every calorie label when hidden', () => {
    const calories = { name: 'Calories', goalText: 'Target 2,400 kcal', goal: { type: 'target' as const, value: 2400 }, value: value(1420), unit: 'kcal' };
    const rows = [{ name: 'Protein', goalText: 'Target 140 g', goal: { type: 'target' as const, value: 140 }, value: value(86), unit: 'g' }];
    const shown = render(<TodaysNutrition calories={calories} rows={rows} />).container;
    expect(shown.textContent).toMatch(/kcal/);
    cleanup();
    const hidden = render(<TodaysNutrition calories={calories} rows={rows} showCalories={false} />).container;
    expect(hidden.textContent).not.toMatch(/kcal|calorie/i);
    expect(hidden.textContent).toContain('Protein');
  });
});
