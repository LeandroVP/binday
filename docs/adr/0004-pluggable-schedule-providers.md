# ADR-0004: Pluggable schedule providers, Basel first

- **Status:** Accepted
- **Date:** 2026-12-07
- **Requirements:** S2, US-1 AC3, section 4.2 (more municipalities later)

## Context

Swiss collection schedules are published per municipality, each in its own format: Basel through an Opendatasoft API with zone polygons, Zurich as CSV files per postcode, St. Gallen per street. v1 supports Basel only, but adding Zurich and St. Gallen must not require changing the rest of the app.

## Decision

All municipality-specific logic sits behind one interface in the shared core:

```ts
interface ScheduleProvider {
  id: string;                                   // 'basel'
  supports(address: ResolvedAddress): boolean;  // by BFS municipality number (Basel = 2701)
  resolveZone(address: ResolvedAddress): Promise<ZoneKey>;
  getPickups(zone: ZoneKey, from: LocalDate): Promise<ProviderResult>;
}

interface ProviderResult {
  pickups: Pickup[];        // normalised: { date: 'YYYY-MM-DD', type: WasteType }
  coverageUntil: LocalDate; // last date for which dates are known
  wasteTypes: WasteType[];  // types collected in this zone
}
```

- A `ProviderRegistry` picks the provider by the address's BFS number; no match means "not supported yet".
- Each provider maps its own labels to the app's fixed `WasteType` set (`household`, `paper`, `green`, `metal`, `bulky`, `inert`, `chipping`). Unknown labels are dropped and logged, never shown.
- The zone is resolved once at setup and stored. Later refreshes only need the zone, not the address, so the background job sends no address data.

## Alternatives considered

| Option | Why not |
|---|---|
| Hard-code Basel API calls in the app | Fast for v1, but every new city would touch UI and scheduler code. |
| A server that normalises all cities | Contradicts the zero-cost, no-backend constraint (NF1). |
| Community aggregator APIs (e.g. OpenERZ) | No uptime guarantee; does not cover Basel's current data reliably. Can become a provider later. |

## Consequences

- Adding a city = one new provider file + tests + one registry entry.
- Provider code must be pure TypeScript with no Angular or Capacitor imports, so it also runs in the background job (see ADR-0006).
- Each provider needs recorded API responses as test fixtures.
