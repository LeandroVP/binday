import { z } from 'zod';
import { isLocalDate } from './local-date.js';
import { reminderRuleSchema } from './rules.js';
import { WASTE_TYPES } from './waste-types.js';

export const LANGUAGES = ['de', 'en'] as const;
export type Language = (typeof LANGUAGES)[number];

/** Providers the backend serves. Adding a city adds its id here (ADR-0005). */
export const PROVIDER_IDS = ['basel'] as const;
export type ProviderId = (typeof PROVIDER_IDS)[number];

export const MAX_RULES_PER_TYPE = 10;

/** Zone keys are short upper-case codes such as "B" or "GUF". Used in document IDs, so kept strict. */
export const zoneKeySchema = z.string().regex(/^[A-Z0-9]{1,8}$/);

const localDateSchema = z.string().refine(isLocalDate, 'not a calendar date');

/** Body of `PUT /v1/installation` (ADR-0008). Unknown fields are rejected. */
export const installationInputSchema = z
  .strictObject({
    /** FCM registration token: URL-safe characters only. */
    fcmToken: z.string().regex(/^[A-Za-z0-9_:-]{20,4096}$/),
    providerId: z.enum(PROVIDER_IDS),
    zone: zoneKeySchema,
    wasteTypes: z.array(z.enum(WASTE_TYPES)).min(1).max(WASTE_TYPES.length),
    rules: z.array(reminderRuleSchema).max(MAX_RULES_PER_TYPE * WASTE_TYPES.length),
    language: z.enum(LANGUAGES),
    appVersion: z.string().regex(/^[0-9A-Za-z.+-]{1,32}$/),
  })
  .superRefine((input, context) => {
    const selected = new Set(input.wasteTypes);
    if (selected.size !== input.wasteTypes.length) {
      context.addIssue({ code: 'custom', path: ['wasteTypes'], message: 'duplicate waste type' });
    }
    const seen = new Set<string>();
    const perType = new Map<string, number>();
    input.rules.forEach((rule, index) => {
      if (!selected.has(rule.wasteType)) {
        context.addIssue({ code: 'custom', path: ['rules', index, 'wasteType'], message: 'waste type not selected' });
      }
      const key = `${rule.wasteType}|${rule.offsetDays}|${rule.time}`;
      if (seen.has(key)) context.addIssue({ code: 'custom', path: ['rules', index], message: 'duplicate rule' });
      seen.add(key);
      const count = (perType.get(rule.wasteType) ?? 0) + 1;
      perType.set(rule.wasteType, count);
      if (count === MAX_RULES_PER_TYPE + 1) {
        context.addIssue({
          code: 'custom',
          path: ['rules', index],
          message: `more than ${MAX_RULES_PER_TYPE} rules for one waste type`,
        });
      }
    });
  });

export type InstallationInput = z.infer<typeof installationInputSchema>;

const pickupSchema = z.object({
  date: localDateSchema,
  type: z.enum(WASTE_TYPES),
  source: z.enum(['open-data', 'supplement']),
});

/** A zone document as the daily data job stores it (`zones/{providerId}_{zone}`, ADR-0006). */
export const zoneDocumentSchema = z.object({
  providerId: z.enum(PROVIDER_IDS),
  zone: zoneKeySchema,
  pickups: z.array(pickupSchema),
  coverageUntil: localDateSchema,
});

/** Response of `GET /v1/zones/{providerId}/{zone}`. */
export interface ZoneResponse {
  providerId: ProviderId;
  zone: string;
  coverageUntil: string;
  /** Waste types this zone collects, derived from its pickups, in display order. */
  wasteTypes: (typeof WASTE_TYPES)[number][];
  pickups: z.infer<typeof pickupSchema>[];
}

export function zoneDocumentId(providerId: string, zone: string): string {
  return `${providerId}_${zone}`;
}
