import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadSupplements } from './supplements.js';

const valid = (zones: Record<string, unknown[]>, year = 2027) => ({
  providerId: 'basel',
  year,
  source: 'https://example.org/calendar.pdf',
  zones,
});

describe('loadSupplements', () => {
  let directory: string;

  beforeAll(async () => {
    directory = await mkdtemp(join(tmpdir(), 'binday-supplements-'));
    await mkdir(join(directory, 'basel'));
    await writeFile(
      join(directory, 'basel', '2027.json'),
      JSON.stringify(valid({ B: [{ date: '2027-01-05', type: 'household' }] })),
    );
    await writeFile(
      join(directory, 'basel', '2028.json'),
      JSON.stringify(valid({ B: [{ date: '2028-01-04', type: 'paper' }] }, 2028)),
    );
    await writeFile(join(directory, 'basel', 'broken.json'), '{ not json');
    await writeFile(
      join(directory, 'basel', 'invalid.json'),
      JSON.stringify(valid({ B: [{ date: '2031-01-05', type: 'household' }] })),
    );
    await writeFile(join(directory, 'basel', 'README.md'), 'ignored');
  });

  afterAll(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  it('combines the valid files of a provider per zone', async () => {
    const { sets } = await loadSupplements(directory);
    expect(sets).toHaveLength(1);
    expect(sets[0]).toMatchObject({ providerId: 'basel', files: 2 });
    expect(sets[0]?.pickupsByZone.get('B')?.map((pickup) => pickup.date)).toEqual(['2027-01-05', '2028-01-04']);
    expect(sets[0]?.pickupsByZone.get('B')?.every((pickup) => pickup.source === 'supplement')).toBe(true);
  });

  it('reports unreadable and invalid files instead of using them', async () => {
    const { invalid } = await loadSupplements(directory);
    expect(invalid.map((problem) => problem.file.replaceAll('\\', '/')).sort()).toEqual([
      'basel/broken.json',
      'basel/invalid.json',
    ]);
  });

  it('treats a missing directory as no supplements', async () => {
    expect(await loadSupplements(join(directory, 'does-not-exist'))).toEqual({ sets: [], invalid: [] });
  });
});

describe('the repository supplement data (data/)', () => {
  it('contains only valid supplement files', async () => {
    const { invalid } = await loadSupplements(fileURLToPath(new URL('../../data/', import.meta.url)));
    expect(invalid).toEqual([]);
  });
});
