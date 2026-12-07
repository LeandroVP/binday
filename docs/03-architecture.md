# Architecture — binday v1

| | |
|---|---|
| **Status** | In review |
| **Related** | Issue #4 · [Requirements](01-requirements.md) · [UX](02-ux/README.md) · [Decision records](adr/README.md) |

## 1. Summary

binday is an Ionic/Angular app packaged for Android with Capacitor. It has **no backend**: the phone reads public open data directly, keeps all state in one JSON document on the device, and delivers reminders with Android alarms. A daily background job and a small native reminder scheduler make it work for years without the user opening the app. GitHub provides the only infrastructure: CI, a weekly data watch, static supplement data on Pages, and releases.

```mermaid
flowchart LR
  User((User)) -->|sets up once| App
  subgraph Phone["Android phone"]
    App[binday app<br/>Angular + Ionic]
    Job[Background job<br/>daily]
    Sched[Reminder scheduler<br/>native, Kotlin]
    State[(State document)]
    OS[Android alarms &<br/>notifications]
    App --> State
    Job --> State
    State --> Sched
    Sched --> OS
    OS -->|notification| User
  end
  App -->|address search, once| Swisstopo[swisstopo API]
  App -->|zone & dates| Basel[Basel open data API]
  Job -->|only 2 weeks before data ends| Basel
  Job -->|only 2 weeks before data ends| Pages[GitHub Pages<br/>supplement data]
  subgraph GitHub
    Pages
    Watch[data-watch<br/>weekly workflow] -->|opens issues| Issues[Issues]
    Release[GitHub Releases<br/>APK]
  end
  Watch --> Basel
```

## 2. Constraints that shape everything

| Constraint | Source | Consequence |
|---|---|---|
| CHF 0 running cost, no accounts | NF1, NF2 | No backend ([ADR-0003](adr/0003-no-backend.md)) |
| Configure once, reminders forever | US-5 | Background job + native alarms ([ADR-0006](adr/0006-background-refresh.md), [ADR-0007](adr/0007-native-reminder-scheduler.md)) |
| Online checks only in the last two weeks of known data | D4 | Network use gated by the coverage window |
| Basel now, more cities later | S2, 4.2 | Provider interface ([ADR-0004](adr/0004-pluggable-schedule-providers.md)) |
| Basel open data ends 2026-12-31 | Risk | Supplement data + watch ([ADR-0005](adr/0005-supplement-data-on-github-pages.md)) |
| Angular/Ionic skills, iOS later | Owner | Ionic + Capacitor ([ADR-0002](adr/0002-ionic-angular-capacitor-android-first.md)) |

## 3. Components

```mermaid
flowchart TB
  subgraph Angular["Angular app (UI)"]
    Pages2[Pages: onboarding, home,<br/>reminders, settings, about]
    Facade[AppStore<br/>signals, orchestration]
    Adapters[Adapters: StateStorage, Http,<br/>ReminderSchedulerPort, Share]
  end
  subgraph Core["Shared core (pure TypeScript, no framework)"]
    Model[Model & state schema<br/>+ migrations]
    Providers[ScheduleProvider<br/>BaselProvider, Registry]
    Planner[Reminder planner<br/>rules × pickups → plan]
    Refresh[Refresh policy<br/>window, safety nets]
    Time[Swiss time & DST]
    Texts[Notification texts DE/EN]
    Ics[ICS export]
  end
  subgraph Runner["Background runner (JS bundle)"]
    Main[refresh handler]
  end
  subgraph Native["Android (Kotlin)"]
    Plugin[ReminderScheduler plugin]
    Sync[PlanSync]
    Boot[Boot / update receiver]
    Worker[Periodic sync worker 6h]
    Receiver[Alarm receiver → notification]
  end
  Pages2 --> Facade --> Core
  Facade --> Adapters
  Main --> Core
  Adapters --> Plugin --> Sync
  Boot --> Sync
  Worker --> Sync
  Sync --> Receiver
```

