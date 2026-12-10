import type { ResolvedAddress } from '../model.js';
import { createBaselResolver, createBaselSource } from './basel/basel.js';
import type { JsonFetcher, ScheduleSource, ZoneResolver } from './provider.js';

/** All zone resolvers known to the app. Adding a city means adding it here. */
export function createZoneResolvers(fetchJson: JsonFetcher): ZoneResolver[] {
  return [createBaselResolver(fetchJson)];
}

/** All schedule sources known to the backend. */
export function createScheduleSources(fetchJson: JsonFetcher): ScheduleSource[] {
  return [createBaselSource(fetchJson)];
}

/** The resolver for the address's municipality, or undefined when it is not supported yet (US-1 AC3). */
export function findZoneResolver(
  resolvers: readonly ZoneResolver[],
  address: ResolvedAddress,
): ZoneResolver | undefined {
  return resolvers.find((resolver) => resolver.supports(address));
}

export function findScheduleSource(sources: readonly ScheduleSource[], providerId: string): ScheduleSource | undefined {
  return sources.find((source) => source.providerId === providerId);
}
