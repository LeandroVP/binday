# ADR-0006: Collection data pipeline and supplement files

- **Status:** Accepted
- **Date:** 2026-12-08
- **Requirements:** S6, US-5 AC1–AC4; decisions D4 (superseded by D5)

## Context

Basel's open dataset currently ends on 31 December 2026; the canton publishes the next year's calendar as a PDF before the open data is updated (last year: May). Dates can also change during the year (e.g. holiday shifts).

## Decision

1. **Daily data job** (scheduled function, 04:30 Europe/Zurich): for each provider, fetch all future pickups, validate them, merge supplement data, and write one Firestore document per zone (`zones/{providerId}_{zone}`) only when its content changed.
2. **Supplement files** in the repository: `data/basel/<year>.json` with the dates transcribed from the official calendar for periods the open data does not cover yet. They are validated against a JSON schema in CI, reviewed in a PR like code, and **deployed with the backend**. Merge rule: official open data wins; supplement dates are used only after the open data's last date.
3. **"Not published yet":** when a zone's last known date is less than two weeks away and no newer data exists, the job sends one push to each installation in that zone (US-5 AC3); the installation records that it was told for that date.
4. **Failures** (fetch error, invalid data, unknown labels, zone list changed) keep the last good data and raise an alert to the maintainers ([ADR-0015](0015-monitoring-and-alerting.md)).
5. **Coverage watch:** when the open data ends within 60 days and no supplement exists for the following year, the job raises a maintainer alert *"prepare Basel supplement for YYYY"*; when the open data covers a year that a supplement covers, it raises *"retire supplement"*.

## Amendment 2026-12-14

Implemented in #9 (`functions/src/data-job.ts`):

- A zone document carries a `contentHash`; the job rewrites a zone only when its hash changes.
- When a source has no future dates left (the open data has ended), the stored zone documents stay as they are, so the app still knows the coverage.
- The coverage alert (`supplement_needed`) names the year after the earliest zone end and fires when that end is 60 days away or less. A supplement that the open data has fully caught up with raises `supplement_redundant`.
- Supplement files are copied into the function bundle by the build and validated by the unit tests (`data/` must contain only valid files).
- Inactive installations (270 days) are removed by the same job. The dispatcher heartbeat belongs to #32 and the "not published yet" notice to #17.

## Consequences

- Corrections and next year's dates reach every user within a day, with one request per provider per day.
- Some manual work per year when the open data is late: transcribing the calendar into a supplement file via PR.
- The phone receives dates only through binday's API ([ADR-0008](0008-api-and-security.md)).