| Component | Responsibility | Runs in |
|---|---|---|
| **Core** | All domain logic. No Angular, Capacitor, DOM or `Intl` imports, so it runs in the app, in the background runner and in unit tests. Talks to the outside only through ports (`HttpPort`, `StatePort`, `ClockPort`). | App + runner |
| **Angular app** | Screens from the UX design, `AppStore` (signals) that loads state, calls the core, saves state and asks the scheduler to sync. | WebView |
| **Background runner** | `refresh` handler: load state → maybe check online → re-plan → save ([ADR-0006](adr/0006-background-refresh.md)). | Runner JS engine, daily |
| **ReminderScheduler** | Applies `state.plan` to Android alarms; permission, battery and test helpers ([ADR-0007](adr/0007-native-reminder-scheduler.md)). | Native |

### Source layout

```text
src/
  core/                 shared core (pure TS) — the heart of the app
    model.ts  state.ts  migrations.ts
    providers/ provider.ts registry.ts basel/ (basel.provider.ts, mapping.ts, fixtures/)
    planner/  planner.ts ids.ts
    refresh/  refresh-policy.ts
    time/     swiss-time.ts
    texts/    notification-texts.ts
    ics/      ics.ts
  app/                  Angular app
    store/ app.store.ts
    adapters/ state-storage.ts http.ts reminder-scheduler.ts share.ts
    features/ onboarding/ home/ reminders/ settings/ about/
    shared/   ui components (pickup card, reminder chip, banner…)
  runner/background.ts  runner entry → bundled to assets/runners/background.js
  assets/i18n/en.json de.json
android/app/src/main/java/…/scheduler/   ReminderScheduler plugin, PlanSync, receivers, worker
docs/data/basel/        supplement JSON + index + schema (served by GitHub Pages)
e2e/                    Playwright tests
```

## 4. Data model

```mermaid
classDiagram
  class AppState {
    schemaVersion: number
    language: Language
    address?: ResolvedAddress
    providerId?: string
    zone?: string
    selectedTypes: WasteType[]
    rules: RulesByType
    pickups: Pickup[]
    coverageUntil?: LocalDate
    refresh: RefreshState
    plan: PlannedNotification[]
  }
  class ResolvedAddress {
    label: string
    street: string
    houseNumber: string
    postcode: string
    municipality: string
    bfsNumber: number
    lat: number
    lon: number
  }
  class ReminderRule {
    offsetDays: number
    time: string
  }
  class Pickup {
    date: LocalDate
    type: WasteType
    source: DataSource
  }
  class RefreshState {
    lastAttempt?: Instant
    lastSuccess?: Instant
    notPublishedToldFor?: LocalDate
  }
  class PlannedNotification {
    id: number
    at: number
    title: string
    body: string
    kind: NotificationKind
  }
  AppState --> ResolvedAddress
  AppState --> ReminderRule
  AppState --> Pickup
  AppState --> RefreshState
  AppState --> PlannedNotification
```

