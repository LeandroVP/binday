import { HttpError } from './http.js';

/** What the API needs from Firebase to authenticate a request; replaced by fakes in tests. */
export interface Verifiers {
  /** Resolves for a valid App Check token, rejects otherwise. */
  verifyAppCheck(token: string): Promise<void>;
  /** Resolves with the user ID of a valid Firebase ID token, rejects otherwise. */
  verifyIdToken(token: string): Promise<string>;
}

const BEARER = /^Bearer ([A-Za-z0-9._-]{20,4096})$/;

/**
 * Every API request must carry a valid App Check token (genuine app on a genuine device)
 * and a valid anonymous-user ID token (docs/adr/0008-api-and-security.md).
 * Both failures look identical to the caller; the reason is never revealed.
 */
export async function authenticate(headers: Record<string, string | undefined>, verifiers: Verifiers): Promise<string> {
  const appCheck = headers['x-firebase-appcheck'];
  const authorization = headers['authorization'];
  const idToken = authorization ? BEARER.exec(authorization)?.[1] : undefined;
  if (!appCheck || !idToken) throw new HttpError(401, 'unauthorized');

  try {
    await verifiers.verifyAppCheck(appCheck);
    return await verifiers.verifyIdToken(idToken);
  } catch {
    throw new HttpError(401, 'unauthorized');
  }
}
