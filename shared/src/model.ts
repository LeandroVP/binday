import type { LocalDate } from './local-date.js';
import type { WasteType } from './waste-types.js';

/** Collection zone as named by the provider, e.g. "B" or "GUF" in Basel. */
export type ZoneKey = string;

/** An address picked by the user. It lives on the phone only (docs/adr/0009-data-protection.md). */
export interface ResolvedAddress {
  label: string;
  street: string;
  houseNumber: string;
  postcode: string;
  municipality: string;
  /** Federal municipality number (BFS), e.g. 2701 for Basel. */
  bfsNumber: number;
  /** WGS84 */
  lat: number;
  lon: number;
}

export type PickupSource = 'open-data' | 'supplement';

/** One collection of one waste type on one date. */
export interface Pickup {
  date: LocalDate;
  type: WasteType;
  source: PickupSource;
}
