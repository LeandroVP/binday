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
    P -->|battery saver known to stop apps| B[Battery settings guide]
    P -->|otherwise| H
    B --> H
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
  N((Notification)) -->|tap| H
```

## 2. First start: set up in under a minute

US-1, US-2, US-3, US-4 AC5, US-5 AC5.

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
  granted -- yes --> oem{Phone brand known to stop background apps?}
  denied --> oem
  oem -- yes --> battery[Battery guide with steps for this brand]
  oem -- no --> plan
  battery --> plan[Schedule reminders]
  plan --> home([Home])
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
  save --> replan[Re-plan scheduled notifications]
  del --> replan
  copy --> replan
  replan --> editor
```

## 4. A reminder, from data to notification

US-4. Everything below runs on the phone; no server is involved.

```mermaid
sequenceDiagram
  autonumber
  participant App as binday app
  participant Data as Basel open data
  participant Store as Phone storage
  participant OS as Android
  participant User
  App->>Data: Dates for my zone
  Data-->>App: Pickups until last known date
  App->>Store: Save pickups and settings
  App->>App: Pickups x reminder rules = reminder times (Swiss time, DST-safe)
  App->>OS: Schedule the upcoming reminders (rolling window)
  Note over OS: App can be closed, phone can restart
  OS->>User: "Paper & carton tomorrow, Wed 16 Dec"
  User->>OS: Tap notification
  OS->>App: Open Home
```

## 5. Set once, notified forever: background refresh

US-5. Online checks happen **only** in the two weeks before the last known collection date (decision D4).

```mermaid
flowchart TD
  daily([Daily background job]) --> topup[Top up scheduled reminders from stored dates - offline]
  topup --> window{Last known date within 2 weeks?}
  window -- no --> sleep([Done until tomorrow - no internet used])
  window -- yes --> fetch[Check online for new dates]
  fetch --> ok{Check succeeded?}
  ok -- no --> failed{No successful check for 7 days?}
  failed -- yes --> n2[Notify once: open binday to refresh] --> sleep2([Try again tomorrow])
  failed -- no --> sleep2
  ok -- yes --> newdata{New dates found?}
  newdata -- yes --> plan[Save dates, schedule reminders with existing settings] --> sleep
  newdata -- no --> told{User already told?}
  told -- no --> n1[Notify once: next dates not published yet, binday keeps checking] --> sleep2
  told -- yes --> sleep2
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
| Pickup date already passed | No reminder is scheduled for it | US-4 AC6 |
