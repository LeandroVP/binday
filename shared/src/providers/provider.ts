import type { LocalDate } from '../local-date.js';
import type { Pickup, ResolvedAddress, ZoneKey } from '../model.js';

/**
 * Loads and parses a JSON document. The app and the backend each inject their own
 * implementation (with timeouts), which keeps this package free of platform code.
 * It must reject on network errors and on non-2xx responses.
 */
export type JsonFetcher = (url: string) => Promise<unknown>;

export type ProviderErrorCode =
  | 'invalid_response' // the data source answered with something we do not understand
  | 'zone_not_found' // the point is outside every collection zone
  | 'ambiguous_zone' // the point lies in more than one zone
  | 'invalid_input';

export class ProviderError extends Error {
  constructor(
    readonly code: ProviderErrorCode,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = 'ProviderError';
  }
}

/** Runs on the phone: address to zone. Coordinates go only to the municipality's own open-data API. */
export interface ZoneResolver {
  readonly providerId: string;
  supports(address: ResolvedAddress): boolean;
  resolveZone(address: ResolvedAddress): Promise<ZoneKey>;
}

export interface ProviderPickups {
  /** Pickups per zone from the requested date on, sorted by date then type. */
  pickups: Map<ZoneKey, Pickup[]>;
  /** Source labels that are not mapped to a waste type; reported to the maintainers, never shown. */
  unknownLabels: string[];
}

/** Runs on the backend: zone to normalised collection dates. */
export interface ScheduleSource {
  readonly providerId: string;
  listZones(): Promise<ZoneKey[]>;
  fetchPickups(from: LocalDate): Promise<ProviderPickups>;
}
