# ADR-0002: Ionic + Angular + Capacitor, Android first

- **Status:** Accepted
- **Date:** 2026-12-07
- **Requirements:** S10, NF6, product owner's preference for Angular and Ionic

## Context

The product owner knows Angular and Ionic and wants Android now and iOS later without a rewrite. The app is small (about ten screens), offline-first and needs a few native capabilities: notifications, alarms, background work, file sharing.

## Decision

| Layer | Choice | Version (Dec 2026) |
|---|---|---|
| UI framework | Angular, standalone components and signals | 22.x |
| UI components | Ionic, `md` (Material) mode | 9.x |
| Native runtime | Capacitor | 9.x |
| Android | minSdk 26 (Android 8.0), target/compile SDK 37, JDK 21 | Capacitor 9 defaults |
| Node | 24 LTS | required by Capacitor 9 CLI |

The iOS project is not generated in v1. All shared logic is written so that it can be reused when it is (see ADR-0003, ADR-0007).

## Alternatives considered

| Option | Why not |
|---|---|
| Kotlin native app | Best Android integration, but no reuse for iOS and outside the owner's skills. |
| Flutter / React Native | Good cross-platform options, but outside the owner's skills; no benefit for an app this size. |
| Ionic + Cordova | Cordova is in maintenance mode; Capacitor is its successor. |

## Consequences

- One TypeScript code base for UI and logic; the owner can read and change it.
- Native features rely on Capacitor plugins; where none fits, a small project-local native plugin is written (ADR-0007).
- minSdk 26 matches NF6 (Android 8.0+), covering practically all phones in use.
