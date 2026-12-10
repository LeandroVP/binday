import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseLocalDate } from '../../local-date.js';
import type { ResolvedAddress } from '../../model.js';
import { type JsonFetcher, ProviderError } from '../provider.js';
import { BASEL_BFS_NUMBER, createBaselResolver, createBaselSource } from './basel.js';
import { BASEL_WASTE_TYPES, mapBaselLabel } from './mapping.js';

// Real responses of data.bs.ch recorded on 2026-12-10.
const fixture = (name: string): unknown =>
  JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'));

const address: ResolvedAddress = {
  label: 'Steinenvorstadt 12, 4051 Basel',
  street: 'Steinenvorstadt',
  houseNumber: '12',
  postcode: '4051',
  municipality: 'Basel',
  bfsNumber: BASEL_BFS_NUMBER,
  lat: 47.556,
  lon: 7.585,
};

function recorder(response: unknown): { fetchJson: JsonFetcher; urls: string[] } {
  const urls: string[] = [];
  return {
    urls,
    fetchJson: (url) => {
      urls.push(url);
      return Promise.resolve(response);
    },
  };
}

describe('label mapping', () => {
  it('maps every Basel label to a waste type', () => {
    expect(mapBaselLabel('Papierabfuhr')).toBe('paper');
    expect(Object.keys(BASEL_WASTE_TYPES)).toHaveLength(7);
  });

  it('does not map unknown labels, including object prototype names', () => {
    for (const label of ['Sondermüll', '', 'toString', '__proto__']) expect(mapBaselLabel(label)).toBeUndefined();
  });
});

describe('Basel zone resolver', () => {
  it('supports addresses in Basel only', () => {
    const { fetchJson } = recorder({});
    const resolver = createBaselResolver(fetchJson);
    expect(resolver.supports(address)).toBe(true);
    expect(resolver.supports({ ...address, bfsNumber: 261, municipality: 'Zürich' })).toBe(false);
  });

  it('queries the zone polygons with the point and returns the zone, ignoring duplicate polygons', async () => {
    const { fetchJson, urls } = recorder(fixture('zone-at-point.json')); // two polygons, both zone G
    expect(await createBaselResolver(fetchJson).resolveZone(address)).toBe('G');
    const url = new URL(urls[0] as string);
    expect(url.pathname).toBe('/api/explore/v2.1/catalog/datasets/100095/records');
    expect(url.searchParams.get('where')).toBe("intersects(geo_shape, geom'POINT(7.585 47.556)')");
    expect(url.searchParams.get('select')).toBe('zone');
  });

  it('reports an address outside all zones', async () => {
    const { fetchJson } = recorder(fixture('zone-none.json'));
    await expect(createBaselResolver(fetchJson).resolveZone(address)).rejects.toMatchObject({ code: 'zone_not_found' });
  });

  it('reports a point inside several zones instead of guessing', async () => {
    const { fetchJson } = recorder({ results: [{ zone: 'A' }, { zone: 'B' }] });
    await expect(createBaselResolver(fetchJson).resolveZone(address)).rejects.toMatchObject({ code: 'ambiguous_zone' });
  });

  it('rejects implausible coordinates without calling the API', async () => {
    const { fetchJson, urls } = recorder({});
    const resolver = createBaselResolver(fetchJson);
    for (const [lat, lon] of [
      [0, 0],
      [7.585, 47.556],
      [Number.NaN, 7.5],
      [47.5, Number.POSITIVE_INFINITY],
    ] as const) {
      await expect(resolver.resolveZone({ ...address, lat, lon })).rejects.toMatchObject({ code: 'invalid_input' });
    }
    expect(urls).toHaveLength(0);
  });

  it('rejects responses of an unexpected shape', async () => {
    for (const response of [null, {}, { results: 'x' }, { results: [{ zone: '' }] }, { results: [{ area: 'B' }] }]) {
      const { fetchJson } = recorder(response);
      await expect(createBaselResolver(fetchJson).resolveZone(address)).rejects.toMatchObject({
        code: 'invalid_response',
      });
    }
  });

  it('passes network errors through', async () => {
    const resolver = createBaselResolver(() => Promise.reject(new Error('offline')));
    await expect(resolver.resolveZone(address)).rejects.toThrow('offline');
  });
});

