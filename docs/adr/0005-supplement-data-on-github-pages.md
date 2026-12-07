# ADR-0005: Supplement data on GitHub Pages and an automated coverage watch

- **Status:** Accepted
- **Date:** 2026-12-07
- **Requirements:** US-5, risk "Basel's open data ends on 2026-12-31", NF1

## Context

Basel's open dataset (100096) currently ends on 31 December 2026. The canton publishes the next year's calendar as a PDF well before its open data is updated (last year's update came in May). Without a fallback, every user would lose reminders in early 2027.

## Decision

1. **Supplement files.** The repository holds machine-readable collection dates for periods the open data does not cover yet, transcribed from the official calendar:
   `docs/data/basel/<year>.json`, published by GitHub Pages at `https://leandrovp.github.io/binday/data/basel/<year>.json`, plus an index file `docs/data/basel/index.json` listing the available years and their coverage.
2. **Merge rule in the app.** Official open data always wins. Supplement dates are used only for dates after the open data's last date. A supplement file is validated against a JSON schema in CI before it can be merged.
3. **Coverage watch.** A scheduled GitHub Actions workflow (weekly) queries the open data and:
   - opens an issue *"Prepare Basel supplement for YYYY"* when the open data ends within 60 days and no supplement exists for the next year;
   - opens an issue *"Basel published YYYY open data — retire supplement"* when the open data now covers a year that a supplement covers.
4. Every supplement change goes through a PR that the product owner merges, like any other change.

## Alternatives considered

| Option | Why not |
|---|---|
| Parse the PDF on the phone | Fragile, heavy, and the PDF layout changes yearly. |
| Scrape bs.ch from a server | Needs a server (NF1) and is legally unclear. |
| Do nothing and warn users | Breaks the "set once, notified forever" promise every January. |

## Consequences

- Zero running cost: GitHub Pages and scheduled Actions are free for public repositories.
- Some manual work once a year when the open data is late: transcribing one zone table per zone from the PDF. The watch workflow makes sure it is not forgotten.
- The app depends on GitHub Pages being reachable only for supplement periods; the official API remains the primary source.
- Zones are assumed to keep their keys (A–H) across years; the watch workflow also compares the zone list and opens an issue if it changes.
