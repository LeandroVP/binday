# ADR-0003: Reminders are sent by the backend as push notifications

- **Status:** Accepted
- **Date:** 2026-12-08
- **Requirements:** S5, S6, US-4, US-5, NF3, NF5, NF11; decision D5

## Context

Users configure binday once. Reminders must arrive at the configured minute for years, survive restarts and app updates, change immediately when the user edits them, and continue automatically when next year's dates are published. The app must meet Google Play policy without special permissions.

## Decision

- The **backend** knows each installation's collection zone, waste types, reminder rules and language ([ADR-0009](0009-data-protection.md) lists exactly what is stored).
- Every minute, the backend determines which reminders are due and sends them through **Firebase Cloud Messaging** (FCM) as notification messages ([ADR-0007](0007-reminder-dispatch.md)).
- The phone receives and displays them through Google Play services. It schedules nothing and does no background work.
- The backend keeps collection dates current with a daily data job ([ADR-0006](0006-collection-data-pipeline.md)); new dates are used by the next dispatch without any action on the phone.

## Alternatives considered

| Option | Trade-off |
|---|---|
| On-device alarms with the "Alarms & reminders" permission and a background job for new dates | Works offline, but needs an extra permission step, relies on background jobs that some manufacturers stop, and needs native alarm code on each platform. |

## Consequences

- No exact-alarm permission, no background job, no native scheduling code; the same mechanism works on iOS later.
- Reminders need an internet connection around the reminder time; FCM stores messages for offline phones until their TTL (US-4 AC7).
- The phones need Google Play services.
- binday operates a backend: monitoring ([ADR-0015](0015-monitoring-and-alerting.md)), cost protection ([ADR-0010](0010-cost-protection.md)) and data protection ([ADR-0009](0009-data-protection.md)) become part of the product.
