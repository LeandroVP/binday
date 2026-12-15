# Architecture — binday v1

| | |
|---|---|
| **Status** | In review |
| **Related** | Issue #4 · [Requirements v1.2](01-requirements.md) · [UX](02-ux/README.md) · [Decision records](adr/README.md) |

## 1. Summary

binday is an Ionic/Angular app for Android, distributed through Google Play, with a small **Firebase backend in Zurich**. The app collects the user's choices once; the backend keeps Basel's collection dates up to date and, every minute, sends the reminders that are due as **push notifications** through Firebase Cloud Messaging. The phone schedules nothing and does no background work. The backend stores only a pseudonymous installation record: zone, waste types, reminder rules, language and push token, never the address.

```mermaid
flowchart LR
  User((User)) -->|sets up once| App
  subgraph Phone["Android phone"]
    App[binday app<br/>Angular + Ionic + Capacitor]
  end
  App -->|address search| Swisstopo[swisstopo API]
  App -->|zone lookup by coordinates| BaselZones[Basel open data<br/>zones]
  App <-->|HTTPS API, App Check + anonymous ID| API
  subgraph Firebase["Firebase project, europe-west6 Zurich"]
    API[API functions]
    Dispatcher[Dispatcher<br/>every minute]
    Daily[Daily data job]
    DB[(Firestore)]
    API --> DB
    Dispatcher --> DB
    Daily --> DB
  end
  Daily -->|all zones, daily| BaselDates[Basel open data<br/>dates]
  Dispatcher --> FCM[Firebase Cloud Messaging]
  FCM -->|notification| User
  subgraph GitHub
    Repo[Repository<br/>code + supplement data]
    Actions[GitHub Actions<br/>CI, deploy, release]
  end
  Actions -->|deploy| Firebase
  Actions -->|upload AAB| Play[Google Play<br/>internal testing]
  Play -->|install, update| App
```

## 2. Drivers

| Driver | Source | Decision |
|---|---|---|
| Set once, reminders forever, Google Play compliant | US-5, NF11, D5 | Server-sent push ([ADR-0003](adr/0003-server-sent-push-reminders.md)) |
| Data in Switzerland, CHF 0 expected | NF1, NF2 | Firebase in europe-west6 ([ADR-0004](adr/0004-firebase-zurich.md)) |
| Only genuine installations, each sees only itself | NF12, D8 | API with App Check + anonymous identity ([ADR-0008](adr/0008-api-and-security.md)) |
| Lowest possible cost cap | D7 | Three layers ([ADR-0010](adr/0010-cost-protection.md)) |
| Basel now, more cities later; address stays on the phone | S2, US-1 AC2 | Providers split between phone and backend ([ADR-0005](adr/0005-schedule-providers.md)) |
| Basel data ends 2026-12-31 | Risk | Daily data job + supplement files ([ADR-0006](adr/0006-collection-data-pipeline.md)) |

## 3. Components

```mermaid
flowchart TB
  subgraph AppC["app/ — Ionic Angular"]
    Screens[Screens: onboarding, home,<br/>reminders, settings, about]
    Store[AppStore: local state,<br/>sync, retry]
    Native[Capacitor plugins: Firebase auth,<br/>App Check, messaging; preferences,<br/>filesystem, share]
  end
  subgraph Shared["shared/ — TypeScript, used by app and backend"]
    Types[Types and schemas]
    Providers[Providers: Basel resolver + source]
    Rules[Rule keys and due-reminder logic]
    Texts[Notification texts EN/DE]
  end
  subgraph Fn["functions/ — Cloud Functions 2nd gen, Node 24"]
    Api[api: installation, zones, health]
    Disp[dispatcher: every minute]
    Job[daily: data, notices, clean-up, heartbeat]
    Kill[billing shut-off: budget Pub/Sub]
  end
  Screens --> Store --> Native
  Store --> Shared
  Fn --> Shared
```

