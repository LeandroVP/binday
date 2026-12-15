import { randomUUID } from 'node:crypto';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { Timestamp, getFirestore } from 'firebase-admin/firestore';
import { type LocalDate, type Pickup, type ScheduleSource, type WasteType, parseLocalDate } from '@binday/shared';
import { beforeAll, describe, expect, it } from 'vitest';
import { type DataJobDeps, runDataJob } from '../src/data-job.js';
import { toSupplementSets } from '../src/supplements.js';

// Runs inside `firebase emulators:exec` with the Firestore and Auth emulators.
// Every test uses its own provider id, so zone documents of different tests never mix.

let db: FirebaseFirestore.Firestore;
const NOW = new Date('2026-12-14T03:30:00Z'); // 04:30 in Zurich

beforeAll(() => {
  if (getApps().length === 0) initializeApp({ projectId: 'demo-binday' });
  db = getFirestore();
});

const pickup = (date: string, type: WasteType, source: Pickup['source'] = 'open-data'): Pickup => ({
  date: parseLocalDate(date),
  type,
  source,
});

interface FakeOptions {
  zones: Record<string, Pickup[]>;
  officialZones?: string[];
  unknownLabels?: string[];
  fail?: Error;
}

function fakeSource(providerId: string, options: FakeOptions): ScheduleSource {
  return {
    providerId,
    listZones: () =>
      options.fail
        ? Promise.reject(options.fail)
        : Promise.resolve(options.officialZones ?? Object.keys(options.zones)),
    fetchPickups: () =>
      options.fail
        ? Promise.reject(options.fail)
        : Promise.resolve({
            pickups: new Map(Object.entries(options.zones)),
            unknownLabels: options.unknownLabels ?? [],
          }),
  };
}

const newProvider = () => `job${randomUUID().slice(0, 8)}`;

function job(sources: ScheduleSource[], overrides: Partial<DataJobDeps> = {}) {
  return runDataJob({
    db,
    sources,
    supplements: [],
    deleteAuthUser: (uid) => getAuth().deleteUser(uid),
    now: () => NOW,
    ...overrides,
  });
}

const zoneDoc = async (providerId: string, zone: string) =>
  (await db.collection('zones').doc(`${providerId}_${zone}`).get()).data();
const alertTypes = (report: Awaited<ReturnType<typeof job>>) => report.alerts.map((alert) => alert.type);

describe('zone documents', () => {
  const zones = {
    B: [pickup('2027-03-05', 'household'), pickup('2027-03-10', 'paper')],
    C: [pickup('2027-03-06', 'metal')],
  };

  it('writes one document per zone with the coverage date', async () => {
    const id = newProvider();
    const report = await job([fakeSource(id, { zones })]);

    expect(report).toMatchObject({ zonesWritten: 2, zonesUnchanged: 0, alerts: [] });
    expect(await zoneDoc(id, 'B')).toMatchObject({
      providerId: id,
      zone: 'B',
      coverageUntil: '2027-03-10',
      pickups: zones.B,
    });
    expect(await zoneDoc(id, 'C')).toMatchObject({ coverageUntil: '2027-03-06' });
  });

  it('does not rewrite zones whose data is unchanged', async () => {
    const id = newProvider();
    await job([fakeSource(id, { zones })]);
    const first = (await zoneDoc(id, 'B'))?.['sourceUpdatedAt'] as Timestamp;

    const report = await job([fakeSource(id, { zones })], { now: () => new Date(NOW.getTime() + 86_400_000) });
    expect(report).toMatchObject({ zonesWritten: 0, zonesUnchanged: 2 });
    expect(((await zoneDoc(id, 'B'))?.['sourceUpdatedAt'] as Timestamp).toMillis()).toBe(first.toMillis());
  });

  it('updates only the zones whose data changed', async () => {
    const id = newProvider();
    await job([fakeSource(id, { zones })]);
    const changed = { ...zones, B: [...zones.B, pickup('2027-03-17', 'paper')] };

    const report = await job([fakeSource(id, { zones: changed })]);
    expect(report).toMatchObject({ zonesWritten: 1, zonesUnchanged: 1 });
    expect(await zoneDoc(id, 'B')).toMatchObject({ coverageUntil: '2027-03-17' });
  });
});

