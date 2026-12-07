# ADR-0012: Server-triggered wake-up via push (deferred)

- **Status:** Deferred
- **Date:** 2026-12-07

## Context

On iOS, background refresh is decided by the system and may run rarely for apps that are seldom opened. A push message can wake the app when new dates are published.

## Option kept for later

The weekly `data-watch` workflow (ADR-0005) detects new Basel data. It could then send one Firebase Cloud Messaging **topic** message (e.g. `basel`), free of charge, without storing any device tokens. The app subscribes to its provider's topic and runs the same refresh code when woken.

## Why not now

- Adds Google Play Services, which blocks F-Droid distribution.
- Needs native message handling and a Firebase project with a service-account secret.
- On Android, the daily background job plus the dead-man's switch already meet the requirements.

## Revisit when

The iOS app is built, or field reports show Android background jobs being killed too often.
