import { getMessaging } from 'firebase-admin/messaging';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { runDispatcher } from './dispatcher.js';
import { firebaseDeps } from './firebase-deps.js';
import { type ZoneIndex, cachedZoneIndex } from './zone-index.js';

// Kept across invocations of a warm instance, so the zone documents are read about every five minutes.
let zones: (() => Promise<ZoneIndex>) | undefined;

/**
 * Sends the reminders that are due, every minute (docs/adr/0007-reminder-dispatch.md).
 * One instance and no automatic retries: the next run catches up on missed minutes itself.
 */
export const dispatchReminders = onSchedule(
  {
    schedule: '* * * * *',
    timeZone: 'Europe/Zurich',
    maxInstances: 1,
    retryCount: 0,
    timeoutSeconds: 120,
    memory: '256MiB',
  },
  async () => {
    const deps = firebaseDeps('dispatcher');
    zones ??= cachedZoneIndex(deps.db);
    await runDispatcher({
      db: deps.db,
      zones,
      deleteAuthUser: deps.deleteAuthUser,
      now: deps.now,
      send: async (messages) => {
        const response = await getMessaging().sendEach(messages);
        return response.responses.map((outcome) => ({
          success: outcome.success,
          ...(outcome.error ? { errorCode: outcome.error.code } : {}),
        }));
      },
    });
  },
);
