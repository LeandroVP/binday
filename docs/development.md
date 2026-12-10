# Development guide

## Prerequisites

| Tool | Version | Used for |
|---|---|---|
| Node.js | 24 or newer | Everything |
| npm | 11.20 or newer | Workspaces and the install-script policy in `package.json` (`allowScripts`) |
| JDK (Eclipse Temurin) | 21 | Firebase emulators, Android builds |
| Android Studio | current | Android SDK, emulator, installing builds on a phone |

## Repository layout

| Folder | Contents |
|---|---|
| `app/` | Ionic + Angular + Capacitor app; Android project in `app/android/` |
| `functions/` | Cloud Functions (Node 24), bundled with esbuild into `functions/lib/` |
| `shared/` | TypeScript package used by the app and the backend; built to `shared/dist/` |
| `docs/` | Requirements, UX, architecture, decision records; served by GitHub Pages |

## Commands (from the repository root)

| Command | What it does |
|---|---|
| `npm ci` | Install all workspaces from the lockfile |
| `npm run build` | Build shared, functions and the app |
| `npm run lint` | ESLint and Prettier in all workspaces, plus Markdown lint |
| `npm run typecheck` | TypeScript checks in all workspaces |
| `npm run test:unit` | Unit tests in all workspaces |
| `npm run test:emulators` | Backend integration tests against the Firebase emulators |
| `npm run test:e2e` | Playwright tests against the app in a browser |
| `npm run emulators` | Start the Auth, Firestore and Functions emulators for local development |
| `npm start -w app` | Serve the app at <http://localhost:4200> |
| `npm run check:diagrams` | Validate all Mermaid diagrams in the docs |

The emulators use the demo project `demo-binday`; they never touch the production project.

## Android

```sh
npm run build -w app
cd app && npx cap sync android && npx cap open android
```

Run from Android Studio on a connected phone (USB debugging) or an emulator.

## Continuous integration

Every pull request runs `.github/workflows/ci.yml`: docs, code (lint, types, unit tests, builds), emulator tests, end-to-end tests and an Android build. The required `ci` check passes only when all of them pass. The Android job uploads the development build (`binday-debug`) for review.
