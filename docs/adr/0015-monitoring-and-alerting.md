# ADR-0015: Monitoring and alerting

- **Status:** Accepted
- **Date:** 2026-12-08
- **Requirements:** NF13, US-5 AC4

## Context

Verified 2026-12-08: Error Reporting is free and notifies by e-mail about new and regressed errors; Cloud Logging includes 50 GiB per month; Cloud Monitoring alert policies become billable from September 2027 (no free allowance), which conflicts with the lowest-possible budget ([ADR-0010](0010-cost-protection.md)).

## Decision

- **All problems are logged as errors** with a stable error type, so Error Reporting groups them and e-mails the maintainers:
  - API: unexpected exceptions, invalid data from the database.
  - Dispatcher: failed FCM sends other than `UNREGISTERED`.
  - Daily job: data fetch or validation failure, unknown waste-type labels, changed zone list, coverage warnings ("prepare supplement", "retire supplement").
  - **Heartbeat check** in the daily job: an error if any minute of the last 24 hours has no completed dispatcher run (detects a stopped scheduler).
- **Budget e-mails** at 50 % and 90 % (free) before the billing shut-off.
- A **health endpoint** (`GET /v1/health`) returns data coverage and the last dispatcher run, for the post-deploy smoke test and manual checks.
- Runbooks in `docs/runbooks/`: data source failure, supplement preparation, billing shut-off recovery.

## Consequences

- Monitoring costs nothing.
- If both scheduled functions stop together (e.g. billing shut-off), the budget e-mails are the signal.
