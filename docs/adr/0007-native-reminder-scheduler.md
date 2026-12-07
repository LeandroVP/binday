# ADR-0007: Project-local native reminder scheduler for Android

- **Status:** Accepted
- **Date:** 2026-12-07
- **Requirements:** US-4 AC1–AC6, US-5 AC2, NF3

## Context

Reminders must fire at the configured minute with the app closed, survive restarts and app updates, and change immediately when the user edits them. New reminders must also be created by the background job without the user opening the app.

Facts verified on 2026-12-07:

- `@capacitor/local-notifications` 9 restores alarms after reboot and can cancel them, but it can only be called from the app, not from the background runner.
- The runner's own `CapacitorNotifications` can be called from the background job, but its alarms are lost on reboot and cannot be cancelled (ADR-0006).
- Neither alone meets the requirements.
- Android 14+ denies `SCHEDULE_EXACT_ALARM` by default. `USE_EXACT_ALARM` is granted at install; Google Play limits it to alarm and calendar apps, but that is a store policy, and binday is distributed through GitHub Releases.
- Android limits concurrent alarms per app (about 500 on many devices); iOS allows 64 pending notifications.

## Decision

Reminders are managed by **one small native Android component in this repository**, the `ReminderScheduler` plugin (Kotlin, about 200 lines), driven by a **plan** that the TypeScript core writes to shared storage.

```text
TypeScript core ──writes──▶ state.plan (shared storage) ──read by──▶ ReminderScheduler (native) ──▶ AlarmManager
```

- **The plan** is the complete list of future notifications computed from all known dates: `{ id, at (epoch ms), title, body, kind }`. Reminders due at the same minute are merged into one notification ("Household waste & paper tomorrow"). IDs are deterministic (hash of time and kind).
- **Sync** (native): cancel alarms no longer in the plan, set alarms for the **nearest 200** entries still in the future (rolling window under the per-app limit), and remember which IDs are set.
- **Sync is triggered** by: the app after every change (plugin call), `BOOT_COMPLETED` and `MY_PACKAGE_REPLACED` receivers, and a native periodic WorkManager job every 6 hours that also applies plans written by the background runner and tops up the rolling window.
- **Exact timing:** declare `USE_EXACT_ALARM` (and `SCHEDULE_EXACT_ALARM` with `maxSdkVersion 32` for Android 12) and use `setExactAndAllowWhileIdle`. If exact alarms are unavailable, fall back to inexact alarms and show this in Settings.
- **Delivery:** a broadcast receiver posts the notification on the channel "Reminders"; tapping it opens Home.
- The plugin also provides `requestPermission` (POST_NOTIFICATIONS, Android 13+), `isIgnoringBatteryOptimizations`, `openBatterySettings` and `sendTestNotification` (debug screen).
- A web implementation of the plugin (no alarms, records calls) is used for browser development and end-to-end tests.

## Alternatives considered

| Option | Why not |
|---|---|
| `@capacitor/local-notifications` only | Background job cannot schedule new reminders → breaks "set once, notified forever". |
| Runner's `CapacitorNotifications` only | Lost on reboot; reminders the user deleted would still fire. |
| Both plugins combined | Two sets of alarms that cannot see or cancel each other: duplicates and stale reminders. |
| `SCHEDULE_EXACT_ALARM` with a user prompt | Extra setup step and the permission can be revoked; `USE_EXACT_ALARM` avoids both for a non-Play app. |

## Consequences

- Fully meets US-4 and US-5 on Android with one source of truth (the plan).
- About 200 lines of Kotlin to maintain, with JUnit tests for the sync logic and a manual device checklist.
- **If binday is ever published on Google Play**, the exact-alarm permission must be revisited (switch to `SCHEDULE_EXACT_ALARM` with an in-app prompt).
- iOS will need an equivalent Swift implementation using `UNUserNotificationCenter` (64 pending limit, same plan format).
