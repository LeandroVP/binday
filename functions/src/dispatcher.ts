import type { Firestore } from 'firebase-admin/firestore';
import type { Message } from 'firebase-admin/messaging';
import {
  type LocalDate,
  REMINDER_OFFSETS,
  type ReminderGroup,
  type WallClock,
  type WasteType,
  addDays,
  renderReminder,
  swissInstantAt,
  wallClockMinutesDue,
} from '@binday/shared';
import { logger } from 'firebase-functions/logger';
import { deleteInstallation, type DeleteAuthUser, type StoredInstallation } from './installations.js';
import { type ZoneIndex, zoneIndexKey } from './zone-index.js';

const MINUTE = 60_000;
/** Minutes missed by a stopped or crashed run are made up for up to this far back (reminders arrive late, not never). */
export const CATCH_UP_MINUTES = 9;
/** A run that has not finished after this long is considered dead; the next run takes over. */
export const LOCK_MINUTES = 3;
const SEND_BATCH = 500;
const DEAD_TOKEN = 'messaging/registration-token-not-registered';

export interface SendResult {
  success: boolean;
  errorCode?: string;
}

export interface DispatcherDeps {
  db: Firestore;
  zones(): Promise<ZoneIndex>;
  send(messages: Message[]): Promise<SendResult[]>;
  deleteAuthUser: DeleteAuthUser;
  now(): Date;
}

export interface DispatchReport {
  minutesProcessed: number;
  sent: number;
  failed: number;
  removed: number;
  skipped: boolean;
}

interface DispatcherState {
  /** Start of the last minute that was fully processed (epoch ms). */
  lastCompleted?: number;
  lockedUntil?: number;
}

/**
 * One dispatcher run, started every minute (docs/adr/0007-reminder-dispatch.md): sends the reminders that
 * are due at this minute and any minutes missed since the last completed one (at most 9).
 * `dispatcher/state` records progress, so overlapping or repeated runs never send a minute twice.
 */
export async function runDispatcher(deps: DispatcherDeps): Promise<DispatchReport> {
  const report: DispatchReport = { minutesProcessed: 0, sent: 0, failed: 0, removed: 0, skipped: false };
  const nowMs = deps.now().getTime();
  const currentMinute = Math.floor(nowMs / MINUTE) * MINUTE;
  const stateRef = deps.db.collection('dispatcher').doc('state');

  const firstMinute = await deps.db.runTransaction(async (transaction) => {
    const state = (await transaction.get(stateRef)).data() as DispatcherState | undefined;
    if (state?.lockedUntil !== undefined && state.lockedUntil > nowMs) return undefined;
    const earliest = currentMinute - CATCH_UP_MINUTES * MINUTE;
    const start = state?.lastCompleted === undefined ? currentMinute : Math.max(state.lastCompleted + MINUTE, earliest);
    transaction.set(stateRef, { ...state, lockedUntil: nowMs + LOCK_MINUTES * MINUTE });
    return start;
  });
  if (firstMinute === undefined) return { ...report, skipped: true };

  try {
    const index = await deps.zones();
    for (let minute = firstMinute; minute <= currentMinute; minute += MINUTE) {
      for (const wall of wallClockMinutesDue(minute)) {
        const result = await dispatchMinute(deps, index, wall, minute, nowMs);
        report.sent += result.sent;
        report.failed += result.failed;
        report.removed += result.removed;
      }
      report.minutesProcessed += 1;
      await stateRef.set({ lastCompleted: minute, lockedUntil: nowMs + LOCK_MINUTES * MINUTE });
    }
  } finally {
    await stateRef.update({ lockedUntil: 0 });
  }
  return report;
}

interface MinuteResult {
  sent: number;
  failed: number;
  removed: number;
}

async function dispatchMinute(
  deps: DispatcherDeps,
  index: ZoneIndex,
  wall: WallClock,
  instantMs: number,
  nowMs: number,
): Promise<MinuteResult> {
  const result: MinuteResult = { sent: 0, failed: 0, removed: 0 };

  // Which (offset, waste type) pairs does any zone collect for this minute's reminders?
  const keys: string[] = [];
  for (const offsetDays of REMINDER_OFFSETS) {
    const target = addDays(wall.date, offsetDays);
    const types = new Set<WasteType>();
    for (const days of index.values()) for (const type of days.get(target) ?? []) types.add(type);
    for (const type of types) keys.push(`${wall.time}|${offsetDays}|${type}`);
  }
  if (keys.length === 0) return result;

  const candidates = await deps.db.collection('installations').where('ruleKeys', 'array-contains-any', keys).get();
  const messages: Message[] = [];
  const owners: string[] = [];

  for (const doc of candidates.docs) {
    const installation = doc.data() as StoredInstallation;
    const days = index.get(zoneIndexKey(installation.providerId, installation.zone));
    if (!days) continue;

    const groups = new Map<number, { pickupDate: LocalDate; types: Set<WasteType> }>();
    for (const rule of installation.rules) {
      if (rule.time !== wall.time) continue;
      const pickupDate = addDays(wall.date, rule.offsetDays);
      if (!days.get(pickupDate)?.has(rule.wasteType)) continue;
      const group = groups.get(rule.offsetDays) ?? { pickupDate, types: new Set<WasteType>() };
      group.types.add(rule.wasteType);
      groups.set(rule.offsetDays, group);
    }
    if (groups.size === 0) continue;

    const reminderGroups: ReminderGroup[] = [...groups].map(([offsetDays, group]) => ({
      offsetDays,
      pickupDate: group.pickupDate,
      types: [...group.types],
    }));
    const { title, body } = renderReminder(reminderGroups, installation.language);
    const earliestPickup = reminderGroups.map((group) => group.pickupDate).sort()[0] as LocalDate;
    // Offline phones get the reminder when they reconnect, but not after 12:00 on the pickup day (US-4 AC7).
    const ttlSeconds = Math.max(0, Math.floor((swissInstantAt(earliestPickup, '12:00') - nowMs) / 1000));

    messages.push({
      token: installation.fcmToken,
      notification: { title, body },
      android: {
        priority: 'high',
        ttl: ttlSeconds * 1000,
        notification: { channelId: 'reminders', tag: `${wall.date}T${wall.time}` },
      },
      data: { pickupDate: earliestPickup },
    });
    owners.push(doc.id);
  }

  const failureCodes = new Map<string, number>();
  for (let start = 0; start < messages.length; start += SEND_BATCH) {
    const batch = messages.slice(start, start + SEND_BATCH);
    const outcomes = await deps.send(batch);
    for (const [offset, outcome] of outcomes.entries()) {
      if (outcome.success) {
        result.sent += 1;
        continue;
      }
      result.failed += 1;
      const code = outcome.errorCode ?? 'unknown';
      if (code === DEAD_TOKEN) {
        // The app was uninstalled (or its data cleared): remove the installation (ADR-0009).
        await deleteInstallation(deps.db, owners[start + offset] as string, deps.deleteAuthUser);
        result.removed += 1;
      } else {
        failureCodes.set(code, (failureCodes.get(code) ?? 0) + 1);
      }
    }
  }
  if (failureCodes.size > 0)
    logger.error('ALERT fcm_send_failed', {
      minute: new Date(instantMs).toISOString(),
      codes: Object.fromEntries(failureCodes),
    });
  return result;
}
