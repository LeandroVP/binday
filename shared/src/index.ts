export { WASTE_TYPES, isWasteType, type WasteType } from './waste-types.js';
export { type LocalDate, addDays, compareLocalDates, daysBetween, isLocalDate, parseLocalDate } from './local-date.js';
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

export {
  LANGUAGES,
  MAX_RULES_PER_TYPE,
  PROVIDER_IDS,
  type InstallationInput,
  type Language,
  type ProviderId,
  type ZoneResponse,
  installationInputSchema,
  zoneDocumentId,
  zoneDocumentSchema,
  zoneKeySchema,
} from './api.js';
export { REMINDER_OFFSETS, type ReminderRule, computeRuleKeys, formatRuleKey, reminderRuleSchema } from './rules.js';

export {
  type MergedPickups,
  type SupplementFile,
  mergeSupplement,
  supplementFileSchema,
  supplementPickups,
} from './supplement.js';
export {
  type ReminderGroup,
  type RenderedNotification,
  WASTE_TYPE_NAMES,
  formatPickupDate,
  renderReminder,
} from './notification-texts.js';
export {
  type WallClock,
  dstTransitions,
  swissInstantAt,
  swissOffsetMinutes,
  swissWallClock,
  wallClockMinutesDue,
} from './swiss-time.js';

/** Region of all backend resources (docs/adr/0004-firebase-zurich.md). */
export const BACKEND_REGION = 'europe-west6';
