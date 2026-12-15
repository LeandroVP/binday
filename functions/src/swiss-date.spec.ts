import { describe, expect, it } from 'vitest';
import { swissToday } from './swiss-date.js';

describe('swissToday', () => {
  it('uses Swiss time, not UTC, around midnight in winter (UTC+1)', () => {
    expect(swissToday(new Date('2026-12-31T22:59:59Z'))).toBe('2026-12-31');
    expect(swissToday(new Date('2026-12-31T23:00:00Z'))).toBe('2027-01-01');
  });

  it('uses Swiss time in summer (UTC+2)', () => {
    expect(swissToday(new Date('2027-06-30T21:59:59Z'))).toBe('2027-06-30');
    expect(swissToday(new Date('2027-06-30T22:00:00Z'))).toBe('2027-07-01');
  });

  it('follows the daylight-saving switches', () => {
    expect(swissToday(new Date('2027-03-27T23:00:00Z'))).toBe('2027-03-28'); // before the switch: UTC+1
    expect(swissToday(new Date('2027-10-30T22:00:00Z'))).toBe('2027-10-31'); // before the switch: UTC+2
  });
});
