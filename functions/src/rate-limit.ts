import type { Firestore } from 'firebase-admin/firestore';
import { RATE_LIMITS, type RateLimitBucket } from './config.js';
import { HttpError } from './http.js';

/**
 * Fixed-window counter per installation and bucket, kept in `rateLimits/{uid}_{bucket}`.
 * Throws HttpError 429 with Retry-After when the limit is exceeded.
 */
export async function consumeRateLimit(db: Firestore, uid: string, bucket: RateLimitBucket, now: Date): Promise<void> {
  const { limit, windowMs } = RATE_LIMITS[bucket];
  const reference = db.collection('rateLimits').doc(`${uid}_${bucket}`);

  const retryAfterSeconds = await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(reference);
    const data = snapshot.data() as { windowStart?: number; count?: number } | undefined;
    const windowStart = data?.windowStart ?? 0;
    const inWindow = now.getTime() - windowStart < windowMs;
    const count = inWindow ? (data?.count ?? 0) : 0;

    if (inWindow && count >= limit) return Math.ceil((windowStart + windowMs - now.getTime()) / 1000);

    transaction.set(reference, {
      windowStart: inWindow ? windowStart : now.getTime(),
      count: count + 1,
      // Lets a Firestore TTL policy remove stale counters.
      expireAt: new Date((inWindow ? windowStart : now.getTime()) + 2 * windowMs),
    });
    return 0;
  });

  if (retryAfterSeconds > 0) {
    throw new HttpError(429, 'rate_limited', {}, { 'Retry-After': String(retryAfterSeconds) });
  }
}
