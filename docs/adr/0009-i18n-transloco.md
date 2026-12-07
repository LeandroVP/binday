# ADR-0009: Internationalisation with Transloco

- **Status:** Accepted
- **Date:** 2026-12-07
- **Requirements:** US-8 AC1–AC3

## Context

The UI must switch between German and English at runtime, in one APK. Notification texts are also produced by the background job, outside Angular.

## Decision

- UI texts: **Transloco** (`@jsverse/transloco` 8.x) with `assets/i18n/en.json` and `de.json`; runtime switching, missing-key check in CI.
- Notification texts and date formatting (weekday and month names, Swiss formats) live in the framework-free core with their own small DE/EN tables, because the background runner has no Angular and no guaranteed `Intl` support.
- The selected language is stored in state; first start follows the phone language (German → `de`, otherwise `en`).

## Alternatives considered

| Option | Why not |
|---|---|
| Angular built-in i18n | Compile-time: one build per language, no runtime switch in one APK. |
| ngx-translate | Also fine and maintained; Transloco has better standalone/signal support and typed scopes. |

## Consequences

- Two places hold texts (UI JSON files and the core notification tables); a unit test checks that both languages define every key in both places.
