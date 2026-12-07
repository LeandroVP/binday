# ADR-0010: Testing strategy and CI

- **Status:** Accepted
- **Date:** 2026-12-07
- **Requirements:** NF9, CONTRIBUTING "Definition of done"

## Decision

| Level | Tool | What it covers |
|---|---|---|
| Unit (core) | Vitest (Angular 22 default) | Providers with recorded API fixtures, reminder planning, DST and year boundary, safety nets, state migrations, ICS export, notification texts. Target ≥ 90 % line coverage of the core. |
| Component | Vitest + Angular TestBed | Screens' logic and states (empty, error, offline). |
| End-to-end | Playwright on the web build, with web implementations of the native plugins and mocked HTTP | The main flows from `docs/02-ux/user-flows.md` in EN and DE. |
| Native | JUnit (Gradle) | Plan sync logic of the `ReminderScheduler` (which alarms to cancel and set). |
| Device | Manual checklist in the PR template for native changes | Real alarms, reboot, app update, battery saver, background job (`adb shell cmd jobscheduler run -f`). |

**CI (GitHub Actions, free for public repositories):**

- `ci` (every PR, required): Markdown lint, ESLint, Prettier check, unit tests, web build, runner bundle, Playwright, Android debug build with JDK 21 and Gradle unit tests; the debug APK is uploaded as an artifact so the product owner can install it.
- `data-watch` (weekly cron): Basel coverage and zone check (ADR-0005).
- `release` (on tag `v*`): signed release APK attached to a GitHub Release (ADR-0011).

## Consequences

- Every PR produces an installable APK for review on a real phone.
- Native behaviour that cannot be automated is covered by a short, explicit manual checklist.
