import { describe, expect, it } from 'vitest';
import { parseLocalDate } from './local-date.js';
import {
  dstTransitions,
  swissInstantAt,
  swissOffsetMinutes,
  swissWallClock,
  wallClockMinutesDue,
} from './swiss-time.js';

const utc = (iso: string) => Date.parse(iso);
const at = (date: string, time: string) => swissInstantAt(parseLocalDate(date), time);

describe('daylight-saving transitions', () => {
  it('are the last Sundays of March and October at 01:00 UTC', () => {
    const dates = (year: number) => {
      const { start, end } = dstTransitions(year);
      return [new Date(start).toISOString(), new Date(end).toISOString()];
    };
    expect(dates(2026)).toEqual(['2026-03-29T01:00:00.000Z', '2026-10-25T01:00:00.000Z']);
    expect(dates(2027)).toEqual(['2027-03-28T01:00:00.000Z', '2027-10-31T01:00:00.000Z']);
    expect(dates(2028)).toEqual(['2028-03-26T01:00:00.000Z', '2028-10-29T01:00:00.000Z']);
  });

  it('switch the offset exactly at the transition', () => {
    expect(swissOffsetMinutes(utc('2027-03-28T00:59:59Z'))).toBe(60);
    expect(swissOffsetMinutes(utc('2027-03-28T01:00:00Z'))).toBe(120);
    expect(swissOffsetMinutes(utc('2027-10-31T00:59:59Z'))).toBe(120);
    expect(swissOffsetMinutes(utc('2027-10-31T01:00:00Z'))).toBe(60);
  });
});

describe('swissWallClock', () => {
  it('shows winter and summer time and crosses midnight and New Year', () => {
    expect(swissWallClock(utc('2026-12-14T18:00:00Z'))).toEqual({ date: '2026-12-14', time: '19:00' });
    expect(swissWallClock(utc('2027-07-01T05:00:00Z'))).toEqual({ date: '2027-07-01', time: '07:00' });
    expect(swissWallClock(utc('2026-12-31T23:00:00Z'))).toEqual({ date: '2027-01-01', time: '00:00' });
    expect(swissWallClock(utc('2027-06-30T22:30:45Z'))).toEqual({ date: '2027-07-01', time: '00:30' });
  });
});

describe('wallClockMinutesDue', () => {
  it('is the current minute on an ordinary day', () => {
    expect(wallClockMinutesDue(utc('2026-12-14T18:00:30Z'))).toEqual([{ date: '2026-12-14', time: '19:00' }]);
  });

  it('handles the minute before and after the spring switch', () => {
    expect(wallClockMinutesDue(utc('2027-03-28T00:59:00Z'))).toEqual([{ date: '2027-03-28', time: '01:59' }]);
    expect(wallClockMinutesDue(utc('2027-03-28T01:01:00Z'))).toEqual([{ date: '2027-03-28', time: '03:01' }]);
  });

  it('adds the skipped hour 02:00-02:59 at 03:00 on the spring-forward day, once', () => {
    const due = wallClockMinutesDue(utc('2027-03-28T01:00:20Z'));
    expect(due).toHaveLength(61);
    expect(due[0]).toEqual({ date: '2027-03-28', time: '03:00' });
    expect(due.slice(1).map((minute) => minute.time)).toEqual(
      Array.from({ length: 60 }, (_v, i) => `02:${String(i).padStart(2, '0')}`),
    );
    expect(wallClockMinutesDue(utc('2027-03-28T01:00:00Z'))).toHaveLength(61);
    expect(wallClockMinutesDue(utc('2027-03-28T01:01:00Z'))).toHaveLength(1);
  });

  it('counts 02:00-02:59 only the first time on the fall-back day', () => {
    expect(wallClockMinutesDue(utc('2027-10-31T00:30:00Z'))).toEqual([{ date: '2027-10-31', time: '02:30' }]); // CEST
    expect(wallClockMinutesDue(utc('2027-10-31T01:00:00Z'))).toEqual([]); // 02:00 again (CET)
    expect(wallClockMinutesDue(utc('2027-10-31T01:30:00Z'))).toEqual([]);
    expect(wallClockMinutesDue(utc('2027-10-31T01:59:00Z'))).toEqual([]);
    expect(wallClockMinutesDue(utc('2027-10-31T02:00:00Z'))).toEqual([{ date: '2027-10-31', time: '03:00' }]);
  });

  it('covers every wall-clock minute of the fall-back day exactly once', () => {
    const seen: string[] = [];
    for (let instant = utc('2027-10-30T22:00:00Z'); instant < utc('2027-10-31T23:00:00Z'); instant += 60_000) {
      for (const minute of wallClockMinutesDue(instant)) if (minute.date === '2027-10-31') seen.push(minute.time);
    }
    expect(seen).toHaveLength(24 * 60);
    expect(new Set(seen).size).toBe(24 * 60);
  });

  it('covers every wall-clock minute of the spring-forward day exactly once', () => {
    const seen: string[] = [];
    for (let instant = utc('2027-03-27T22:00:00Z'); instant < utc('2027-03-28T22:00:00Z'); instant += 60_000) {
      for (const minute of wallClockMinutesDue(instant)) if (minute.date === '2027-03-28') seen.push(minute.time);
    }
    expect(seen).toHaveLength(24 * 60);
    expect(new Set(seen).size).toBe(24 * 60);
  });
});

describe('swissInstantAt', () => {
  it('converts wall-clock times in winter and summer', () => {
    expect(new Date(at('2026-12-16', '12:00')).toISOString()).toBe('2026-12-16T11:00:00.000Z');
    expect(new Date(at('2027-07-14', '12:00')).toISOString()).toBe('2027-07-14T10:00:00.000Z');
  });

  it('follows the switch days', () => {
    expect(new Date(at('2027-03-28', '12:00')).toISOString()).toBe('2027-03-28T10:00:00.000Z');
    expect(new Date(at('2027-10-31', '12:00')).toISOString()).toBe('2027-10-31T11:00:00.000Z');
  });

  it('uses the first occurrence of a repeated time and the switch moment for a skipped time', () => {
    expect(new Date(at('2027-10-31', '02:30')).toISOString()).toBe('2027-10-31T00:30:00.000Z');
    expect(new Date(at('2027-03-28', '02:30')).toISOString()).toBe('2027-03-28T01:00:00.000Z');
  });

  it('is the inverse of swissWallClock for ordinary times', () => {
    for (const [date, time] of [
      ['2026-12-31', '23:59'],
      ['2027-01-01', '00:00'],
      ['2027-06-15', '07:05'],
      ['2027-11-01', '19:00'],
    ] as const) {
      expect(swissWallClock(at(date, time))).toEqual({ date, time });
    }
  });
});
