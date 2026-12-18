// @vitest-environment node
// Spec rule 7: local calendar dates, no future dates, with time-zone and daylight-saving boundaries.
import { afterEach, describe, expect, it } from 'vitest';
import { addDays, assertLoggableDate, isFutureDate, isValidDateKey, localDateKey } from './dates.ts';

const originalTz = process.env.TZ;
afterEach(() => {
  process.env.TZ = originalTz;
});
const inZone = <T>(tz: string, fn: () => T): T => {
  process.env.TZ = tz; // Node applies a changed TZ immediately
  return fn();
};

describe('local date keys', () => {
  it('uses the device’s local date, not the UTC date', () => {
    const moment = new Date('2026-12-19T04:30:00Z'); // 23:30 on 18 Dec in New York
    expect(inZone('America/New_York', () => localDateKey(moment))).toBe('2026-12-18');
    expect(inZone('UTC', () => localDateKey(moment))).toBe('2026-12-19');
    expect(inZone('Asia/Kolkata', () => localDateKey(new Date('2026-12-18T18:45:00Z')))).toBe('2026-12-19'); // 00:15 IST
    expect(inZone('Pacific/Kiritimati', () => localDateKey(new Date('2026-12-18T10:30:00Z')))).toBe('2026-12-19'); // UTC+14
    expect(inZone('Pacific/Pago_Pago', () => localDateKey(new Date('2026-12-19T10:30:00Z')))).toBe('2026-12-18'); // UTC-11
  });

  it('keeps the right date across daylight-saving changes', () => {
    inZone('America/New_York', () => {
      // Spring forward: 8 Mar 2026, 02:00 → 03:00. Fall back: 1 Nov 2026, 02:00 → 01:00.
      expect(localDateKey(new Date('2026-03-08T06:59:00Z'))).toBe('2026-03-08'); // 01:59 EST
      expect(localDateKey(new Date('2026-03-08T07:00:00Z'))).toBe('2026-03-08'); // 03:00 EDT
      expect(localDateKey(new Date('2026-03-09T03:59:00Z'))).toBe('2026-03-08'); // 23:59 EDT
      expect(localDateKey(new Date('2026-11-01T05:30:00Z'))).toBe('2026-11-01'); // 01:30 EDT
      expect(localDateKey(new Date('2026-11-01T06:30:00Z'))).toBe('2026-11-01'); // 01:30 EST (repeated hour)
      expect(localDateKey(new Date('2026-11-02T04:59:00Z'))).toBe('2026-11-01'); // 23:59 EST
    });
    inZone('Europe/London', () => {
      expect(localDateKey(new Date('2026-03-29T00:30:00Z'))).toBe('2026-03-29');
      expect(localDateKey(new Date('2026-10-25T23:30:00Z'))).toBe('2026-10-25');
    });
  });

  it('adds calendar days without daylight-saving drift', () => {
    inZone('America/New_York', () => {
      expect(addDays('2026-03-07', 1)).toBe('2026-03-08');
      expect(addDays('2026-03-08', 1)).toBe('2026-03-09');
      expect(addDays('2026-11-01', 1)).toBe('2026-11-02');
    });
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(() => addDays('2026-03-01', 0.5)).toThrow();
  });

  it('validates date keys as real calendar dates', () => {
    expect(isValidDateKey('2026-12-18')).toBe(true);
    expect(isValidDateKey('2028-02-29')).toBe(true);
    for (const bad of ['2026-02-29', '2026-13-01', '2026-00-10', '2026-12-32', '2026-1-5', '18-12-2026', '', null, 20261218]) {
      expect(isValidDateKey(bad)).toBe(false);
    }
  });
});

describe('no future dates', () => {
  it('allows today and past dates, blocks tomorrow, in the device’s time zone', () => {
    const now = new Date('2026-12-19T04:30:00Z'); // 18 Dec, 23:30 in New York
    inZone('America/New_York', () => {
      expect(isFutureDate('2026-12-18', now)).toBe(false);
      expect(isFutureDate('2025-01-01', now)).toBe(false);
      expect(isFutureDate('2026-12-19', now)).toBe(true);
      expect(assertLoggableDate('2026-12-18', now)).toBe('2026-12-18');
      expect(() => assertLoggableDate('2026-12-19', now)).toThrow(/future/);
    });
    inZone('UTC', () => expect(isFutureDate('2026-12-19', now)).toBe(false)); // already 19 Dec in UTC
  });

  it('keeps a stored date as logged, whatever the zone later', () => {
    // An entry logged at 23:30 in New York is stored as 2026-12-18. Reading it in another zone
    // does not move it, because the key is never re-derived from a timestamp.
    const stored = inZone('America/New_York', () => localDateKey(new Date('2026-12-19T04:30:00Z')));
    expect(inZone('Asia/Kolkata', () => stored)).toBe('2026-12-18');
  });

  it('rejects malformed dates', () => {
    expect(() => isFutureDate('2026-02-30', new Date())).toThrow(/date/);
    expect(() => localDateKey(new Date('nope'))).toThrow();
  });
});
