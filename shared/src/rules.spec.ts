import { describe, expect, it } from 'vitest';
import { computeRuleKeys, formatRuleKey, reminderRuleSchema, type ReminderRule } from './rules.js';

const rule = (overrides: Partial<ReminderRule> = {}): ReminderRule => ({
  wasteType: 'paper',
  offsetDays: 1,
  time: '19:00',
  ...overrides,
});

describe('rule keys', () => {
  it('formats a key as time|offset|type', () => {
    expect(formatRuleKey(rule())).toBe('19:00|1|paper');
    expect(formatRuleKey(rule({ wasteType: 'household', offsetDays: 0, time: '07:05' }))).toBe('07:05|0|household');
  });

  it('computes sorted, de-duplicated keys', () => {
    const keys = computeRuleKeys([rule({ time: '20:00' }), rule(), rule(), rule({ offsetDays: 7 })]);
    expect(keys).toEqual(['19:00|1|paper', '19:00|7|paper', '20:00|1|paper']);
  });

  it('computes no keys for no rules', () => {
    expect(computeRuleKeys([])).toEqual([]);
  });
});

describe('reminder rule schema', () => {
  it('accepts every offset and the full time range', () => {
    for (const offsetDays of [0, 1, 2, 7])
      expect(reminderRuleSchema.safeParse(rule({ offsetDays: offsetDays as 0 })).success).toBe(true);
    for (const time of ['00:00', '07:30', '19:00', '23:59'])
      expect(reminderRuleSchema.safeParse(rule({ time })).success).toBe(true);
  });

  it('rejects offsets outside the allowed set', () => {
    for (const offsetDays of [3, -1, 14, 1.5, '1', null]) {
      expect(reminderRuleSchema.safeParse({ ...rule(), offsetDays }).success).toBe(false);
    }
  });

  it('rejects malformed times', () => {
    for (const time of ['24:00', '7:30', '19:60', '19:0', '1900', '19:00:00', '', ' 19:00']) {
      expect(reminderRuleSchema.safeParse({ ...rule(), time }).success).toBe(false);
    }
  });

  it('rejects unknown waste types and extra fields', () => {
    expect(reminderRuleSchema.safeParse({ ...rule(), wasteType: 'plastic' }).success).toBe(false);
    expect(reminderRuleSchema.safeParse({ ...rule(), extra: 1 }).success).toBe(false);
  });
});
