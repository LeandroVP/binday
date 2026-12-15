import { createHash } from 'node:crypto';
import { type Firestore, Timestamp } from 'firebase-admin/firestore';
import {
  type LocalDate,
  type Pickup,
  type ScheduleSource,
  type ZoneKey,
  addDays,
  compareLocalDates,
  daysBetween,
  mergeSupplement,
  zoneDocumentId,
} from '@binday/shared';
import { logger } from 'firebase-functions/logger';
import { removeInactiveInstallations } from './cleanup.js';
import type { DeleteAuthUser } from './installations.js';
import { swissToday } from './swiss-date.js';
import type { SupplementSet } from './supplements.js';

/** Warn this many days before the known dates run out (ADR-0006: "prepare supplement"). */
export const COVERAGE_WARNING_DAYS = 60;

export interface Alert {
  type: string;
  details: Record<string, unknown>;
}

export interface DataJobDeps {
  db: Firestore;
  sources: readonly ScheduleSource[];
  supplements: readonly SupplementSet[];
  deleteAuthUser: DeleteAuthUser;
  now(): Date;
}

export interface DataJobReport {
  zonesWritten: number;
  zonesUnchanged: number;
  inactiveRemoved: number;
  alerts: Alert[];
}

/**
 * The daily data job (docs/adr/0006-collection-data-pipeline.md): refreshes the zone documents
 * from the official data plus supplement files, raises alerts for the maintainers, and removes
 * installations that have not been seen for 270 days. A failing source keeps its last good data.
 */
export async function runDataJob(deps: DataJobDeps): Promise<DataJobReport> {
  const report: DataJobReport = { zonesWritten: 0, zonesUnchanged: 0, inactiveRemoved: 0, alerts: [] };
  const alert = (type: string, details: Record<string, unknown>) => {
    report.alerts.push({ type, details });
    // One stable message per alert type, so Error Reporting groups repeats and e-mails only new problems.
    logger.error(`ALERT ${type}`, details);
  };
  const today = swissToday(deps.now());

  for (const source of deps.sources) {
    try {
      await updateProvider(source, deps, today, report, alert);
    } catch (error) {
      alert('provider_update_failed', { providerId: source.providerId, error: (error as Error).message });
    }
  }

  try {
    report.inactiveRemoved = await removeInactiveInstallations(deps.db, deps.deleteAuthUser, deps.now());
  } catch (error) {
    alert('inactive_cleanup_failed', { error: (error as Error).message });
  }

  logger.info('Daily data job finished', {
    zonesWritten: report.zonesWritten,
    zonesUnchanged: report.zonesUnchanged,
    inactiveRemoved: report.inactiveRemoved,
    alerts: report.alerts.length,
  });
  return report;
}

interface StoredZone {
  contentHash?: string;
  coverageUntil?: LocalDate;
}

async function updateProvider(
  source: ScheduleSource,
  deps: DataJobDeps,
  today: LocalDate,
  report: DataJobReport,
  alert: (type: string, details: Record<string, unknown>) => void,
): Promise<void> {
  const { providerId } = source;

  let openData: Awaited<ReturnType<ScheduleSource['fetchPickups']>>;
  let officialZones: ZoneKey[];
  try {
    [openData, officialZones] = await Promise.all([source.fetchPickups(today), source.listZones()]);
  } catch (error) {
    // The last good data stays in place (a corrupt or unreachable source never overwrites it).
    alert('data_source_failed', { providerId, error: (error as Error).message });
    return;
  }
  if (openData.unknownLabels.length > 0) alert('unknown_waste_labels', { providerId, labels: openData.unknownLabels });

  const stored = new Map<ZoneKey, StoredZone>();
  const storedSnapshot = await deps.db.collection('zones').where('providerId', '==', providerId).get();
  for (const doc of storedSnapshot.docs) stored.set(doc.get('zone') as ZoneKey, doc.data() as StoredZone);

  if (stored.size > 0) {
    const official = new Set(officialZones);
    const added = officialZones.filter((zone) => !stored.has(zone));
    const removed = [...stored.keys()].filter((zone) => !official.has(zone));
    if (added.length > 0 || removed.length > 0) alert('zone_list_changed', { providerId, added, removed });
  }

  const supplement =
    deps.supplements.find((set) => set.providerId === providerId)?.pickupsByZone ?? new Map<ZoneKey, Pickup[]>();
  const coverages: LocalDate[] = [];
  let supplementUsed = 0;
  let supplementDropped = 0;

  for (const zone of new Set([...officialZones, ...openData.pickups.keys()])) {
    const merged = mergeSupplement(openData.pickups.get(zone) ?? [], supplement.get(zone) ?? []);
    supplementUsed += merged.supplementUsed;
    supplementDropped += merged.supplementDropped;

    const previous = stored.get(zone);
    const last = merged.pickups.at(-1);
    if (!last) {
      // No future dates (e.g. the open data has ended): keep what we have, so the app still knows the coverage.
      if (previous?.coverageUntil) coverages.push(previous.coverageUntil);
      continue;
    }
    coverages.push(last.date);

    const contentHash = hashZone(merged.pickups, last.date);
    if (previous?.contentHash === contentHash) {
      report.zonesUnchanged += 1;
      continue;
    }
    await deps.db
      .collection('zones')
      .doc(zoneDocumentId(providerId, zone))
      .set({
        providerId,
        zone,
        pickups: merged.pickups,
        coverageUntil: last.date,
        contentHash,
        sourceUpdatedAt: Timestamp.fromDate(deps.now()),
      });
    report.zonesWritten += 1;
  }

  const earliestCoverage = coverages.sort(compareLocalDates)[0];
  if (earliestCoverage !== undefined && daysBetween(today, earliestCoverage) <= COVERAGE_WARNING_DAYS) {
    alert('supplement_needed', {
      providerId,
      year: Number(addDays(earliestCoverage, 1).slice(0, 4)),
      coverageUntil: earliestCoverage,
      daysLeft: daysBetween(today, earliestCoverage),
    });
  }
  if (supplementDropped > 0 && supplementUsed === 0) {
    alert('supplement_redundant', { providerId, ignoredPickups: supplementDropped });
  }
}

function hashZone(pickups: readonly Pickup[], coverageUntil: LocalDate): string {
  const lines = pickups.map((pickup) => `${pickup.date}|${pickup.type}|${pickup.source}`);
  return createHash('sha256')
    .update(`${coverageUntil}\n${lines.join('\n')}`)
    .digest('hex');
}
