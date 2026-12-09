# ADR-0013: Testing, CI and deployment

- **Status:** Accepted
- **Date:** 2026-12-08
- **Requirements:** NF9, NF11, CONTRIBUTING "Definition of done"

## Decision

**Repository layout:** one repository with `app/` (Ionic), `functions/` (backend), `shared/` (types, schemas, providers, notification texts, time rules) and `data/` (supplement files), managed as npm workspaces.

### Tests

| Level | Tool | Covers |
|---|---|---|
| Unit | Vitest | Shared package: providers with recorded fixtures, rule keys, due-reminder computation incl. DST and year boundary, notification texts, schemas. Backend handlers with mocks. ≥ 90 % line coverage of `shared/`. |
| Integration | Firebase Local Emulator Suite + Vitest | API with Auth/Firestore emulators, security rules (deny-all), dispatcher end to end with a fake FCM sender, daily job with recorded Basel responses. |
| Component | Vitest + Angular TestBed | Screen logic and states (empty, error, offline, pending sync). |
| End-to-end | Playwright on the web build, backend mocked | Main flows from `docs/02-ux/user-flows.md` in EN and DE. |
| Device | Manual checklist in PRs that touch native behaviour | Real push delivery, permission flows, App Check on a Play-installed build. |

**CI (`ci`, required on every PR):** Markdown lint and diagram check, ESLint, Prettier, type check, unit and emulator tests, web build, Playwright, Android debug build (JDK 21).

### Continuous deployment

- **Backend:** on merge to `main`, a workflow deploys functions, Firestore rules and indexes to production with `firebase deploy`.
- **App:** a tag `vX.Y.Z` builds a signed Android App Bundle and uploads it to the Play **internal testing** track ([ADR-0014](0014-google-play-distribution.md)).
- **Credentials:** GitHub Actions authenticates to Google Cloud with **Workload Identity Federation** (short-lived tokens, no stored service-account keys), impersonating a deploy service account with only the roles it needs, and a separate Play publishing service account invited in Play Console.

## Risks

- Firebase has no dedicated documentation page for deploying with Workload Identity Federation; it works through standard Application Default Credentials, and one open firebase-tools issue concerns a check during functions deploys. If it blocks deployment, the options are brought to the product owner before any stored key is used.

## Consequences

- Every PR is verified against emulators; nothing in CI touches production except the deploy on `main`.
- No long-lived secrets for Google Cloud or Play in GitHub; only the app upload key (ADR-0014) is a repository secret.
