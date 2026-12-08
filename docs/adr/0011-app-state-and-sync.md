# ADR-0011: App state on the phone and synchronisation with the backend

- **Status:** Accepted
- **Date:** 2026-12-08
- **Requirements:** NF3, NF4, US-6 AC3, US-2 AC3

## Decision

- The app keeps one JSON document in `@capacitor/preferences`, with a `schemaVersion` and migrations: address, zone, waste types, rules, language, cached collection dates and `syncState` (`synced` | `pending`).
- **The phone is the source of truth for settings.** Every change is saved locally first and then sent to the backend with an idempotent `PUT /v1/installation`. If that fails, `syncState` stays `pending` and the app retries on the next start, resume or network change, showing "Could not save your reminders — Retry" until it succeeds.
- On every start (at most once per day otherwise), the app sends `PUT /v1/installation` with its current FCM token. This refreshes the token, updates `lastSeenAt`, and **re-creates the installation if the backend lost it** (e.g. after a billing shut-off) without user action.
- Collection dates are fetched with `GET /v1/zones/{zone}` on start and resume and cached for the Home screen and calendar export; Home works offline from the cache.

## Consequences

- Backend data can always be rebuilt from the phones.
- Two sources of truth are avoided: the backend never changes settings on its own.
