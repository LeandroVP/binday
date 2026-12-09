# ADR-0005: Pluggable schedule providers, Basel first

- **Status:** Accepted
- **Date:** 2026-12-08
- **Requirements:** S2, US-1 AC2–AC3, NF2

## Context

Swiss collection schedules are published per municipality in different formats (Basel: Opendatasoft API with zone polygons; Zurich: CSV per postcode; St. Gallen: per street). v1 supports Basel; adding cities must not change the rest of the system. US-1 AC2 requires that only the **zone**, not the address, reaches binday's backend.

## Decision

Each municipality is a **provider** in the shared TypeScript package, with two parts:

```ts
// Runs on the phone: address → zone. Coordinates go only to the municipality's own open-data API.
interface ZoneResolver {
  providerId: string;                         // 'basel'
  supports(address: ResolvedAddress): boolean; // by BFS municipality number (Basel = 2701)
  resolveZone(address: ResolvedAddress): Promise<ZoneKey>;
}

// Runs on the backend: zone → normalised collection dates.
interface ScheduleSource {
  providerId: string;
  listZones(): Promise<ZoneKey[]>;
  fetchPickups(from: LocalDate): Promise<Map<ZoneKey, Pickup[]>>; // { date, type: WasteType }
}
```

- A registry picks the provider by the address's BFS number; no provider means "not supported yet" (US-1 AC3).
- Each provider maps its labels to the fixed `WasteType` set (`household`, `paper`, `green`, `metal`, `bulky`, `inert`, `chipping`). Unknown labels are dropped and reported to the maintainers.
- **Basel:** the phone resolves the zone with dataset 100095 (`intersects` on the point); the backend reads dataset 100096 for all zones.

## Consequences

- binday's backend never receives addresses or coordinates (NF2).
- Adding a city = one provider (resolver + source) with recorded test fixtures and one registry entry.
