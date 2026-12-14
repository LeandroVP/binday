# Visual design and UX copy

The single source of truth for how binday looks and speaks. The clickable prototype in [`docs/mockups/`](../mockups/index.html) applies everything below.

## Principles

1. **Set once, forget.** Every screen pushes the user toward a finished setup; after that the app stays out of the way.
2. **The date is the hero.** The next pickup date is the largest thing on Home.
3. **Colour means waste type.** Each type has one colour and one icon, used everywhere: cards, chips, notifications, calendar export.
4. **Plain words.** Short sentences, no jargon, no exclamation marks.
5. **Android-native.** Material Design 3 patterns through Ionic's `md` mode: top app bar, cards, bottom sheets, pill buttons, system dialogs.

## Colour

| Token | Light | Dark | Use |
|---|---|---|---|
| `primary` | `#1d3fd8` | `#9fb0ff` | Buttons, links, selected states |
| `on-primary` | `#ffffff` | `#0a1458` | Text on primary |
| `surface` | `#ffffff` | `#111318` | Screen background |
| `surface-2` | `#f2f4fb` | `#1b1e26` | Cards, sheets |
| `ink` | `#14161c` | `#e7e9f0` | Main text |
| `ink-2` | `#575c6b` | `#a9aebd` | Secondary text |
| `warning` | `#8a4b00` on `#ffefd6` | `#ffc677` on `#3a2a10` | Coverage banner |
| `danger` | `#b3261e` | `#ffb4ab` | Notifications-off banner, delete |

### Waste types

Names follow the Basel open-data types (`art`). The colour is used as a 6 px stripe and icon tint; text is never coloured.

| Type id | English | Deutsch | Open-data `art` | Colour | Icon |
|---|---|---|---|---|---|
| `household` | Household waste | Kehricht | Kehrichtabfuhr | `#4b5563` | Bag |
| `paper` | Paper & carton | Papier & Karton | Papierabfuhr | `#b9772f` | Box |
| `green` | Green waste | Grüngut | Grünabfuhr | `#2f8a3c` | Leaf |
| `metal` | Metal | Metall | Metallabfuhr | `#0e7490` | Can |
| `bulky` | Bulky waste | Sperrgut | Grobsperrgut | `#7c3aed` | Sofa |
| `inert` | Non-combustible waste | Unbrennbares | Unbrennbares | `#9f1239` | Shard |
| `chipping` | Chipping service | Häckseldienst | Häckseldienst | `#65a30d` | Branch |

## Typography

Roboto (Android system font), with system-ui fallback. Four sizes only:

| Style | Size / line height | Weight | Use |
|---|---|---|---|
| Display | 28 / 34 | 700 | Next pickup date, screen titles in onboarding |
| Title | 20 / 26 | 600 | App bar, card titles |
| Body | 16 / 24 | 400 | Text, inputs, list rows |
| Label | 13 / 18 | 500 | Chips, captions, metadata |

Supports Android font scaling up to 200 % without clipping (NF7).

## Layout and components

- Spacing scale: 4, 8, 12, 16, 24, 32 dp. Screen side margin 16 dp.
- Touch targets ≥ 48 dp. Buttons are pills (radius 24), cards radius 16, sheets radius 28 at the top.
- **Pickup card:** type stripe + icon, type name, next date (Display), relative day ("tomorrow"), reminder chips. Tap opens the reminder editor.
- **Reminder chip:** "1 day before · 19:00". Tap to edit.
- **Reminder sheet:** segmented choice (same day / 1 day / 2 days / 1 week before) and a time picker; Save / Delete.
- **Banner:** full-width, below the app bar; one sentence and one action.
- **Primary action:** one per screen, bottom-aligned in onboarding.

## Copy

### Notifications

Title states the type and the day; body states the date and the address. The relative word depends on the reminder's day offset.

| Offset | English title | Deutsch Titel |
|---|---|---|
| Same day | Paper & carton today | Papier & Karton heute |
| 1 day before | Paper & carton tomorrow | Papier & Karton morgen |
| 2 days before | Paper & carton in 2 days | Papier & Karton in 2 Tagen |
| 1 week before | Paper & carton in one week | Papier & Karton in einer Woche |

Body — EN: "Collection on Wed 16 Dec" · DE: "Abfuhr am Mi., 16. Dez." Several pickups in one notification are joined with " · ", for example "Household waste tomorrow · Bulky waste in one week". The address is not part of the text: the backend never knows it.

### Service notifications (US-5)

| Case | English | Deutsch |
|---|---|---|
| New dates not published yet | **Next collection dates not published yet.** Basel hasn't published the dates after 31 Dec. binday keeps checking every day and will set up your reminders automatically. | **Nächste Abfuhrtermine noch nicht veröffentlicht.** Basel hat die Termine nach dem 31. Dez. noch nicht veröffentlicht. binday prüft täglich und richtet deine Erinnerungen automatisch ein. |

### Delete my data (US-9 AC4)

| Element | English | Deutsch |
|---|---|---|
| Settings row | Delete my data | Meine Daten löschen |
| Dialog title | Delete your data? | Deine Daten löschen? |
| Dialog text | Your reminders stop and everything binday stores about this phone is deleted from its server. This can't be undone. | Deine Erinnerungen werden beendet und alles, was binday über dieses Handy speichert, wird vom Server gelöscht. Das kann nicht rückgängig gemacht werden. |
| Confirm / cancel | Delete / Cancel | Löschen / Abbrechen |
| Error | Couldn't reach binday. Check your connection and try again. | binday ist nicht erreichbar. Prüfe deine Verbindung und versuche es erneut. |

### Tone

German uses the informal "du", as is common for consumer apps in Switzerland, and Swiss spelling ("ss", never "ß").

## Accessibility

- All text meets WCAG 2.1 AA contrast in light and dark mode; type colours are never the only signal (always icon + name).
- Every icon button has a screen-reader label; the pickup card is read as one sentence: "Paper and carton, next collection Wednesday 16 December, tomorrow. Reminders: 1 day before at 19:00."
- Dates are announced in full, never abbreviated.
