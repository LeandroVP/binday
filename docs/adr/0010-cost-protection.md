# ADR-0010: Cost protection in three layers

- **Status:** Accepted
- **Date:** 2026-12-08
- **Requirements:** NF1, NF3; decision D7

## Context

Expected cost is CHF 0. The product owner wants any cost stopped as early as possible. Verified 2026-12-08: budget alerts do not cap spending; billing-based controls react with a reporting delay (minutes for spend caps, hours for budget notifications); disabling billing stops all services and "resources might be irretrievably deleted".

## Decision

| Layer | Mechanism | Reacts |
|---|---|---|
| 1. Hard limits | `maxInstances` and timeouts on every function; per-installation rate limits in the API; App Check and authentication on every request ([ADR-0008](0008-api-and-security.md)); Firestore rules deny all direct client access | Immediately |
| 2. Spend cap | Firebase spend cap on Cloud Functions at the lowest amount the console accepts; pauses functions until the next month (Preview feature) | Minutes |
| 3. Billing shut-off | Budget for the project at the lowest amount the console accepts, publishing to Pub/Sub; a function disables billing for the project when actual cost reaches 100 % (Google's documented pattern) | Hours |

Budget e-mails at 50 % and 90 % go to the product owner before layer 3 acts.

**Recovery runbook** (`docs/runbooks/billing-shutoff.md`): re-enable billing, redeploy the backend from `main` with the CI deploy workflow, verify the health check. Phones re-register their settings automatically on their next start or app resume (NF3, [ADR-0011](0011-app-state-and-sync.md)).

## Consequences

- The product owner can never receive a large bill; the accepted trade-off is that a budget breach stops all reminders until billing is re-enabled, and resources may need to be recreated.
- The spend cap is a Preview feature; layers 1 and 3 do not depend on it.
