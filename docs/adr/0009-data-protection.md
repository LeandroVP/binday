# ADR-0009: Data protection — what is stored, where, and for how long

- **Status:** Accepted
- **Date:** 2026-12-08
- **Requirements:** NF2, S11, US-9 AC3–AC4, NF11 (Play data safety)

## Decision

### Data inventory

| Data | Where | Purpose | Retention |
|---|---|---|---|
| Address, coordinates | Phone only | Show the address, resolve the zone | Until the user changes the address or deletes the app |
| Anonymous user ID (Firebase Auth) | Backend | Identify the installation | Until deletion (below) |
| FCM token | Backend | Send reminders | Replaced on refresh; deleted with the installation |
| Zone, waste types, reminder rules, language, app version | Backend (`installations/{uid}`) | Compute and render reminders | Until deletion |
| `lastSeenAt`, `notPublishedToldFor` | Backend | Clean-up, avoid repeated notices | Until deletion |
| Collection dates per zone | Backend + phone cache | Public open data | Replaced daily |

### Deletion

- **On request:** "Delete my data" (S11) calls the API, which deletes the installation document and the anonymous Auth user; the app then deletes its local state and returns to Welcome.
- **On uninstall:** when FCM reports the token as `UNREGISTERED`, the installation and its Auth user are deleted.
- **Inactivity:** the app confirms its registration at most once a day when opened; installations without contact for 270 days are deleted by the daily job.

**Logging:** logs contain installation IDs and error details, never tokens, coordinates or addresses. Log retention follows Cloud Logging's default (30 days).

**Location:** all backend data in europe-west6 (Zurich). FCM is a Google service operated globally; it receives only the token and the notification text.

**Documents:** a privacy policy (EN/DE) on the project website lists this table; the Play data safety form declares "app activity: other — reminder settings", "device or other IDs", not shared, deletable by the user.

## Consequences

- No personal identifiers beyond pseudonymous IDs leave the phone.
- Uninstalled installations disappear automatically; no manual clean-up.