| Component | Responsibility |
|---|---|
| **App** | UX screens; local state as the source of truth for settings; sync with the API; zone resolution; Home and calendar export from cached dates; shows reminders received while the app is open as an in-app banner. |
| **Shared package** | Everything both sides must agree on: types, validation schemas, waste types, providers, rule keys, Swiss time handling, notification texts. |
| **API** | `PUT`/`DELETE /v1/installation`, `GET /v1/zones/{providerId}/{zone}`, `GET /v1/health`; verifies App Check and identity, validates, rate-limits ([ADR-0008](adr/0008-api-and-security.md)). |
| **Dispatcher** | Every minute: finds due reminders from rule keys and zone dates, sends via FCM, removes dead tokens ([ADR-0007](adr/0007-reminder-dispatch.md)). |
| **Daily job** | Updates zone dates and supplements, "not published yet" notices, inactivity clean-up, coverage warnings, dispatcher heartbeat ([ADR-0006](adr/0006-collection-data-pipeline.md), [ADR-0015](adr/0015-monitoring-and-alerting.md)). |
| **Billing shut-off** | Disables billing when the budget is exceeded ([ADR-0010](adr/0010-cost-protection.md)). |

### Repository layout

```text
app/          Ionic Angular app (Capacitor Android project in app/android)
functions/    Cloud Functions: api, dispatcher, daily, billing-shutoff
shared/       shared TypeScript package
data/basel/   supplement files + JSON schema
docs/         requirements, UX, architecture, ADRs, runbooks, privacy policy (GitHub Pages)
firebase.json firestore.rules firestore.indexes.json
```

## 4. Data model

```mermaid
classDiagram
  class Installation {
    id: string
    fcmToken: string
    tokenUpdatedAt: timestamp
    providerId: string
    zone: string
    wasteTypes: string[]
    rules: ReminderRule[]
    ruleKeys: string[]
    language: string
    appVersion: string
    createdAt: timestamp
    lastSeenAt: timestamp
    notPublishedToldFor: string
  }
  class ReminderRule {
    wasteType: string
    offsetDays: number
    time: string
  }
  class Zone {
    id: string
    providerId: string
    zone: string
    pickups: Pickup[]
    coverageUntil: string
    sourceUpdatedAt: timestamp
  }
  class Pickup {
    date: string
    type: string
    source: string
  }
  class DispatcherState {
    lastCompleted: number
    lockedUntil: number
  }
  class RateLimit {
    id: string
    windowStart: timestamp
    count: number
  }
  Installation --> ReminderRule
  Installation --> Zone : zone
  Zone --> Pickup
```

| Collection | Document ID | Notes |
|---|---|---|
| `installations` | anonymous user ID | `ruleKeys` = `"HH:MM\|offset\|type"` for the dispatcher query |
| `zones` | `{providerId}_{zone}` | One document per zone; a year of Basel pickups is well under the 1 MiB limit |
| `dispatcher` | `state` | Progress of the dispatcher: last completed minute and a lock, so no minute is sent twice and missed minutes are made up |
| `rateLimits` | anonymous user ID | Fixed-window counter |

On the phone, one JSON document in Preferences holds the address, zone, waste types, rules, language, cached dates and sync state ([ADR-0011](adr/0011-app-state-and-sync.md)).

## 5. Key flows

### 5.1 Setup

```mermaid
sequenceDiagram
  autonumber
  participant App
  participant Swisstopo
  participant Basel as Basel open data
  participant Firebase as Firebase Auth / App Check / FCM
  participant API as binday API
  App->>Swisstopo: search "steinenvorstadt 12"
  Swisstopo-->>App: suggestions with coordinates and BFS number
  App->>Basel: zone at point (dataset 100095)
  Basel-->>App: zone B
  App->>API: GET /v1/zones/basel/B
  API-->>App: waste types, pickups, coverage
  Note over App: user chooses waste types and reminders
  App->>Firebase: anonymous sign-in, App Check token, notification permission, FCM token
  App->>API: PUT /v1/installation (zone, types, rules, language, token)
  API-->>App: 200 — reminders active
```

### 5.2 Reminder dispatch

