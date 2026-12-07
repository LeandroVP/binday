# ADR-0006: Background refresh with Capacitor Background Runner

- **Status:** Accepted
- **Date:** 2026-12-07
- **Requirements:** US-5 AC1–AC5, decision D4 (online checks only in the two weeks before the last known date), NF5

## Context

Users configure binday once and never open it again. When Basel publishes next year's dates, the app must pick them up and plan reminders without any interaction. Online checks must only happen in the two weeks before the last known date.

Facts verified on 2026-12-07 for `@capacitor/background-runner` 4.1:

- On Android it uses WorkManager periodic work (minimum interval 15 minutes, timing not exact). Work survives app close and reboot; "Force stop" in Android settings cancels it.
- The job is enqueued when the app goes to the background for the first time, so the app must have been opened once (always true after setup).
- The runner executes a standalone JavaScript file (no module loader) with `fetch`, `CapacitorKV` (storage), `CapacitorNotifications`, `CapacitorDevice`.
- `CapacitorNotifications` alarms are **not restored after a reboot and cannot be cancelled**, so the runner must not be the component that owns reminders (see ADR-0007).

## Decision

1. **One runner job**, event `refresh`, `repeat: true`, `interval: 1440` (daily), `autoStart: true`.
2. The runner script is the framework-free core (ADR-0003) bundled with esbuild into one IIFE file, `runners/background.js`.
3. Each run:
   1. Reads the app state (ADR-0008). Nothing configured → stop.
   2. If today is **less than 14 days before `coverageUntil`**: checks online (provider API + supplement), merges new dates, records `lastAttempt` / `lastSuccess`. Otherwise it does not use the network.
   3. Re-computes the full reminder plan from the stored dates and rules and writes it back to state.
   4. The native scheduler applies the plan (ADR-0007).
4. **Safety nets** (US-5 AC3, AC4), computed by the same pure planning code:
   - *Not published yet:* when inside the window, the check succeeded and no new dates exist, add one notification at the next 18:00, once per `coverageUntil` value.
   - *Check failing:* a **dead-man's-switch** notification is always part of the plan while inside the window, at `max(windowStart, lastSuccess) + 7 days, 18:00`. Every successful check moves it forward. If the job never runs (killed by a battery saver), the alarm still fires and asks the user to open the app.
5. Battery-optimisation guidance during onboarding (US-5 AC5) for manufacturers known to kill background work, based on the device manufacturer.

## Alternatives considered

| Option | Why not |
|---|---|
| Only refresh when the app is opened | Violates the "set once" requirement. |
| Own WorkManager worker in Kotlin with the logic re-written in Kotlin | Two implementations of providers and planning to keep in sync. |
| Server push to wake the app (FCM) | Needs Google services and a sender; deferred (ADR-0012). |

## Consequences

- The same tested TypeScript core runs in the app and in the background job.
- Daily runs are short (no network outside the window), satisfying NF5.
- iOS background refresh is best-effort; when iOS is added, the dead-man's switch keeps users informed, and ADR-0012 can be revisited.
- Main risk: the combination is verified on a real device in a technical spike before feature work (issue to be created with this ADR).