describe('Basel schedule source', () => {
  const from = parseLocalDate('2026-12-01');

  it('lists the official zones', async () => {
    const { fetchJson, urls } = recorder(fixture('zones-list.json'));
    expect(await createBaselSource(fetchJson).listZones()).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'GUF', 'H']);
    expect(new URL(urls[0] as string).pathname).toContain('/datasets/100095/');
  });

  it('requests the dates from the given day on', async () => {
    const { fetchJson, urls } = recorder([]);
    await createBaselSource(fetchJson).fetchPickups(from);
    const url = new URL(urls[0] as string);
    expect(url.pathname).toBe('/api/explore/v2.1/catalog/datasets/100096/exports/json');
    expect(url.searchParams.get('where')).toBe("termin>=date'2026-12-01'");
    expect(url.searchParams.get('select')).toBe('termin,art,zone');
  });

  it('normalises the recorded December 2026 data per zone', async () => {
    const { fetchJson } = recorder(fixture('dates-2026-12.json'));
    const { pickups, unknownLabels } = await createBaselSource(fetchJson).fetchPickups(from);

    expect(unknownLabels).toEqual([]);
    expect([...pickups.keys()].sort()).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'GUF', 'H']);

    const zoneB = pickups.get('B') ?? [];
    expect(zoneB).toHaveLength(18);
    expect(zoneB.filter((p) => p.type === 'paper').map((p) => p.date)).toEqual(['2026-12-16']);
    expect(zoneB.at(-1)).toEqual({ date: '2026-12-31', type: 'household', source: 'open-data' });
    // Known coverage: the open data ends on 2026-12-31 (docs/adr/0006-collection-data-pipeline.md).
    for (const list of pickups.values()) {
      expect(list.length).toBeGreaterThan(0);
      expect(list.every((pickup) => pickup.date <= '2026-12-31')).toBe(true);
    }

    const guf = pickups.get('GUF') ?? [];
    expect(guf.some((p) => p.type === 'household')).toBe(false);
    expect(new Set(guf.map((p) => p.type))).toEqual(new Set(['bulky', 'metal', 'inert', 'green', 'paper']));
  });

  it('sorts by date, then in waste-type display order', async () => {
    const { fetchJson } = recorder([
      { termin: '2026-12-10', art: 'Metallabfuhr', zone: 'B' },
      { termin: '2026-12-09', art: 'Papierabfuhr', zone: 'B' },
      { termin: '2026-12-10', art: 'Kehrichtabfuhr', zone: 'B' },
    ]);
    const { pickups } = await createBaselSource(fetchJson).fetchPickups(from);
    expect(pickups.get('B')?.map((p) => `${p.date} ${p.type}`)).toEqual([
      '2026-12-09 paper',
      '2026-12-10 household',
      '2026-12-10 metal',
    ]);
  });

  it('drops and reports unknown labels, keeps the rest', async () => {
    const { fetchJson } = recorder([
      { termin: '2026-12-10', art: 'Sondermüllabfuhr', zone: 'B' },
      { termin: '2026-12-11', art: 'Kehrichtabfuhr', zone: 'B' },
    ]);
    const { pickups, unknownLabels } = await createBaselSource(fetchJson).fetchPickups(from);
    expect(unknownLabels).toEqual(['Sondermüllabfuhr']);
    expect(pickups.get('B')).toHaveLength(1);
  });

  it('removes duplicate rows', async () => {
    const row = { termin: '2026-12-10', art: 'Kehrichtabfuhr', zone: 'B' };
    const { fetchJson } = recorder([row, row]);
    expect((await createBaselSource(fetchJson).fetchPickups(from)).pickups.get('B')).toHaveLength(1);
  });

  it('returns nothing, without error, when the data source has no dates yet', async () => {
    const { fetchJson } = recorder([]);
    const result = await createBaselSource(fetchJson).fetchPickups(parseLocalDate('2027-01-05'));
    expect(result.pickups.size).toBe(0);
  });

  it('rejects the whole response when any row is corrupt', async () => {
    for (const bad of [
      { termin: '2026-02-30', art: 'Kehrichtabfuhr', zone: 'B' },
      { termin: '10.12.2026', art: 'Kehrichtabfuhr', zone: 'B' },
      { termin: '2026-12-10', art: '', zone: 'B' },
      { termin: '2026-12-10', art: 'Kehrichtabfuhr' },
    ]) {
      const { fetchJson } = recorder([{ termin: '2026-12-11', art: 'Kehrichtabfuhr', zone: 'B' }, bad]);
      await expect(createBaselSource(fetchJson).fetchPickups(from)).rejects.toBeInstanceOf(ProviderError);
    }
    const { fetchJson } = recorder({ error: 'rate limited' });
    await expect(createBaselSource(fetchJson).fetchPickups(from)).rejects.toMatchObject({ code: 'invalid_response' });
  });
});