```mermaid
sequenceDiagram
  autonumber
  participant Scheduler as Cloud Scheduler
  participant D as Dispatcher
  participant DB as Firestore
  participant FCM
  participant Phone
  Scheduler->>D: every minute
  D->>DB: take the lock in dispatcher/state, continue after the last completed minute
  D->>DB: zones collecting on today, +1, +2, +7 days
  D->>DB: installations where ruleKeys array-contains-any due keys
  D->>D: keep matching zones, merge per installation, render text
  D->>FCM: send (HIGH, channel reminders, TTL until 12:00 pickup day, tag)
  FCM-->>Phone: notification
  FCM-->>D: UNREGISTERED tokens
  D->>DB: delete dead installations, mark run done
```

### 5.3 Daily data job

See [user flow 5](02-ux/user-flows.md#5-set-once-notified-forever-daily-data-check) and [ADR-0006](adr/0006-collection-data-pipeline.md).

## 6. External interfaces

| Interface | Called by | Request |
|---|---|---|
| swisstopo search | App | `GET api3.geo.admin.ch/rest/services/api/SearchServer?searchText=…&type=locations&origins=address&sr=4326&limit=10` (≥ 3 chars, debounced) |
| Basel zones | App | `GET data.bs.ch/api/explore/v2.1/catalog/datasets/100095/records?where=intersects(geo_shape, geom'POINT(lon lat)')` |
| Basel dates | Daily job | `GET data.bs.ch/api/explore/v2.1/catalog/datasets/100096/exports/json?where=termin>=date'YYYY-MM-DD'&select=termin,art,zone` |
| FCM HTTP v1 | Dispatcher, daily job | Admin SDK `messaging().send()` |
| Google Play Developer API | CI release workflow | Upload AAB to internal testing |

## 7. Cross-cutting concerns

| Concern | Approach | Reference |
|---|---|---|
| Security | App Check + verified anonymous identity on every request; deny-all Firestore rules; schema validation; rate limits; least-privilege service accounts | [ADR-0008](adr/0008-api-and-security.md) |
| Privacy | Address on the phone only; data inventory, retention and deletion; Zurich region; no tokens or coordinates in logs | [ADR-0009](adr/0009-data-protection.md) |
| Cost | Instant limits, functions spend cap, billing shut-off; all at the lowest amounts | [ADR-0010](adr/0010-cost-protection.md) |
| Reliability | Exactly-once dispatch per minute with catch-up; automatic re-registration from phones; TTL for offline delivery | [ADR-0007](adr/0007-reminder-dispatch.md), [ADR-0011](adr/0011-app-state-and-sync.md) |
| Time | Swiss wall-clock rules with explicit DST handling; dates as `YYYY-MM-DD` local dates | [ADR-0007](adr/0007-reminder-dispatch.md) |
| Monitoring | Errors to Error Reporting with e-mail; dispatcher heartbeat; health endpoint; runbooks | [ADR-0015](adr/0015-monitoring-and-alerting.md) |
| Accessibility | Ionic components with labels; TalkBack on the device checklist; font scaling to 200 % | NF7 |
| Store compliance | AAB, target API, standard permissions only, data safety form, privacy policy | [ADR-0014](adr/0014-google-play-distribution.md) |

## 8. Delivery pipeline

```mermaid
flowchart LR
  PR[Pull request] --> CI{ci: lint, unit, emulator,<br/>e2e, Android build}
  CI -->|green| Review[Product owner review]
  Review -->|merge| Main[main]
  Main --> Deploy[Deploy backend<br/>Workload Identity Federation]
  Deploy --> Smoke[Health check]
  Main --> Tag[tag vX.Y.Z]
  Tag --> Release[Build signed AAB → Play internal testing]
```

## 9. Risks

| Risk | Mitigation |
|---|---|
| FCM delivery delays on some devices | High priority, visible notifications only; measured on the product owner's phone in the first feature PR |
| Billing shut-off stops all reminders | Runbook; automatic re-registration from phones; budget e-mails before shut-off |
| Spend cap is a Preview feature | Layers 1 and 3 are independent of it |
| Firebase device plugins' Capacitor 9 release pending | Current release declares compatibility; adopt 9.0 when published |
| Deploy with Workload Identity Federation lacks a Firebase-specific guide | Standard Google credentials; options brought to the product owner if blocked |
| Basel data source changes | Validation, fixtures, daily job alerts, supplement files |

## 10. Decisions

See the [decision log](adr/README.md) for all fifteen ADRs.
