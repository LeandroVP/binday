import { z } from 'zod';
import { WASTE_TYPES } from './waste-types.js';

/** Days before the pickup at which a reminder can fire (US-3 AC1: same day, 1 day, 2 days, 1 week). */
export const REMINDER_OFFSETS = [0, 1, 2, 7] as const;

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export const reminderRuleSchema = z.strictObject({
  wasteType: z.enum(WASTE_TYPES),
  offsetDays: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(7)]),
  /** Swiss wall-clock time, `HH:MM`. */
  time: z.string().regex(TIME_PATTERN),
});

export type ReminderRule = z.infer<typeof reminderRuleSchema>;

/** `"19:00|1|paper"`: the key the dispatcher queries with `array-contains-any` (ADR-0007). */
export function formatRuleKey(rule: ReminderRule): string {
  return `${rule.time}|${rule.offsetDays}|${rule.wasteType}`;
}

/** Sorted, de-duplicated rule keys of a set of rules. */
export function computeRuleKeys(rules: readonly ReminderRule[]): string[] {
  return [...new Set(rules.map(formatRuleKey))].sort();
}
