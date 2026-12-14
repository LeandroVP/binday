import type { Firestore } from 'firebase-admin/firestore';
import { type LocalDate, type WasteType, zoneDocumentSchema } from '@binday/shared';
import { logger } from 'firebase-functions/logger';

/** For each zone (`{providerId}_{zone}`), which waste types are collected on which dates. */
export type ZoneIndex = Map<string, Map<LocalDate, Set<WasteType>>>;

export const zoneIndexKey = (providerId: string, zone: string): string => `${providerId}_${zone}`;

export async function loadZoneIndex(db: Firestore): Promise<ZoneIndex> {
  const index: ZoneIndex = new Map();
  const snapshot = await db.collection('zones').get();
  for (const doc of snapshot.docs) {
    const parsed = zoneDocumentSchema.safeParse(doc.data());
    if (!parsed.success) {
      logger.error('ALERT invalid_zone_document', { id: doc.id, issue: parsed.error.issues[0]?.message });
      continue;
    }
    const days = new Map<LocalDate, Set<WasteType>>();
    for (const pickup of parsed.data.pickups) {
      const date = pickup.date as LocalDate;
      days.set(date, (days.get(date) ?? new Set()).add(pickup.type));
    }
    index.set(zoneIndexKey(parsed.data.providerId, parsed.data.zone), days);
  }
  return index;
}

/** Zone documents change once a day, so a few minutes of caching saves reads (and keeps the dispatcher fast). */
export function cachedZoneIndex(
  db: Firestore,
  ttlMs = 5 * 60_000,
  now: () => number = Date.now,
): () => Promise<ZoneIndex> {
  let cache: { loadedAt: number; index: ZoneIndex } | undefined;
  return async () => {
    if (!cache || now() - cache.loadedAt >= ttlMs) cache = { loadedAt: now(), index: await loadZoneIndex(db) };
    return cache.index;
  };
}
