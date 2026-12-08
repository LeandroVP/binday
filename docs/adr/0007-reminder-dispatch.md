# ADR-0007: Reminder dispatch every minute, computed from current settings

- **Status:** Accepted
- **Date:** 2026-12-08
- **Requirements:** US-4 AC1–AC7, NF3

## Context

Each installation has rules like "paper, 1 day before, 19:00". Reminders must reflect the latest settings and data at send time, be sent once, be correct across daylight-saving changes, and stay within Firestore's free read quota.

## Decision

**Rule keys.** When the app saves its settings, the backend stores, per installation, `ruleKeys`: one string `"{HH:MM}|{offsetDays}|{wasteType}"` per rule (e.g. `"19:00|1|paper"`).

**Every minute** (scheduled function, `* * * * *`, Europe/Zurich):

1. Take the current Swiss wall-clock minute *t* (date and HH:MM), using a time-zone library on the server.
2. For each offset in {0, 1, 2, 7}: target date = date(*t*) + offset; collect the waste types that any zone collects on that date.
3. Query installations with `ruleKeys array-contains-any` the matching keys (≤ 30 keys per query; split if more), then keep only those whose zone actually collects that type on the target date.
4. Merge everything due for one installation into **one** notification, rendered in its language ("Household waste & paper tomorrow").
5. Send through FCM: notification message, `android.priority: HIGH`, channel `reminders`, `android.ttl` until 12:00 on the pickup day (US-4 AC7), `android.notification.tag` = pickup date + minute, so a duplicate replaces rather than adds a notification.
6. Tokens reported as `UNREGISTERED` are removed ([ADR-0009](0009-data-protection.md)).

**Exactly-once per minute.** Each run creates a `runs/{minute}` document first (create fails if it exists). Cloud Scheduler delivers at least once; a second run for the same minute stops. A run that did not complete is retried by the next run (catch-up window of 10 minutes), and the FCM tag prevents visible duplicates. Run documents carry an `expireAt` two days ahead and are removed by a Firestore TTL policy (about 1,440 deletes per day, within the free 20K).

**Daylight saving.** A rule time that does not exist on spring-forward day (02:00–02:59) is sent at 03:00; a time that occurs twice on fall-back day is sent at its first occurrence. Covered by unit tests.

**Cost.** Each minute costs one run document plus the matched installations: about 1,500 reads per day plus the reminders actually sent, well under the 50K free reads.

## Alternatives considered

| Option | Trade-off |
|---|---|
| Pre-computed send queue (one document per future reminder) | Many writes on every settings or data change, and queued entries can go stale. |
| One Cloud Task per reminder | Precise, but tasks must be cancelled and re-created on every change, with name-reuse limits. |

## Consequences

- Settings changes take effect at the next minute; no queue to reconcile.
- Delivery precision: scheduler start (seconds) + FCM high-priority delivery; target ±1 minute when the phone is online.
