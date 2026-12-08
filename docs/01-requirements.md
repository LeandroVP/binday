# Requirements — binday v1

| | |
|---|---|
| **Status** | Change request in review (#24) — v1.1 approved in PR #20 |
| **Product owner** | LeandroVP |
| **Version** | 1.2 draft — 2026-12-08 (change request #24, see section 12) |
| **Related** | Issue #1 · Milestone *M1 Discovery & Design* |

## 1. Vision

Never miss a waste collection again. You set up your address, waste types and reminder times **once**, and your phone reminds you before every pickup — this year, next year and the years after — without you opening the app again.

The app is free, open source and has no account. Reminders are sent as push notifications by binday's own small backend, which stores only what it needs to send them: no name, no address, no tracking. It is built to Google Play standards from day one.

## 2. Problem

In Basel, every waste type (household waste, paper & carton, green waste, metal…) has its own collection days, which depend on the street's collection zone and change every year. Residents look them up in a PDF or on the canton's website and often forget. Missing a paper collection means storing it for weeks.

## 3. Target user

### Primary persona: "Basel tenant"

- Lives in a flat in the city of Basel, uses an Android phone daily.
- Knows roughly which days are collection days but forgets, especially for less frequent collections (paper & carton every few weeks).
- Does not want another account, ads or a complicated app. Wants to "set it and forget it".

## 4. Scope

### 4.1 In scope (v1)

| # | Capability |
|---|---|
| S1 | Search a Swiss address and select it (one address per installation) |
| S2 | Collection dates for addresses in the **city of Basel** |
| S3 | Choose the waste types to be reminded about |
| S4 | One or more reminders per waste type, each with a day offset and a time |
| S5 | Reminders delivered as push notifications from binday's backend, also when the app is closed and after a restart |
| S6 | The backend keeps collection dates up to date, including next year's, without user interaction |
| S7 | Home screen with the next pickup per selected waste type |
| S8 | Export the upcoming pickups to the phone calendar (.ics) |
| S9 | German and English user interface |
| S10 | Android app, free, distributed **only through Google Play**; v1 is released on the **internal testing** track |
| S11 | "Delete my data": removes everything stored about the installation on the backend |

### 4.2 Out of scope (v1) — candidates for later

- iOS app (same code base; requires a paid Apple developer account)
- Other municipalities (Zurich, St. Gallen first — official open data exists), including Riehen and Bettingen
- Several addresses per installation
- Full calendar / list view of all pickups
- Public release on Google Play (requires a 14-day closed test with at least 12 testers first)
- F-Droid (not possible: push requires Google Play services)
- French and Italian

## 5. User stories and acceptance criteria

Each story maps to a GitHub issue. **AC** = acceptance criterion.

### US-1 Set up my address (#7)

> As a Basel resident, I want to find my address by typing it, so that the app knows my collection zone.

- **AC1** After typing at least 3 characters, address suggestions from the official Swiss address register appear within 1 second on a normal mobile connection.
- **AC2** Selecting a suggestion stores the address on the phone and determines its collection zone. Only the zone (not the address) is sent to binday's backend.
- **AC3** If the address is outside a supported municipality, the app says so clearly, names the supported municipalities and lets me pick another address. Nothing else is stored.
- **AC4** If there is no internet connection, the app says so and offers to retry.

### US-2 Choose waste types (#10)

> As a user, I want to choose which waste types I'm reminded about, so that I only get relevant notifications.

- **AC1** The app shows the waste types collected in my zone, with clear names and icons.
- **AC2** I can select one or more types; at least one is required to continue.
- **AC3** I can change the selection later in settings; reminders are updated immediately.

### US-3 Configure several reminders per type (#11)

> As a user, I want one or more reminders per waste type at the times that suit me, for example the evening before at 20:00 **and** the same morning at 07:00.

- **AC1** Each reminder has a **day offset** — same day, 1 day before, 2 days before, 1 week before — and a **time** (hh:mm).
- **AC2** I can add, edit and delete reminders per waste type; there is no fixed upper limit in the UI.
- **AC3** A new waste type gets a default reminder: **1 day before at 19:00**.
- **AC4** I can copy the reminders of one waste type to all other selected types.

### US-4 Receive reminders (#12)

> As a user, I want a phone notification at each configured time, even when the app is closed.

- **AC1** When the phone is online, a notification is shown at the configured time (±1 minute), in Swiss local time, including across daylight-saving changes.
- **AC2** The notification states the waste type and the pickup day, e.g. *"Paper & carton collection tomorrow, Tue 8 Dec"*.
- **AC3** Notifications continue after the phone is restarted and after the app is updated.
- **AC4** Tapping a notification opens the app's home screen.
- **AC5** If the user denies notification permission, the app explains why it is needed and how to enable it.
- **AC6** No notification is sent for a pickup date that is in the past.
- **AC7** If the phone is offline at the configured time, the reminder is shown as soon as it is back online, but not after 12:00 on the pickup day.

### US-5 Set once, notified forever (#13, #9, #17)

> As a user, I don't want to open the app again once it is configured; it should pick up next year's dates by itself.

- **AC1** binday's backend checks the official data for new or changed collection dates once a day. The phone does no background work.
- **AC2** When new dates are found (e.g. next year's), reminders for them are sent automatically using the existing settings.
- **AC3** If known dates end within **two weeks** and no new dates are published yet, the user gets **one** notification explaining that binday keeps checking. The home screen shows the same information.
- **AC4** If the daily data check fails, the maintainers are alerted automatically (not the user).

### US-6 See what's next (#14)

> As a user, I want to see the next pickup for each of my waste types, so that I can check that everything is set up correctly.

- **AC1** The home screen lists each selected waste type with its next pickup date and the configured reminders.
- **AC2** The home screen shows the address and the date until which collection dates are known.
- **AC3** The home screen works offline with the last known data.

### US-7 Export to calendar (#15)

> As a user, I want to add my pickups to my calendar app.

- **AC1** Export creates an .ics file with all known upcoming pickups of the selected waste types.
- **AC2** The file is offered through the Android share sheet (e.g. Google Calendar, email, files).

### US-8 Language (#6)

> As a user, I want to use the app in German or English.

- **AC1** On first start, the app uses German if the phone language is German, otherwise English.
- **AC2** The language can be changed in settings and is applied immediately.
- **AC3** Waste-type names, notifications and dates are translated and formatted for the chosen language.

### US-9 Settings, transparency and privacy (#16)

> As a user, I want to change my setup and understand where the data comes from.

- **AC1** Settings allow: change address, change waste types and reminders, language, export, about, delete my data.
- **AC2** "About" shows the app version, the open-source license, a link to the repository and the data attributions (Kanton Basel-Stadt, CC BY 4.0; © swisstopo).
- **AC3** A privacy policy is linked from the app and published on the project website. It lists exactly what the backend stores, where (Switzerland) and for how long.
- **AC4** "Delete my data" asks for confirmation, deletes the installation's data on the backend, stops all reminders and returns the app to the welcome screen.

## 6. Non-functional requirements

| ID | Category | Requirement |
|---|---|---|
| NF1 | Cost | Running cost **CHF 0 expected**: the backend stays within Firebase's no-cost quotas. Cost protection in three layers, all set to the **lowest amounts possible**: (1) instant hard limits in code and configuration (instance caps, rate limits, App Check, security rules); (2) Firebase spend cap on Cloud Functions, which pauses them until the next month; (3) automatic billing shut-off for the whole project. Billing-based layers react with a reporting delay (minutes to hours), so layer 1 is what stops cost immediately. One-time: Google Play developer account (done). GitHub features are free for this public repository. |
| NF2 | Privacy | No account, no analytics, no tracking, no ads. The backend stores only a pseudonymous installation ID, its push token, collection zone, selected waste types, reminder rules and language; never the address or coordinates. Data is stored in Switzerland (Zurich), deleted on request (S11) and automatically when the app is uninstalled or inactive. GDPR / Swiss FADP compliant by design. |
| NF3 | Reliability | Reminders arrive with the app closed and after a reboot or app update. Backend failures are detected and alerted automatically. The phone keeps its settings and re-registers them automatically whenever the backend has lost or does not know them (e.g. after a billing shut-off), without user action. |
| NF4 | Offline | After setup, the app's screens work offline with the last known data. Reminders need an internet connection (US-4 AC7). |
| NF5 | Battery & data | The app does no background work; push messages are delivered by Google Play services. |
| NF6 | Platform | Android 8.0 (API 26) or newer with Google Play services. The code base must allow an iOS build later without rewriting. |
| NF11 | Store compliance | Meets all current Google Play requirements from the first build: target API level, app bundle, no restricted permissions, data safety declaration, privacy policy, Play App Signing compatible. No store-specific exemptions or workarounds. |
| NF12 | Security | The backend accepts requests only from genuine, unmodified binday installations on genuine Android devices (Firebase App Check with Play Integrity in its default, strictest configuration: app recognised by Google Play, genuine device); each installation can read and change only its own data; per-installation rate limits; secrets never ship in the app. |
| NF13 | Operability | Backend errors, failed data checks and cost thresholds raise alerts to the maintainers. |
| NF7 | Accessibility | WCAG 2.1 AA contrast, touch targets ≥ 48 dp, screen-reader labels, supports system font scaling. |
| NF8 | Performance | Cold start to home screen < 2 s on a mid-range phone. |
| NF9 | Quality | Scheduling and data logic covered by automated tests; every change goes through a pull request with a green CI. |
| NF10 | Open source | MIT license, public repository, data attributions shown in the app. |

## 7. Data sources

| Purpose | Source | License / terms |
|---|---|---|
| Address search | swisstopo geo.admin.ch search API | Free, fair use, attribution "© swisstopo" |
| Collection zones and dates, Basel | Kanton Basel-Stadt open data, datasets 100095 (zones) and 100096 (dates), read by binday's backend | CC BY 4.0 |
| Push delivery | Firebase Cloud Messaging (Google) | Free; requires Google Play services on the phone |

## 8. Risks and constraints

| Risk | Impact | Mitigation |
|---|---|---|
| Basel's open data currently ends on **2026-12-31**; the 2027 dates are not published there yet (last year's update came in May). | No reminders in early 2027. | Repository holds supplement files transcribed from the official PDF calendar, published on GitHub Pages. The backend's daily check detects when the open data is updated; US-5 AC3 informs the user. |
| Phone offline at reminder time. | Late reminder. | Delivered on reconnect until noon of the pickup day (US-4 AC7). |
| Unexpected cloud costs (bug or abuse). | Bill to the product owner. | Three layers (NF1); only layer 1 acts instantly, billing-based layers lag. |
| Automatic billing shut-off triggers. | All reminders stop; Google warns resources may be deleted irretrievably; billing must be re-enabled by hand. | Product owner's accepted risk (D7). Server code is redeployed from GitHub; phones re-register their settings automatically (NF3). Runbook in the repository. |
| The Firebase spend cap is a Preview feature. | May change without notice. | Layers 1 and 3 do not depend on it; re-checked before each release. |
| A public release requires a closed test with 12 real testers opted in for 14 days. | No public listing until testers are found. | v1 uses internal testing, which has no such requirement; testers can be recruited later, e.g. from Basel community channels. |
| Phones without Google Play services (e.g. recent Huawei). | No reminders. | Not supported; stated in the README. |
| Data source changes its format or endpoint. | No new dates. | Automated tests against recorded data; failing daily check alerts the maintainers; supplement files as fallback. |

## 9. Decisions from review

| # | Question | Decision |
|---|---|---|
| D1 | Final app name (issue #2) | **binday** |
| D2 | Are paper and carton collected together in Basel? | Yes. Shown as one waste type, **"Paper & carton"**. |
| D3 | Default reminder for a newly selected waste type | **1 day before at 19:00** |
| D4 | How often to check for new dates | ~~Daily, only from two weeks before the last known date~~ **Superseded by D5:** the backend checks once a day all year (one request per day for all users, no phone involved), which also picks up corrections such as holiday shifts. The two-week rule stays for the "not published yet" notification (US-5 AC3). |
| D5 | How reminders are delivered | Push notifications sent by binday's backend on Firebase, Zurich region (2026-12-08) |
| D6 | Distribution | ~~APK on GitHub Releases~~ **Google Play only**: v1 on the internal testing track; a public release (after a 14-day closed test with at least 12 testers) is a later decision (2026-12-08) |
| D7 | Cost protection | Three layers at the lowest amounts possible: instant limits in code, Cloud Functions spend cap, project billing shut-off; data-deletion risk of the shut-off accepted (2026-12-08) |
| D8 | Abuse protection | Firebase App Check with Play Integrity from the first build, default strict configuration (Play-recognised app, genuine device); development builds use the App Check debug provider (2026-12-08) |

## 10. Success criteria for v1

- The product owner uses the app, installed from Google Play's internal testing track, on their own phone for a full month without missing a collection.
- The switch from 2026 to 2027 dates happens without opening the app.
- Running cost CHF 0 (within free quotas).

## 11. Glossary

| Term | Meaning |
|---|---|
| Collection zone | Area of Basel with the same collection days (zones A–H) |
| Pickup | One collection of one waste type on one date |
| Reminder rule | Day offset + time, attached to a waste type |
| Coverage | The last date for which collection dates are known |
| Supplement file | Collection dates maintained in this repository when the open data is not yet updated |
| Backend | binday's server side on Firebase: stores installations' reminder settings, keeps collection dates up to date and sends the push notifications |
| Push token | Identifier issued by Firebase Cloud Messaging that lets the backend send notifications to one installation |

## 12. Change log

| Version | Date | Change |
|---|---|---|
| 1.0 | 2026-12-07 | First draft |
| 1.1 | 2026-12-07 | Review round 1: two-week rule, decisions D1–D4 (PR #20) |
| 1.2 | 2026-12-08 | Change request #24: reminders sent as push from a backend; distribution only through Google Play; S5, S6, S10, S11; US-4 AC1/AC7, US-5, US-9 AC1/AC3/AC4; NF1–NF6, NF11–NF13; risks; D4 superseded, D5–D8 |
