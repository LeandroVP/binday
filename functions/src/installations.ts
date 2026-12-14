import { type Firestore, Timestamp } from 'firebase-admin/firestore';
import { type InstallationInput, computeRuleKeys } from '@binday/shared';
import { logger } from 'firebase-functions/logger';

export interface StoredInstallation extends InstallationInput {
  ruleKeys: string[];
  createdAt: Timestamp;
  tokenUpdatedAt: Timestamp;
  lastSeenAt: Timestamp;
  /** Coverage date for which the user was told "dates not published yet"; reset when the zone changes. */
  notPublishedToldFor: string | null;
}

/** Everything the API needs to remove the Firebase Auth user behind an installation. */
export type DeleteAuthUser = (uid: string) => Promise<void>;

/**
 * Creates or updates the installation of the authenticated user (idempotent).
 * A push token belongs to one installation: if another installation holds the same
 * token (the user deleted their data, or reinstalled), that one is removed so a phone
 * never receives every reminder twice.
 */
export async function putInstallation(
  db: Firestore,
  uid: string,
  input: InstallationInput,
  now: Date,
  deleteAuthUser: DeleteAuthUser,
): Promise<void> {
  const reference = db.collection('installations').doc(uid);
  const stamp = Timestamp.fromDate(now);

  const duplicates = await db.collection('installations').where('fcmToken', '==', input.fcmToken).get();
  const duplicateIds = duplicates.docs.map((doc) => doc.id).filter((id) => id !== uid);

  await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(reference);
    const existing = snapshot.data() as StoredInstallation | undefined;
    const sameZone = existing?.providerId === input.providerId && existing.zone === input.zone;
    const record: StoredInstallation = {
      ...input,
      ruleKeys: computeRuleKeys(input.rules),
      createdAt: existing?.createdAt ?? stamp,
      tokenUpdatedAt: existing?.fcmToken === input.fcmToken ? existing.tokenUpdatedAt : stamp,
      lastSeenAt: stamp,
      notPublishedToldFor: sameZone ? (existing?.notPublishedToldFor ?? null) : null,
    };
    for (const id of duplicateIds) transaction.delete(db.collection('installations').doc(id));
    transaction.set(reference, record);
  });

  for (const id of duplicateIds) {
    await deleteAuthUser(id).catch((error: unknown) => {
      logger.warn('Could not delete the Auth user of a replaced installation', { uid: id, error: String(error) });
    });
  }
}

/** "Delete my data": removes the installation, its rate-limit counters and its Auth user (idempotent). */
export async function deleteInstallation(db: Firestore, uid: string, deleteAuthUser: DeleteAuthUser): Promise<void> {
  const batch = db.batch();
  batch.delete(db.collection('installations').doc(uid));
  batch.delete(db.collection('rateLimits').doc(`${uid}_write`));
  batch.delete(db.collection('rateLimits').doc(`${uid}_read`));
  await batch.commit();
  await deleteAuthUser(uid).catch((error: unknown) => {
    // The user may already be gone (retry after a partial failure); everything else is logged.
    const code = (error as { code?: string }).code;
    if (code !== 'auth/user-not-found') throw error;
  });
}
