import { fileURLToPath } from 'node:url';
import { createScheduleSources } from '@binday/shared';
import { logger } from 'firebase-functions/logger';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { runDataJob } from './data-job.js';
import { firebaseDeps } from './firebase-deps.js';
import { fetchJson } from './fetch-json.js';
import { loadSupplements } from './supplements.js';

/** Supplement files are copied next to the bundle by the build (functions/build.mjs). */
const SUPPLEMENT_DIRECTORY = fileURLToPath(new URL('./data/', import.meta.url));

/**
 * Runs the daily data job at 04:30 Swiss time (docs/adr/0006-collection-data-pipeline.md).
 * One instance, no automatic retries: the job is idempotent and runs again tomorrow.
 */
export const dailyDataJob = onSchedule(
  {
    schedule: '30 4 * * *',
    timeZone: 'Europe/Zurich',
    maxInstances: 1,
    retryCount: 0,
    timeoutSeconds: 540,
    memory: '512MiB',
  },
  async () => {
    const deps = firebaseDeps('daily');
    const { sets, invalid } = await loadSupplements(SUPPLEMENT_DIRECTORY);
    for (const problem of invalid) logger.error('ALERT supplement_invalid', { ...problem });
    await runDataJob({
      db: deps.db,
      deleteAuthUser: deps.deleteAuthUser,
      now: deps.now,
      sources: createScheduleSources(fetchJson),
      supplements: sets,
    });
  },
);
