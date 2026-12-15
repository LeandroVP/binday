import { type Firestore, Timestamp } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions/logger';
import type { DeleteAuthUser } from './installations.js';

/** Installations without contact for this long are removed (ADR-0009: FCM tokens expire after 270 days). */
export const INACTIVITY_DAYS = 270;
const BATCH_SIZE = 200;
const MAX_BATCHES = 10;

/** Deletes installations not seen for 270 days, with their counters and Auth users. Returns how many. */
export async function removeInactiveInstallations(
  db: Firestore,
  deleteAuthUser: DeleteAuthUser,
  now: Date,
): Promise<number> {
  const cutoff = Timestamp.fromMillis(now.getTime() - INACTIVITY_DAYS * 86_400_000);
  let removed = 0;

  for (let batchNumber = 0; batchNumber < MAX_BATCHES; batchNumber++) {
    const stale = await db.collection('installations').where('lastSeenAt', '<', cutoff).limit(BATCH_SIZE).get();
    if (stale.empty) return removed;

    const batch = db.batch();
    for (const doc of stale.docs) {
      batch.delete(doc.ref);
      batch.delete(db.collection('rateLimits').doc(`${doc.id}_write`));
      batch.delete(db.collection('rateLimits').doc(`${doc.id}_read`));
    }
    await batch.commit();

    for (const doc of stale.docs) {
      await deleteAuthUser(doc.id).catch((error: unknown) => {
        if ((error as { code?: string }).code !== 'auth/user-not-found') {
          logger.warn('Could not delete the Auth user of an inactive installation', {
            uid: doc.id,
            error: String(error),
          });
        }
      });
    }
    removed += stale.size;
  }
  logger.warn('Inactive-installation cleanup stopped at its batch limit; the rest follows tomorrow', { removed });
  return removed;
}
