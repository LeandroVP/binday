import { z } from 'zod';
import { zoneKeySchema, PROVIDER_IDS } from './api.js';
import { type LocalDate, compareLocalDates, isLocalDate } from './local-date.js';
import type { Pickup, ZoneKey } from './model.js';
import { WASTE_TYPES } from './waste-types.js';

const supplementPickupSchema = z.strictObject({
  date: z.string().refine(isLocalDate, 'not a calendar date'),
  type: z.enum(WASTE_TYPES),
});

/**
 * Collection dates transcribed from the official calendar for a period the open data does not
 * cover yet (docs/adr/0006-collection-data-pipeline.md). Lives in `data/<provider>/<year>.json`.
 */
export const supplementFileSchema = z
  .strictObject({
    providerId: z.enum(PROVIDER_IDS),
    year: z.number().int().min(2026).max(2100),
    /** Where the dates were taken from: the official calendar's URL. */
    source: z.url(),
    zones: z.record(zoneKeySchema, z.array(supplementPickupSchema)),
  })
  .superRefine((file, context) => {
    if (Object.keys(file.zones).length === 0) {
      context.addIssue({ code: 'custom', path: ['zones'], message: 'no zones' });
    }
    for (const [zone, pickups] of Object.entries(file.zones)) {
      const seen = new Set<string>();
      pickups.forEach((pickup, index) => {
        const path = ['zones', zone, index];
        if (!pickup.date.startsWith(`${file.year}-`)) {
          context.addIssue({ code: 'custom', path, message: `date outside ${file.year}` });
        }
        const key = `${pickup.date}|${pickup.type}`;
        if (seen.has(key)) context.addIssue({ code: 'custom', path, message: 'duplicate pickup' });
        seen.add(key);
      });
    }
  });

export type SupplementFile = z.infer<typeof supplementFileSchema>;

/** The pickups of a supplement file per zone, marked as supplement data. */
export function supplementPickups(file: SupplementFile): Map<ZoneKey, Pickup[]> {
  const result = new Map<ZoneKey, Pickup[]>();
  for (const [zone, pickups] of Object.entries(file.zones)) {
    result.set(
      zone,
      pickups.map((pickup) => ({ date: pickup.date as LocalDate, type: pickup.type, source: 'supplement' as const })),
    );
  }
  return result;
}

function byDateThenType(a: Pickup, b: Pickup): number {
  return compareLocalDates(a.date, b.date) || WASTE_TYPES.indexOf(a.type) - WASTE_TYPES.indexOf(b.type);
}

export interface MergedPickups {
  pickups: Pickup[];
  /** Supplement pickups ignored because the open data already covers their date. */
  supplementDropped: number;
  supplementUsed: number;
}

/**
 * Official open data always wins: supplement pickups are used only for dates after the last
 * date of the open data (of that zone). Once the open data catches up, the supplement fades out.
 */
export function mergeSupplement(openData: readonly Pickup[], supplement: readonly Pickup[]): MergedPickups {
  const lastOpenDate = openData.reduce<LocalDate | undefined>(
    (latest, pickup) => (latest === undefined || compareLocalDates(pickup.date, latest) > 0 ? pickup.date : latest),
    undefined,
  );
  const used = supplement.filter(
    (pickup) => lastOpenDate === undefined || compareLocalDates(pickup.date, lastOpenDate) > 0,
  );
  return {
    pickups: [...openData, ...used].sort(byDateThenType),
    supplementUsed: used.length,
    supplementDropped: supplement.length - used.length,
  };
}
