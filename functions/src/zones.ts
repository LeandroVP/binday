import type { Firestore } from 'firebase-admin/firestore';
import { WASTE_TYPES, type ZoneResponse, zoneDocumentId, zoneDocumentSchema } from '@binday/shared';
import { logger } from 'firebase-functions/logger';

/** Reads `zones/{providerId}_{zone}` written by the daily data job. Undefined if the zone is unknown. */
export async function getZone(db: Firestore, providerId: string, zone: string): Promise<ZoneResponse | undefined> {
  const snapshot = await db.collection('zones').doc(zoneDocumentId(providerId, zone)).get();
  if (!snapshot.exists) return undefined;

  const parsed = zoneDocumentSchema.safeParse(snapshot.data());
  if (!parsed.success) {
    // Corrupt data written by our own job: a server problem, not the caller's.
    logger.error('Invalid zone document', { providerId, zone, issue: parsed.error.issues[0]?.message });
    throw new Error('invalid zone document');
  }
  const { pickups, coverageUntil } = parsed.data;
  const present = new Set(pickups.map((pickup) => pickup.type));
  return {
    providerId: parsed.data.providerId,
    zone: parsed.data.zone,
    coverageUntil,
    wasteTypes: WASTE_TYPES.filter((type) => present.has(type)),
    pickups,
  };
}
