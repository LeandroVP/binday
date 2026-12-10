export { WASTE_TYPES, isWasteType, type WasteType } from './waste-types.js';
export { type LocalDate, addDays, compareLocalDates, isLocalDate, parseLocalDate } from './local-date.js';
export type { Pickup, PickupSource, ResolvedAddress, ZoneKey } from './model.js';
export {
  type JsonFetcher,
  ProviderError,
  type ProviderErrorCode,
  type ProviderPickups,
  type ScheduleSource,
  type ZoneResolver,
} from './providers/provider.js';
export { BASEL_BFS_NUMBER, BASEL_PROVIDER_ID } from './providers/basel/basel.js';
export {
  createScheduleSources,
  createZoneResolvers,
  findScheduleSource,
  findZoneResolver,
} from './providers/registry.js';

/** Region of all backend resources (docs/adr/0004-firebase-zurich.md). */
export const BACKEND_REGION = 'europe-west6';
