import { describe, expect, it } from 'vitest';
import { addMonths, dateSpan, monthBounds, monthLabel, longDate, longDateWithYear } from './dates.ts';

describe('longDateWithYear (restore confirmation)', () => {
  it('adds the year to the usual long date, and leaves longDate unchanged', () => {
    expect(longDateWithYear('2026-12-18')).toBe('Fri, 18 December 2026');
    expect(longDateWithYear('2021-12-20')).toBe('Mon, 20 December 2021');
    expect(longDate('2026-12-18')).toBe('Fri, 18 December');
  });

  it('keeps years before 100 and leap days correct', () => {
    expect(longDateWithYear('2024-02-29')).toBe('Thu, 29 February 2024');
    expect(longDateWithYear('0099-01-01')).toMatch(/1 January 99$/);
  });
});

describe('dateSpan (update summary and restore confirmation)', () => {
  it('names both ends, and a single day once', () => {
    expect(dateSpan('2026-11-28', '2026-12-01')).toBe('Sat, 28 November 2026 to Tue, 1 December 2026');
    expect(dateSpan('2026-12-18', '2026-12-18')).toBe('Fri, 18 December 2026');
  });
});

describe('month steps (Progress arrows)', () => {
  it('goes one month at a time from any day, also from the 31st, across years and leap years', () => {
    expect(addMonths('2026-12-31', -1)).toBe('2026-11-30');
    expect(addMonths('2027-03-31', -1)).toBe('2027-02-28');
    expect(addMonths('2024-03-31', -1)).toBe('2024-02-29');
    expect(addMonths('2027-01-15', -1)).toBe('2026-12-15');
    expect(addMonths('2026-12-31', 1)).toBe('2027-01-31');
    for (const start of ['2026-12-31', '2024-02-29', '2027-01-01']) {
      const [y, m] = start.split('-').map(Number);
      let key = start;
      for (let i = 1; i <= 60; i++) {
        key = addMonths(key, -1);
        expect(key.slice(0, 7)).toBe(new Date(Date.UTC(y, m - 1 - i, 1)).toISOString().slice(0, 7));
      }
      for (let i = 0; i < 60; i++) key = addMonths(key, 1);
      expect(monthLabel(key)).toBe(monthLabel(start));
    }
    expect(monthBounds('2024-02-10')).toEqual({ from: '2024-02-01', to: '2024-02-29' });
  });
});
