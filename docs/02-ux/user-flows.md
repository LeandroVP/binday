# User flows

These diagrams show how a user moves through binday and what the app does without the user. They implement the user stories in [the requirements](../01-requirements.md); the references in brackets (US-x ACy) point to the acceptance criteria. The clickable prototype is in [`docs/mockups/`](../mockups/index.html).

## 1. Screen map

Every screen of v1 and how they connect.

```mermaid
flowchart LR
  subgraph Onboarding["Onboarding (first start only)"]
    W[Welcome] --> A[Address search]
    A -->|outside Basel| U[Not supported yet]
    U -->|try another address| A
    A -->|Basel address| T[Waste types]
    T --> R[Reminders]
    R --> P[Allow notifications]
    P --> H
  end
  H[Home]
  H --> S[Settings]
  H -->|tap a waste type| RE[Reminder editor]
  H --> X[Export to calendar]
  S --> A2[Change address]
  S --> T2[Waste types & reminders]
  S --> L[Language]
  S --> X
  S --> AB[About & data sources]
  S --> PP[Privacy policy]
  S --> D[Delete my data]
  D -->|confirmed| W
  N((Notification)) -->|tap| H
```

## 2. First start: set up in under a minute

US-1, US-2, US-3, US-4 AC5.

```mermaid
flowchart TD
  start([App opened for the first time]) --> welcome[Welcome screen]
  welcome --> search[Type address]
  search --> len{3 or more characters?}
  len -- no --> search
  len -- yes --> online{Internet?}
  online -- no --> offline[Message: no connection, Retry] --> search
  online -- yes --> list[Suggestions from swisstopo]
  list --> pick[User picks an address]
  pick --> supported{Municipality supported?}
  supported -- no --> unsupported[Not supported yet: shows supported municipalities] --> search
  supported -- yes --> zone[Look up collection zone and dates]
  zone --> types[Waste types offered in this zone]
  types --> atLeastOne{At least one selected?}
  atLeastOne -- no --> types
  atLeastOne -- yes --> rules[Reminders: default 1 day before at 19:00 per type]
  rules --> perm[Explain notifications, then ask Android permission]
  perm --> granted{Granted?}
  granted -- no --> denied[Explain why it matters + Open settings link; user may continue]
  granted -- yes --> register[Register with binday backend: zone, types, reminders, language]
  denied --> register
  register --> ok{Backend reachable?}
  ok -- no --> retry[Message: could not save reminders, Retry; settings kept on the phone] --> register
  ok -- yes --> home([Home])
```

## 3. Change reminders

US-3. The same editor is reached from Home (tap a waste type) and from Settings.

```mermaid
flowchart TD
  home([Home]) --> tap[Tap a waste type]
  tap --> editor[Reminder editor: list of reminders for this type]
  editor --> add[Add reminder]
  editor --> edit[Tap a reminder]
  editor --> del[Delete reminder]
  editor --> copy[Use these reminders for all types]
  add --> sheet[Sheet: when? same day / 1 day / 2 days / 1 week before, time hh:mm]
  edit --> sheet
  sheet --> save[Save]
  save --> sync[Save on phone and send to backend]
  del --> sync
  copy --> sync
  sync --> editor
```

## 4. A reminder, from data to notification

US-4. The phone does no scheduling; binday's backend sends each reminder at the right minute.

```mermaid
sequenceDiagram
  autonumber
  participant User
  participant App as binday app
  participant Backend as binday backend
  participant Data as Basel open data
  participant FCM as Firebase Cloud Messaging
  App->>Backend: Zone, waste types, reminders, language, push token
  Backend->>Data: Daily: dates for all zones
  Note over Backend: Every minute: which reminders are due now? (Swiss time, DST-safe)
  Backend->>FCM: "Paper & carton tomorrow, Wed 16 Dec"
  Note over FCM: Phone offline? Delivered on reconnect, until noon of the pickup day
  FCM->>User: Notification (app may be closed)
  User->>App: Tap notification → Home
```

## 5. Set once, notified forever: daily data check

US-5. Runs on binday's backend once a day (decision D5); the phone is not involved.

```mermaid
flowchart TD
  daily([Daily data check on the backend]) --> fetch[Read Basel open data + supplement files]
  fetch --> ok{Check succeeded?}
  ok -- no --> alert[Alert maintainers; keep last good data] --> done([Done until tomorrow])
  ok -- yes --> store[Store new or changed dates; reminders use them automatically]
  store --> window{Last known date within 2 weeks?}
  window -- no --> done
  window -- yes --> told{Users of this zone already told?}
  told -- yes --> done
  told -- no --> n1[Push once: next dates not published yet, binday keeps checking] --> done
```

The home screen shows the same "not published yet" message as a banner while the last known date is less than two weeks away (US-5 AC3, US-6 AC2).

## 6. Error and edge states

| Situation | What the user sees | Ref |
|---|---|---|
| No internet during address search | Inline message "No connection" with Retry; typed text is kept | US-1 AC4 |
| Address outside Basel | "Not supported yet" screen listing supported municipalities; nothing is stored | US-1 AC3 |
| Notifications denied | Explanation and a button to Android settings; Home shows a red banner until granted | US-4 AC5 |
| No waste type selected | Continue button disabled with hint "Choose at least one" | US-2 AC2 |
| Offline after setup | Home shows the last known data; no error | US-6 AC3, NF4 |
| Known dates end within two weeks | Banner on Home; one notification (see flow 5) | US-5 AC3 |
| Pickup date already passed | No reminder is sent for it | US-4 AC6 |
| Backend not reachable while saving settings | "Could not save your reminders" with Retry; settings stay on the phone and are sent on the next start | NF3 |
| Phone offline at reminder time | Reminder shown on reconnect, not after 12:00 on the pickup day | US-4 AC7 |
| Delete my data | Confirmation dialog; then all reminders stop and the app returns to Welcome | US-9 AC4 |
