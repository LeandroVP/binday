import { describe, expect, it } from 'vitest';
import type { ResolvedAddress } from '../model.js';
import { BASEL_BFS_NUMBER } from './basel/basel.js';
import { createScheduleSources, createZoneResolvers, findScheduleSource, findZoneResolver } from './registry.js';

const never = () => Promise.reject(new Error('no network in this test'));
const basel: ResolvedAddress = {
  label: 'Steinenvorstadt 12, 4051 Basel',
  street: 'Steinenvorstadt',
  houseNumber: '12',
  postcode: '4051',
  municipality: 'Basel',
  bfsNumber: BASEL_BFS_NUMBER,
  lat: 47.556,
  lon: 7.585,
};

describe('registry', () => {
  it('finds the Basel resolver for Basel addresses', () => {
    expect(findZoneResolver(createZoneResolvers(never), basel)?.providerId).toBe('basel');
  });

  it('finds no resolver for other municipalities, so the app can say "not supported yet"', () => {
    expect(
      findZoneResolver(createZoneResolvers(never), { ...basel, bfsNumber: 261, municipality: 'Zürich' }),
    ).toBeUndefined();
  });

  it('finds schedule sources by provider id', () => {
    const sources = createScheduleSources(never);
    expect(findScheduleSource(sources, 'basel')?.providerId).toBe('basel');
    expect(findScheduleSource(sources, 'zurich')).toBeUndefined();
  });
});