describe('failures keep the last good data', () => {
  it('leaves the documents untouched and alerts when the source fails', async () => {
    const id = newProvider();
    await job([fakeSource(id, { zones: { B: [pickup('2027-03-05', 'household')] } })]);

    const report = await job([fakeSource(id, { zones: {}, fail: new Error('HTTP 503 from data.bs.ch') })]);
    expect(alertTypes(report)).toEqual(['data_source_failed']);
    expect(report.alerts[0]?.details).toMatchObject({ providerId: id, error: 'HTTP 503 from data.bs.ch' });
    expect(await zoneDoc(id, 'B')).toMatchObject({ coverageUntil: '2027-03-05' });
  });

  it('keeps the old zone when the source has no future dates left, and still raises the coverage alert', async () => {
    const id = newProvider();
    await job([fakeSource(id, { zones: { B: [pickup('2026-12-31', 'household')] } })]);

    const report = await job([fakeSource(id, { zones: {}, officialZones: ['B'] })], {
      now: () => new Date('2027-01-05T03:30:00Z'),
    });
    expect(report.zonesWritten).toBe(0);
    expect(await zoneDoc(id, 'B')).toMatchObject({ coverageUntil: '2026-12-31' });
    expect(alertTypes(report)).toContain('supplement_needed');
  });

  it('continues with the other providers when one fails', async () => {
    const [broken, healthy] = [newProvider(), newProvider()];
    const report = await job([
      fakeSource(broken, { zones: {}, fail: new Error('down') }),
      fakeSource(healthy, { zones: { B: [pickup('2027-03-05', 'household')] } }),
    ]);
    expect(alertTypes(report)).toEqual(['data_source_failed']);
    expect(await zoneDoc(healthy, 'B')).toBeDefined();
  });
});

describe('alerts for the maintainers', () => {
  it('reports unknown waste labels', async () => {
    const id = newProvider();
    const report = await job([
      fakeSource(id, { zones: { B: [pickup('2027-03-05', 'household')] }, unknownLabels: ['Sondermüll'] }),
    ]);
    expect(report.alerts).toEqual([
      { type: 'unknown_waste_labels', details: { providerId: id, labels: ['Sondermüll'] } },
    ]);
  });

  it('reports a changed zone list once zones are stored', async () => {
    const id = newProvider();
    const data = { B: [pickup('2027-03-05', 'household')] };
    expect(alertTypes(await job([fakeSource(id, { zones: data })]))).toEqual([]);

    const report = await job([fakeSource(id, { zones: data, officialZones: ['B', 'NEW'] })]);
    expect(report.alerts).toEqual([
      { type: 'zone_list_changed', details: { providerId: id, added: ['NEW'], removed: [] } },
    ]);
  });

  it('asks for a supplement when the dates end within 60 days, naming the year that is missing', async () => {
    const id = newProvider();
    const report = await job([fakeSource(id, { zones: { B: [pickup('2026-12-31', 'household')] } })]);
    expect(report.alerts).toEqual([
      { type: 'supplement_needed', details: { providerId: id, year: 2027, coverageUntil: '2026-12-31', daysLeft: 17 } },
    ]);
  });

  it('is quiet while the coverage is more than 60 days away, and alerts on the 60th day', async () => {
    const id = newProvider();
    const zones = { B: [pickup('2027-02-12', 'household')] };
    expect(alertTypes(await job([fakeSource(id, { zones })], { now: () => new Date('2026-12-13T03:30:00Z') }))).toEqual(
      [],
    ); // 61 days
    expect(alertTypes(await job([fakeSource(id, { zones })], { now: () => new Date('2026-12-14T03:30:00Z') }))).toEqual(
      ['supplement_needed'],
    ); // 60 days
  });

  it('uses the zone with the earliest end for the coverage alert', async () => {
    const id = newProvider();
    const zones = { B: [pickup('2027-12-31', 'household')], C: [pickup('2026-12-20', 'household')] };
    const report = await job([fakeSource(id, { zones })]);
    expect(report.alerts[0]?.details).toMatchObject({ coverageUntil: '2026-12-20' });
  });
});

