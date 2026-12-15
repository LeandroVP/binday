import { getApps, initializeApp } from 'firebase-admin/app';
import { getAppCheck } from 'firebase-admin/app-check';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import type { HandlerDeps } from './handler.js';

/** The real Firebase-backed dependencies of the API; tests replace only what has no emulator. */
export function firebaseDeps(version: string): HandlerDeps {
  if (getApps().length === 0) initializeApp();
  return {
    db: getFirestore(),
    deleteAuthUser: (uid) => getAuth().deleteUser(uid),
    verifyAppCheck: async (token) => {
      await getAppCheck().verifyToken(token);
    },
    // checkRevoked: also rejects users that were deleted or disabled, so a token from before
    // "Delete my data" cannot re-create the installation within its one-hour lifetime.
    verifyIdToken: async (token) => (await getAuth().verifyIdToken(token, true)).uid,
    now: () => new Date(),
    version,
  };
}
