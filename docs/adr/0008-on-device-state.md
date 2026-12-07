# ADR-0008: One versioned state document, shared by app, background job and native code

- **Status:** Accepted
- **Date:** 2026-12-07
- **Requirements:** NF2, NF4, US-6 AC3

## Context

Three parts of the app read and write the same data: the Angular app, the background runner and the native reminder scheduler. Verified on 2026-12-07: on Android, `@capacitor/preferences` stores data in a SharedPreferences file named after its `group`, and the background runner's `CapacitorKV` uses a SharedPreferences file named after the runner `label`.

## Decision

- Preferences `group` and runner `label` are both `binday`, so all three parts share one SharedPreferences file on Android.
- The whole state is one JSON document under the key `state`, with a `schemaVersion` and migration functions in the core (`migrate(v1 → v2)`), so updates never lose user settings.
- Writes are whole-document replacements by a single function in the core; the app and the runner never run at the same time in practice, and the runner re-reads state at the start of each run.
- No personal data leaves the phone except the coordinates sent once to swisstopo and Basel open data, and the zone sent to Basel open data during checks.

## Alternatives considered

| Option | Why not |
|---|---|
| SQLite | Overkill for one small document (a few hundred pickups). |
| IndexedDB / localStorage | Not readable by the background runner or native code. |
| Passing settings to the runner with `dispatchEvent` | Works on both platforms but adds a sync step that can fail silently; kept as the iOS fallback. |

## Consequences

- Simple, inspectable storage; easy to export for bug reports.
- On iOS the key layout differs (Preferences prefixes keys with the group); the storage adapter will handle it when iOS is added.