describe('supplement data', () => {
  const supplementFor = (providerId: string, zone: string, pickups: Pickup[]) => [
    { providerId, files: 1, pickupsByZone: new Map([[zone, pickups]]) },
  ];

  it('extends the coverage and quiets the alert', async () => {
    const id = newProvider();
    const supplement = supplementFor(id, 'B', [
      pickup('2027-01-05', 'household', 'supplement'),
      pickup('2027-12-28', 'paper', 'supplement'),
    ]);
    const report = await job([fakeSource(id, { zones: { B: [pickup('2026-12-31', 'household')] } })], {
      supplements: supplement,
    });

    expect(report.alerts).toEqual([]);
    const doc = await zoneDoc(id, 'B');
    expect(doc?.['coverageUntil']).toBe('2027-12-28');
    expect((doc?.['pickups'] as Pickup[]).map((p) => p.source)).toEqual(['open-data', 'supplement', 'supplement']);
  });

  it('is replaced by the official data once that has caught up, and the job says it can be retired', async () => {
    const id = newProvider();
    const supplement = supplementFor(id, 'B', [pickup('2027-01-05', 'household', 'supplement')]);
    const open = { B: [pickup('2027-01-05', 'household'), pickup('2027-12-30', 'household')] };

    const report = await job([fakeSource(id, { zones: open })], { supplements: supplement });
    expect(alertTypes(report)).toEqual(['supplement_redundant']);
    expect(((await zoneDoc(id, 'B'))?.['pickups'] as Pickup[]).every((p) => p.source === 'open-data')).toBe(true);
  });

  it('ignores supplements of other providers', async () => {
    const id = newProvider();
    const other = supplementFor(newProvider(), 'B', [pickup('2027-01-05', 'household', 'supplement')]);
    await job([fakeSource(id, { zones: { B: [pickup('2026-12-31', 'household')] } })], { supplements: other });
    expect((await zoneDoc(id, 'B'))?.['coverageUntil']).toBe('2026-12-31');
  });

  it('builds the sets from validated files', () => {
    const sets = toSupplementSets([
      {
        providerId: 'basel',
        year: 2027,
        source: 'https://example.org/a.pdf',
        zones: { B: [{ date: '2027-01-05' as LocalDate, type: 'household' }] },
      },
    ]);
    expect(sets).toHaveLength(1);
  });
});

describe('inactive installations', () => {
  async function installation(uid: string, lastSeen: Date): Promise<void> {
    await getAuth().createUser({ uid });
    await db
      .collection('installations')
      .doc(uid)
      .set({ lastSeenAt: Timestamp.fromDate(lastSeen) });
    await db.collection('rateLimits').doc(`${uid}_write`).set({ count: 1 });
  }
  const daysAgo = (days: number) => new Date(NOW.getTime() - days * 86_400_000);

  it('removes installations unseen for more than 270 days, with their counters and Auth users', async () => {
    const [stale, fresh, boundary] = [`stale-${randomUUID()}`, `fresh-${randomUUID()}`, `edge-${randomUUID()}`];
    await installation(stale, daysAgo(271));
    await installation(fresh, daysAgo(10));
    await installation(boundary, daysAgo(270));

    const report = await job([]);

    expect(report.inactiveRemoved).toBeGreaterThanOrEqual(1);
    expect((await db.collection('installations').doc(stale).get()).exists).toBe(false);
    expect((await db.collection('rateLimits').doc(`${stale}_write`).get()).exists).toBe(false);
    await expect(getAuth().getUser(stale)).rejects.toMatchObject({ code: 'auth/user-not-found' });
    expect((await db.collection('installations').doc(fresh).get()).exists).toBe(true);
    expect((await db.collection('installations').doc(boundary).get()).exists).toBe(true);
    expect((await getAuth().getUser(fresh)).uid).toBe(fresh);
  });

  it('copes with an installation whose Auth user is already gone', async () => {
    const uid = `orphan-${randomUUID()}`;
    await db
      .collection('installations')
      .doc(uid)
      .set({ lastSeenAt: Timestamp.fromDate(daysAgo(400)) });
    const report = await job([]);
    expect(report.alerts).toEqual([]);
    expect((await db.collection('installations').doc(uid).get()).exists).toBe(false);
  });
});
