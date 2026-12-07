# ADR-0003: No backend; all logic and data on the phone

- **Status:** Accepted
- **Date:** 2026-12-07
- **Requirements:** NF1 (CHF 0), NF2 (privacy), NF4 (offline), no accounts

## Context

The app must cost nothing to run, have no accounts and keep personal data on the phone. Its data sources (swisstopo, Basel open data) are free public HTTPS APIs that allow cross-origin requests (`Access-Control-Allow-Origin: *`, verified 2026-12-07).

## Decision

- The phone talks directly to swisstopo (address search, once at setup) and to Basel open data (collection dates). Static supplement files come from GitHub Pages (ADR-0005).
- All state lives in one versioned JSON document on the phone (ADR-0008).
- All domain logic (providers, reminder planning, time zones, notification texts) lives in a **framework-free TypeScript core** with no Angular, Capacitor or `Intl` dependency, so the same code runs in the app and in the background job (ADR-0006).
- Reminders are delivered by Android alarms on the phone; nothing is pushed from a server (ADR-0007).

## Alternatives considered

| Option | Why not |
|---|---|
| Small backend with push notifications | Running cost, operations work, and it would need to store tokens linked to addresses (privacy). Recorded as a deferred option in ADR-0012. |
| Serverless functions (free tier) | Still a service to secure and maintain; free tiers change. |

## Consequences

- Zero running cost and nothing to operate.
- The background job must be reliable on the phone itself; this is the main technical risk (ADR-0006, ADR-0007).
- Data-source changes must be noticed by automated checks in GitHub, not by server logs (ADR-0005).
