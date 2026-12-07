# ADR-0011: Distribution as a signed APK on GitHub Releases

- **Status:** Accepted
- **Date:** 2026-12-07
- **Requirements:** S10, NF1

## Decision

- Releases are created by pushing a tag `vX.Y.Z`; the `release` workflow builds a signed APK and publishes it on GitHub Releases with generated notes.
- The signing keystore is generated once, stored base64-encoded in repository secrets (`ANDROID_KEYSTORE`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`) and backed up offline by the product owner. **Losing it means users cannot update and must reinstall.**
- Versioning: semantic versioning; Android `versionCode` derived from the version.
- The README explains installing an APK ("Install unknown apps").
- F-Droid and Google Play stay possible later: no proprietary dependencies (no Google Play Services), reproducible build from the tag.

## Consequences

- No store fees; updates are manual downloads in v1. An in-app "new version available" check against the GitHub Releases API can be added later.
