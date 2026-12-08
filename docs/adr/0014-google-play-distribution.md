# ADR-0014: Distribution through Google Play

- **Status:** Accepted
- **Date:** 2026-12-08
- **Requirements:** S10, NF11; decision D6

## Decision

- **Format:** Android App Bundle (AAB), target API level per Google Play's current requirement (API 36 or higher; Capacitor 9 targets 37), 16 KB page size compatible.
- **Signing:** Play App Signing. Google holds the app signing key; the repository holds an **upload key** (base64 keystore and passwords as GitHub secrets), backed up offline by the product owner. A lost upload key can be reset through Play Console.
- **Tracks:** v1 is released on the **internal testing** track to the product owner's accounts. A public release requires a 14-day closed test with at least 12 testers and is a later decision.
- **Release flow:** tag `vX.Y.Z` → CI builds and signs the AAB → uploads to internal testing through the Google Play Developer API ([ADR-0013](0013-testing-and-ci-cd.md)). `versionCode` is derived from the version.
- **Store compliance from the first build:** privacy policy URL, data safety form ([ADR-0009](0009-data-protection.md)), content rating, app access instructions, only standard permissions (`INTERNET`, `POST_NOTIFICATIONS`).

## Consequences

- Updates reach the testers through Google Play automatically.
- App Check's Play Integrity verdicts work as designed for installs from Play.
