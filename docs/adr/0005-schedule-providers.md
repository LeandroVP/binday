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
  fetchPickups(from: LocalDate): Promise<ProviderPickups>; // see the amendment below
}
```

- A registry picks the provider by the address's BFS number; no provider means "not supported yet" (US-1 AC3).
- Each provider maps its labels to the fixed `WasteType` set (`household`, `paper`, `green`, `metal`, `bulky`, `inert`, `chipping`). Unknown labels are dropped and reported to the maintainers.
- **Basel:** the phone resolves the zone with dataset 100095 (`intersects` on the point); the backend reads dataset 100096 for all zones.

## Amendment 2026-12-10

Implementing the Basel provider (#8) refined the backend interface. Reporting unknown labels (above) needs more than a bare map, so `fetchPickups` returns:

```ts
interface ProviderPickups {
  pickups: Map<ZoneKey, Pickup[]>; // from the requested date on, sorted by date, then waste-type order
  unknownLabels: string[];         // dropped labels, reported to the maintainers
}
```

Providers validate every response strictly and throw a `ProviderError` (`invalid_response`, `zone_not_found`, `ambiguous_zone`, `invalid_input`) instead of returning partial data, so the daily job keeps the last good data (ADR-0006). A zone's available waste types are derived from its pickups; the zone `GUF` has no household-waste collection, for example.

## Consequences

- binday's backend never receives addresses or coordinates (NF2).
- Adding a city = one provider (resolver + source) with recorded test fixtures and one registry entry.
