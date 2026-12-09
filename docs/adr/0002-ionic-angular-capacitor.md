# ADR-0002: Ionic + Angular + Capacitor for the mobile app

- **Status:** Accepted
- **Date:** 2026-12-08
- **Requirements:** S10, NF6, NF11; product owner's preference for Angular and Ionic

## Context

The product owner knows Angular and Ionic and wants Android now and iOS later without a rewrite. The app is small (about ten screens). Reminders are delivered by the backend as push notifications ([ADR-0003](0003-server-sent-push-reminders.md)), so the app needs a few native capabilities: push messaging, anonymous sign-in, App Check, file sharing.

## Decision

| Layer | Choice | Version (Dec 2026) |
|---|---|---|
| UI framework | Angular, standalone components and signals | 22.x |
| UI components | Ionic, `md` (Material) mode | 9.x |
| Native runtime | Capacitor | 9.x |
| Firebase on the device | `@capacitor-firebase` plugins (authentication, messaging, app-check) from one maintainer, aligned versions | see ADR-0008 |
| Android | minSdk 26 (Android 8.0), target/compile SDK 37, JDK 21; Android App Bundle | Capacitor 9 defaults |
| Node (tooling) | 24 LTS | required by Capacitor 9 CLI |

The app uses the native Firebase SDKs through Capacitor plugins and talks to the backend over HTTPS ([ADR-0008](0008-api-and-security.md)); it does not embed the Firebase JavaScript SDK.

## Alternatives considered

| Option | Trade-off |
|---|---|
| Kotlin native app | Best Android integration, no reuse for iOS, outside the owner's skills. |
| Flutter / React Native | Capable, but outside the owner's skills; no benefit for an app this size. |
| Firebase JS SDK in the WebView | Works for Firestore, but App Check with Play Integrity and push messaging need the native SDKs anyway; mixing both adds a second Firebase client to keep in sync. |

## Consequences

- One TypeScript code base for UI and logic that the owner can read and change.
- The iOS project can be added later with the same plugins (APNs through FCM).
- Plugin upgrades follow Capacitor's yearly major release.