`WasteType` is one of `household`, `paper`, `green`, `metal`, `bulky`, `inert`, `chipping` (see the [design system](02-ux/design-system.md#waste-types)). Size: a year of Basel pickups for one zone is a few hundred entries (well under 100 KB).

## 5. Key flows

### 5.1 Setup

```mermaid
sequenceDiagram
  autonumber
  participant UI as App (UI)
  participant Core
  participant Swisstopo
  participant Basel as Basel open data
  participant Sched as ReminderScheduler
  UI->>Swisstopo: search "steinenvorstadt 12"
  Swisstopo-->>UI: suggestions (label, lat/lon, featureId)
  UI->>Swisstopo: building record (featureId) → BFS number
  UI->>Core: registry.find(address) → BaselProvider
  Core->>Basel: zone at point (dataset 100095)
  Core->>Basel: dates for zone from today (dataset 100096) [+ supplement]
  Core-->>UI: zone, types, pickups, coverageUntil
  UI->>Core: plan(pickups, rules, language, now)
  UI->>UI: save state
  UI->>Sched: requestPermission(), sync()
```

### 5.2 Daily background job

```mermaid
stateDiagram-v2
  [*] --> LoadState
  LoadState --> [*]: not configured
  LoadState --> InWindow: coverageUntil − today ≤ 14 days
  LoadState --> Replan: otherwise (no network)
  InWindow --> FetchNew
  FetchNew --> Merge: success
  FetchNew --> RecordFailure: error
  Merge --> Replan
  RecordFailure --> Replan
  Replan --> Save: plan incl. safety nets
  Save --> [*]: native sync applies plan (≤ 6 h)
```

### 5.3 Reminder planning (core)

1. For each selected type, take its future pickups; for each rule compute the Swiss wall-clock time `pickupDate − offsetDays` at `time`, convert to an instant (DST-safe, own implementation of the EU rule: last Sunday of March / October at 01:00 UTC).
2. Drop instants in the past (US-4 AC6).
3. Merge entries at the same instant into one notification (Android throttles alarms that fire together).
4. Render title/body in the stored language ([design system copy](02-ux/design-system.md#copy)).
5. Add safety-net entries from the refresh policy ([ADR-0006](adr/0006-background-refresh.md) §4).
6. Assign deterministic IDs (FNV-1a hash of `kind|instant`, 31 bits).

The native side schedules the nearest 200 entries and tops up as time passes.

## 6. External interfaces

| Interface | Request | Notes |
|---|---|---|
| swisstopo search | `GET api3.geo.admin.ch/rest/services/api/SearchServer?searchText=…&type=locations&origins=address&sr=4326&limit=10` | Debounced 300 ms, ≥ 3 chars; strip `<b>` from `label`. |
| swisstopo building | `GET …/MapServer/ch.bfs.gebaeude_wohnungs_register/{featureId}` | BFS municipality number (`ggdenr`). |
| Basel zone | `GET data.bs.ch/api/explore/v2.1/catalog/datasets/100095/records?where=intersects(geo_shape, geom'POINT(lon lat)')` | Zone key A–H. |
| Basel dates | `GET …/datasets/100096/exports/json?where=zone="B" and termin>=date'YYYY-MM-DD'&select=termin,art` | Map `art` → `WasteType`; `coverageUntil` = max(`termin`). |
| Supplement | `GET leandrovp.github.io/binday/data/basel/index.json` then `<year>.json` | Only dates after open-data coverage ([ADR-0005](adr/0005-supplement-data-on-github-pages.md)). |

All responses are validated (shape and date format) before use; invalid data is ignored and the last good state kept.

## 7. Cross-cutting concerns

| Concern | Approach |
|---|---|
| **Privacy** (NF2) | No analytics, no crash reporting service, no accounts. Coordinates go only to swisstopo/Basel at setup; refreshes send only the zone key. Privacy policy on GitHub Pages. |
| **Offline** (NF4) | UI renders from state; network only at setup, on explicit refresh, and in the refresh window. |
| **Errors** | Network errors never clear data. Each failure is recorded in `refresh` and surfaced only through the safety nets and the Home banner. |
| **Time** | Everything is planned in Europe/Zurich wall-clock time; instants are stored in UTC epoch ms. Tested around DST switches and New Year. |
| **Security** | HTTPS only; no secrets in the app; release signing keys only in GitHub secrets; dependency updates via Dependabot. Unneeded permissions merged in by plugins (e.g. location from the background runner) are removed in the manifest. |
| **Accessibility** (NF7) | Ionic components with labels; tested with TalkBack on the manual checklist; font scaling to 200 %. |
| **Performance** (NF8) | State is small; Home renders from memory; no blocking network on start. |

## 8. Delivery pipeline

```mermaid
flowchart LR
  PR[Pull request] --> CI{ci: lint, unit,<br/>build, e2e, APK}
  CI -->|green| Review[Product owner review<br/>+ APK on phone]
  Review -->|merge| Main[main]
  Main --> Tag[tag vX.Y.Z] --> Rel[release workflow:<br/>signed APK → GitHub Release]
  Cron[weekly data-watch] --> Issue[issue if data needs attention]
```

## 9. Risks and how we retire them

| Risk | Mitigation | When |
|---|---|---|
| Background runner + native scheduler behave differently on real devices than documented | **Technical spike** on the product owner's phone before feature work: daily job, reboot, app update, force stop, battery saver | First M2 issue |
| Manufacturer battery savers kill background work | Onboarding guide (US-5 AC5) + dead-man's switch notification | M2 |
| Data source changes format | Validation, fixtures in tests, weekly data watch | M2 |
| Keystore loss | Offline backup by product owner (ADR-0011) | M3 |

## 10. Decisions

See the [decision log](adr/README.md) for all twelve ADRs.
