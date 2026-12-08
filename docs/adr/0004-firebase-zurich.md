# ADR-0004: Firebase in the Zurich region as the backend platform

- **Status:** Accepted
- **Date:** 2026-12-08
- **Requirements:** NF1, NF2, NF12, NF13; decision D5

## Context

The backend is small: an HTTPS API for the app, a per-minute dispatcher, a daily data job and a small database. It must run in Switzerland, cost CHF 0 at binday's scale, and integrate with FCM, Play Integrity and anonymous device identities.

## Decision

One Firebase project on the Blaze plan, all resources in **europe-west6 (Zurich)**:

| Need | Service |
|---|---|
| API, dispatcher, daily job | Cloud Functions for Firebase (2nd gen), TypeScript |
| Schedules | Cloud Scheduler, created by scheduled functions (2 jobs: every minute, daily) |
| Database | Cloud Firestore (Standard edition), regional location europe-west6 |
| Device identity | Firebase Authentication, anonymous sign-in (invisible to the user) |
| Abuse protection | Firebase App Check with Play Integrity |
| Push delivery | Firebase Cloud Messaging |

Development and CI use the **Firebase Local Emulator Suite**; there is one production project.

## Facts checked (2026-12-08, official documentation)

- europe-west6 supports Firestore, Cloud Functions (1st and 2nd gen, Tier 2 pricing) and Cloud Scheduler.
- Blaze no-cost quotas: Firestore 50K reads / 20K writes per day and 1 GiB storage; Functions 2M invocations per month; 3 Cloud Scheduler jobs per billing account; FCM free; anonymous Authentication free on the standard tier.

## Alternatives considered

| Option | Trade-off |
|---|---|
| Cloudflare Workers + D1 | Free without a card, but FCM authentication, device identity and abuse protection would be custom code. |
| A separate staging Firebase project | Closer to production for testing, but a second Blaze project to secure and protect against cost; the emulator suite plus the Play internal testing track cover v1. Can be added later. |

## Consequences

- Data stays in Switzerland (NF2).
- Expected running cost CHF 0; cost protection in [ADR-0010](0010-cost-protection.md).
- The project owner account (product owner) holds the Owner role; CI deploys with its own least-privilege identity ([ADR-0013](0013-testing-and-ci-cd.md)).
