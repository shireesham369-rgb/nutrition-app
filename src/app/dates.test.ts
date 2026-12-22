import { describe, expect, it } from 'vitest';
import { dateSpan, longDate, longDateWithYear } from './dates.ts';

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
