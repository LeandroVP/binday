import { z } from 'zod';
import { type LocalDate, compareLocalDates, isLocalDate } from '../../local-date.js';
import type { Pickup, ResolvedAddress, ZoneKey } from '../../model.js';
import { WASTE_TYPES } from '../../waste-types.js';
import {
  type JsonFetcher,
  ProviderError,
  type ProviderPickups,
  type ScheduleSource,
  type ZoneResolver,
} from '../provider.js';
import { mapBaselLabel } from './mapping.js';

export const BASEL_PROVIDER_ID = 'basel';
/** Federal municipality number (BFS) of the city of Basel. */
export const BASEL_BFS_NUMBER = 2701;

const DATASETS = 'https://data.bs.ch/api/explore/v2.1/catalog/datasets';
const ZONES_DATASET = '100095';
const DATES_DATASET = '100096';

const zoneRow = z.object({ zone: z.string().min(1) });
const zoneRecords = z.object({ results: z.array(zoneRow) });
const dateRow = z.object({
  termin: z.string().refine(isLocalDate, 'not a calendar date'),
  art: z.string().min(1),
  zone: z.string().min(1),
});
const dateExport = z.array(dateRow);

function parseOrThrow<T>(schema: z.ZodType<T>, data: unknown, what: string): T {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw new ProviderError(
      'invalid_response',
      `Basel ${what}: unexpected response (${result.error.issues[0]?.message ?? 'invalid'})`,
    );
  }
  return result.data;
}

function isPlausiblePoint(lat: number, lon: number): boolean {
  // Switzerland's bounding box with a margin; rejects NaN, swapped or zero coordinates.
  return Number.isFinite(lat) && Number.isFinite(lon) && lat > 45.5 && lat < 48 && lon > 5.5 && lon < 11;
}

/** Zone of an address in the city of Basel (dataset 100095, zone polygons). */
export function createBaselResolver(fetchJson: JsonFetcher): ZoneResolver {
  return {
    providerId: BASEL_PROVIDER_ID,
    supports: (address: ResolvedAddress) => address.bfsNumber === BASEL_BFS_NUMBER,
    async resolveZone(address: ResolvedAddress): Promise<ZoneKey> {
      if (!isPlausiblePoint(address.lat, address.lon)) {
        throw new ProviderError('invalid_input', 'Coordinates are not a plausible point in Switzerland');
      }
      const where = `intersects(geo_shape, geom'POINT(${address.lon} ${address.lat})')`;
      const url = `${DATASETS}/${ZONES_DATASET}/records?select=zone&limit=100&where=${encodeURIComponent(where)}`;
      const { results } = parseOrThrow(zoneRecords, await fetchJson(url), 'zone lookup');
      // A zone can consist of several polygons, so the same zone may be returned twice.
      const zones = [...new Set(results.map((row) => row.zone))];
      if (zones.length === 0)
        throw new ProviderError('zone_not_found', 'The address is not inside a Basel collection zone');
      if (zones.length > 1)
        throw new ProviderError('ambiguous_zone', `The address lies in several zones: ${zones.join(', ')}`);
      return zones[0] as ZoneKey;
    },
  };
}

/** Collection dates of all Basel zones (dataset 100096). */
export function createBaselSource(fetchJson: JsonFetcher): ScheduleSource {
  return {
    providerId: BASEL_PROVIDER_ID,

    async listZones(): Promise<ZoneKey[]> {
      const url = `${DATASETS}/${ZONES_DATASET}/records?select=zone&group_by=zone&limit=100`;
      const { results } = parseOrThrow(zoneRecords, await fetchJson(url), 'zone list');
      return [...new Set(results.map((row) => row.zone))].sort();
    },

    async fetchPickups(from: LocalDate): Promise<ProviderPickups> {
      const where = `termin>=date'${from}'`;
      const url =
        `${DATASETS}/${DATES_DATASET}/exports/json?select=${encodeURIComponent('termin,art,zone')}` +
        `&where=${encodeURIComponent(where)}&order_by=${encodeURIComponent('termin,zone,art')}`;
      const rows = parseOrThrow(dateExport, await fetchJson(url), 'collection dates');

      const pickups = new Map<ZoneKey, Pickup[]>();
      const seen = new Set<string>();
      const unknown = new Set<string>();
      for (const row of rows) {
        const type = mapBaselLabel(row.art);
        if (type === undefined) {
          unknown.add(row.art);
          continue;
        }
        const key = `${row.zone}|${row.termin}|${type}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const list = pickups.get(row.zone) ?? [];
        list.push({ date: row.termin as LocalDate, type, source: 'open-data' });
        pickups.set(row.zone, list);
      }
      for (const list of pickups.values()) {
        list.sort(
          (a, b) => compareLocalDates(a.date, b.date) || WASTE_TYPES.indexOf(a.type) - WASTE_TYPES.indexOf(b.type),
        );
      }
      return { pickups, unknownLabels: [...unknown].sort() };
    },
  };
}
