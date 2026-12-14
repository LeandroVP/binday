/** Per-installation request limits: the first layer of cost protection (ADR-0010). */
export const RATE_LIMITS = {
  /** PUT and DELETE: the app writes at most a few times a day. */
  write: { limit: 30, windowMs: 60 * 60 * 1000 },
  /** GET zones. */
  read: { limit: 120, windowMs: 60 * 60 * 1000 },
} as const;

export type RateLimitBucket = keyof typeof RATE_LIMITS;

/**
 * Browser origins allowed by CORS: the Android app's WebView, iOS later, and the Angular dev server.
 * Origins are not a security boundary here (App Check is); this only lets the app's WebView call the API.
 * The Functions emulator reflects every origin regardless of this list.
 */
export const ALLOWED_ORIGINS = ['https://localhost', 'capacitor://localhost', 'http://localhost:4200'] as const;
