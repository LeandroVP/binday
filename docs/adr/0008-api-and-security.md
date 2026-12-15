# ADR-0008: Backend API and security

- **Status:** Accepted
- **Date:** 2026-12-08
- **Requirements:** NF12, NF1 (layer 1), NF2; decision D8

## Decision

**API.** The app talks to the backend only through a small HTTPS API (Cloud Functions 2nd gen, `onRequest`, europe-west6, Node 24):

| Endpoint | Purpose |
|---|---|
| `PUT /v1/installation` | Create or update the installation: FCM token, provider, zone, waste types, rules, language, app version (idempotent) |
| `DELETE /v1/installation` | Delete my data (S11) |
| `GET /v1/zones/{providerId}/{zone}` | Collection dates and coverage for the Home screen and calendar export |

**Every request is verified** before any work:

1. **App Check:** header `X-Firebase-AppCheck`, verified with `getAppCheck().verifyToken()`. Play Integrity in its default strict configuration (app recognised by Google Play, genuine device). Development builds use the App Check debug provider with debug tokens registered in the console.
2. **Identity:** header `Authorization: Bearer <Firebase ID token>` from anonymous sign-in, verified with `getAuth().verifyIdToken()`. The installation document ID is the verified user ID, so an installation can only read or change itself.
3. **Input validation** with a schema (zod) shared with the app: known provider and zone, known waste types, offsets in {0, 1, 2, 7}, times `HH:MM`, at most 10 rules per type.
4. **Rate limits** per installation (e.g. 30 writes per hour), stored in Firestore; excess requests get HTTP 429.

**Database access.** Firestore security rules deny all client reads and writes; only the backend (Admin SDK) accesses the database.

**Least privilege.** Functions run as dedicated service accounts with only the roles they need (Firestore user, FCM sender, Auth user deletion; billing manager only for the shut-off function), not the default Compute Engine account.

**Resource limits.** `maxInstances` 2 for the API and 1 for scheduled functions; timeouts 30 s (API), 120 s (dispatcher), 540 s (daily job).

**Device side.** The app uses `@capacitor-firebase/authentication` (anonymous sign-in, ID token), `@capacitor-firebase/app-check` (Play Integrity token) and `@capacitor-firebase/messaging` (permission, `reminders` channel, FCM token and refresh), pinned to one aligned version. As of 2026-12-08 the current release (8.7) declares compatibility with Capacitor ≥ 8; the dedicated 9.0 release is pending and will be adopted when published.

## Amendment 2026-12-14

Implemented in #28:

- **Revoked users are rejected.** ID tokens are verified with `checkRevoked`, so a token issued before "Delete my data" (valid for up to an hour) cannot re-create the installation.
- **Limits:** 30 writes and 120 reads per installation and hour, as fixed-window counters; invalid requests count too. Exceeding them answers HTTP 429 with `Retry-After`.
- **Rules are a flat list** of `{ wasteType, offsetDays, time }` (at most 10 per waste type) instead of a map by type.
- **A push token belongs to one installation:** registering a token that another installation holds removes that installation and its Auth user, so a phone never receives reminders twice.
- **Zone existence is not checked yet:** zones are validated by format. Once the daily job (#9) writes zone documents, `PUT` will also require that the zone exists.
- The full request and response reference is in [docs/api.md](../api.md).

## Alternatives considered

| Option | Trade-off |
|---|---|
| Callable functions (`onCall`) with `enforceAppCheck` | Built-in checks, but requires the Firebase JS SDK in the WebView next to the native SDKs. |
| Direct Firestore access with security rules | Fewer functions, but validation and rate limiting in rules are limited, and the client would need the JS SDK. |
| App Check replay protection (`consume`) | Beta, needs limited-use tokens that the device plugin does not offer; reserved for particularly sensitive endpoints, which binday does not have. |

## Consequences

- One place for validation, limits and logging; the database is never exposed.
- Each request costs one Firestore read for the rate-limit counter, well within free quotas.
