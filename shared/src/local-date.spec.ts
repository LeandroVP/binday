import { describe, expect, it } from 'vitest';
import { addDays, compareLocalDates, daysBetween, isLocalDate, parseLocalDate } from './local-date.js';

describe('isLocalDate', () => {
  it('accepts real calendar dates', () => {
    for (const value of ['2026-12-31', '2027-01-01', '2028-02-29']) expect(isLocalDate(value)).toBe(true);
  });

  it('rejects impossible dates and wrong formats', () => {
    for (const value of [
      '2026-02-30',
      '2027-02-29',
      '2026-13-01',
      '2026-00-10',
      '2026-1-1',
      '26-01-01',
      '2026-01-01T00:00',
      '',
      null,
      20260101,
    ]) {
      expect(isLocalDate(value)).toBe(false);
    }
  });
});

describe('parseLocalDate', () => {
  it('returns valid input and throws on invalid input', () => {
    expect(parseLocalDate('2026-12-31')).toBe('2026-12-31');
    expect(() => parseLocalDate('2026-02-30')).toThrow(RangeError);
  });
});

describe('addDays', () => {
  it('crosses month and year boundaries', () => {
    expect(addDays(parseLocalDate('2026-12-31'), 1)).toBe('2027-01-01');
    expect(addDays(parseLocalDate('2027-01-01'), -1)).toBe('2026-12-31');
    expect(addDays(parseLocalDate('2026-12-28'), 7)).toBe('2027-01-04');
  });

  it('handles leap years', () => {
    expect(addDays(parseLocalDate('2028-02-28'), 1)).toBe('2028-02-29');
    expect(addDays(parseLocalDate('2027-02-28'), 1)).toBe('2027-03-01');
  });

  it('is not affected by daylight-saving days', () => {
    expect(addDays(parseLocalDate('2027-03-27'), 1)).toBe('2027-03-28');
    expect(addDays(parseLocalDate('2027-03-28'), 1)).toBe('2027-03-29');
    expect(addDays(parseLocalDate('2027-10-30'), 2)).toBe('2027-11-01');
  });
});

describe('compareLocalDates', () => {
  it('orders dates', () => {
    const [a, b] = [parseLocalDate('2026-12-31'), parseLocalDate('2027-01-01')];
    expect(compareLocalDates(a, b)).toBeLessThan(0);
    expect(compareLocalDates(b, a)).toBeGreaterThan(0);
    expect(compareLocalDates(a, a)).toBe(0);
  });
});

describe('daysBetween', () => {
  it('counts calendar days across months, years and daylight-saving changes', () => {
    expect(daysBetween(parseLocalDate('2026-12-14'), parseLocalDate('2026-12-31'))).toBe(17);
    expect(daysBetween(parseLocalDate('2026-12-31'), parseLocalDate('2027-01-01'))).toBe(1);
    expect(daysBetween(parseLocalDate('2027-03-27'), parseLocalDate('2027-03-29'))).toBe(2);
    expect(daysBetween(parseLocalDate('2028-02-28'), parseLocalDate('2028-03-01'))).toBe(2);
  });

  it('is negative when the second date is earlier and zero for the same date', () => {
    expect(daysBetween(parseLocalDate('2027-01-01'), parseLocalDate('2026-12-31'))).toBe(-1);
    expect(daysBetween(parseLocalDate('2027-01-01'), parseLocalDate('2027-01-01'))).toBe(0);
  });
});
