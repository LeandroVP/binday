import { randomUUID } from 'node:crypto';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { Timestamp, getFirestore } from 'firebase-admin/firestore';
import type { Message, TokenMessage } from 'firebase-admin/messaging';
import { type LocalDate, type ReminderRule, type WasteType, computeRuleKeys, parseLocalDate } from '@binday/shared';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { type DispatcherDeps, type SendResult, runDispatcher } from '../src/dispatcher.js';
import type { ZoneIndex } from '../src/zone-index.js';

// Runs inside `firebase emulators:exec` with the Firestore and Auth emulators.
// Firebase Cloud Messaging is replaced by a recorder; every test uses its own provider id.

let db: FirebaseFirestore.Firestore;

beforeAll(() => {
  if (getApps().length === 0) initializeApp({ projectId: 'demo-binday' });
  db = getFirestore();
});

// The dispatcher's progress document is global; every test starts from a clean slate.
beforeEach(async () => {
  await db.collection('dispatcher').doc('state').delete();
});

const rule = (wasteType: WasteType, offsetDays: 0 | 1 | 2 | 7, time: string): ReminderRule => ({
  wasteType,
  offsetDays,
  time,
});

interface Setup {
  providerId: string;
  zones: ZoneIndex;
  sent: TokenMessage[];
  outcomes: Map<string, SendResult>;
  run(isoInstant: string): ReturnType<typeof runDispatcher>;
}

/** A provider with the given zone calendars: `{ B: { '2026-12-16': ['paper'] } }`. */
function setup(calendars: Record<string, Record<string, WasteType[]>>): Setup {
  const providerId = `disp${randomUUID().slice(0, 8)}`;
  const zones: ZoneIndex = new Map();
  for (const [zone, days] of Object.entries(calendars)) {
    zones.set(
      `${providerId}_${zone}`,
      new Map(
        Object.entries(days).map(
          ([date, types]) => [parseLocalDate(date), new Set(types)] as [LocalDate, Set<WasteType>],
        ),
      ),
    );
  }
  const sent: TokenMessage[] = [];
  const outcomes = new Map<string, SendResult>();
  const deps = (isoInstant: string): DispatcherDeps => ({
    db,
    zones: () => Promise.resolve(zones),
    send: (messages: Message[]) => {
      sent.push(...(messages as TokenMessage[]));
      return Promise.resolve(
        messages.map((message) => outcomes.get((message as TokenMessage).token) ?? { success: true }),
      );
    },
    deleteAuthUser: (uid) => getAuth().deleteUser(uid),
    now: () => new Date(isoInstant),
  });
  return { providerId, zones, sent, outcomes, run: (isoInstant) => runDispatcher(deps(isoInstant)) };
}

async function addInstallation(
  providerId: string,
  zone: string,
  rules: ReminderRule[],
  options: { language?: 'de' | 'en'; uid?: string } = {},
): Promise<{ uid: string; token: string }> {
  const uid = options.uid ?? `inst-${randomUUID()}`;
  const token = `token-${randomUUID()}`.padEnd(40, 'x');
  await db
    .collection('installations')
    .doc(uid)
    .set({
      fcmToken: token,
      providerId,
      zone,
      wasteTypes: [...new Set(rules.map((r) => r.wasteType))],
      rules,
      ruleKeys: computeRuleKeys(rules),
      language: options.language ?? 'de',
      appVersion: '1.0.0',
      lastSeenAt: Timestamp.now(),
      notPublishedToldFor: null,
    });
  return { uid, token };
}

// Tuesday 15 December 2026, 19:00 in Zurich (UTC+1).
const AT_19_00 = '2026-12-15T18:00:30Z';
const sentTo = (s: Setup, token: string) => s.sent.filter((message) => message.token === token);

describe('sending a reminder', () => {
  it('sends the day-before reminder at the configured minute, with the right content', async () => {
    const s = setup({ B: { '2026-12-16': ['paper'] } });
    const { token } = await addInstallation(s.providerId, 'B', [rule('paper', 1, '19:00')]);

    const report = await s.run(AT_19_00);

    expect(report).toMatchObject({ sent: 1, failed: 0, removed: 0, minutesProcessed: 1 });
    const [message] = sentTo(s, token);
    expect(message).toEqual({
      token,
      notification: { title: 'Papier & Karton morgen', body: 'Abfuhr am Mi., 16. Dez.' },
      android: {
        priority: 'high',
        // until 12:00 on the pickup day (11:00 UTC), from 18:00:30 UTC: 16 h 59 min 30 s
        ttl: 61_170_000,
        notification: { channelId: 'reminders', tag: '2026-12-15T19:00' },
      },
      data: { pickupDate: '2026-12-16' },
    });
  });

  it('renders English for English installations', async () => {
    const s = setup({ B: { '2026-12-16': ['household'] } });
    const { token } = await addInstallation(s.providerId, 'B', [rule('household', 1, '19:00')], { language: 'en' });
    await s.run(AT_19_00);
    expect(sentTo(s, token)[0]?.notification).toEqual({
      title: 'Household waste tomorrow',
      body: 'Collection on Wed 16 Dec',
    });
  });

  it('sends nothing in other minutes', async () => {
    const s = setup({ B: { '2026-12-16': ['paper'] } });
    const { token } = await addInstallation(s.providerId, 'B', [rule('paper', 1, '19:00')]);
    await s.run('2026-12-15T17:59:00Z'); // 18:59
    await db.collection('dispatcher').doc('state').delete(); // as if no minute had been missed in between
    await s.run('2026-12-15T18:01:00Z'); // 19:01
    expect(sentTo(s, token)).toHaveLength(0);
  });

  it.each([
    [0, '2026-12-15', 'Papier & Karton heute'],
    [1, '2026-12-16', 'Papier & Karton morgen'],
    [2, '2026-12-17', 'Papier & Karton in 2 Tagen'],
    [7, '2026-12-22', 'Papier & Karton in einer Woche'],
  ] as const)('supports an offset of %i days', async (offset, pickupDate, title) => {
    const s = setup({ B: { [pickupDate]: ['paper'] } });
    const { token } = await addInstallation(s.providerId, 'B', [rule('paper', offset, '19:00')]);
    await s.run(AT_19_00);
    expect(sentTo(s, token)[0]?.notification?.title).toBe(title);
  });

  it('sends only for the waste types the zone really collects that day', async () => {
    const s = setup({ B: { '2026-12-16': ['household'] } });
    const { token } = await addInstallation(s.providerId, 'B', [rule('paper', 1, '19:00')]);
    await s.run(AT_19_00);
    expect(sentTo(s, token)).toHaveLength(0);
  });

  it('uses the installation’s own zone', async () => {
    const s = setup({ B: { '2026-12-16': ['paper'] }, C: { '2026-12-17': ['paper'] } });
    const inC = await addInstallation(s.providerId, 'C', [rule('paper', 1, '19:00')]);
    await s.run(AT_19_00);
    expect(sentTo(s, inC.token)).toHaveLength(0);
  });

  it('merges everything due in the same minute into one notification', async () => {
    const s = setup({ B: { '2026-12-16': ['paper', 'household'], '2026-12-22': ['bulky'] } });
    const { token } = await addInstallation(
      s.providerId,
      'B',
      [rule('paper', 1, '19:00'), rule('household', 1, '19:00'), rule('bulky', 7, '19:00'), rule('metal', 1, '19:00')],
      { language: 'en' },
    );
    await s.run(AT_19_00);

    const messages = sentTo(s, token);
    expect(messages).toHaveLength(1);
    expect(messages[0]?.notification).toEqual({
      title: 'Household waste and Paper & carton tomorrow · Bulky waste in one week',
      body: 'Collection on Wed 16 Dec · Tue 22 Dec',
    });
  });

  it('never lets the time to live go negative', async () => {
    const s = setup({ B: { '2026-12-15': ['paper'] } });
    const { token } = await addInstallation(s.providerId, 'B', [rule('paper', 0, '13:00')]);
    await s.run('2026-12-15T12:00:10Z'); // 13:00, after the noon limit of the pickup day
    expect(sentTo(s, token)[0]?.android?.ttl).toBe(0);
  });
});

describe('exactly once', () => {
  it('does not send a minute twice when it runs again', async () => {
    const s = setup({ B: { '2026-12-16': ['paper'] } });
    const { token } = await addInstallation(s.providerId, 'B', [rule('paper', 1, '19:00')]);
    await s.run(AT_19_00);
    const second = await s.run('2026-12-15T18:00:50Z');
    expect(second.minutesProcessed).toBe(0);
    expect(sentTo(s, token)).toHaveLength(1);
  });

  it('sends exactly once when two runs start at the same time', async () => {
    const s = setup({ B: { '2026-12-16': ['paper'] } });
    const { token } = await addInstallation(s.providerId, 'B', [rule('paper', 1, '19:00')]);
    // The second run is either turned away by the lock or finds the minute already done.
    const reports = await Promise.all([s.run(AT_19_00), s.run(AT_19_00)]);
    expect(reports.reduce((total, report) => total + report.minutesProcessed, 0)).toBe(1);
    expect(sentTo(s, token)).toHaveLength(1);
  });

  it('skips while another run holds a fresh lock, and takes over once it has expired', async () => {
    const s = setup({ B: { '2026-12-16': ['paper'] } });
    const { token } = await addInstallation(s.providerId, 'B', [rule('paper', 1, '19:00')]);
    const nowMs = Date.parse(AT_19_00);

    await db
      .collection('dispatcher')
      .doc('state')
      .set({ lockedUntil: nowMs + 60_000 });
    expect((await s.run(AT_19_00)).skipped).toBe(true);
    expect(sentTo(s, token)).toHaveLength(0);

    await db
      .collection('dispatcher')
      .doc('state')
      .set({ lockedUntil: nowMs - 1 });
    expect((await s.run(AT_19_00)).skipped).toBe(false);
    expect(sentTo(s, token)).toHaveLength(1);
  });
});

describe('catching up after missed minutes', () => {
  const lastCompleted = (isoInstant: string) =>
    db
      .collection('dispatcher')
      .doc('state')
      .set({ lastCompleted: Date.parse(isoInstant) });

  it('processes the minutes since the last completed one', async () => {
    const s = setup({ B: { '2026-12-16': ['paper'] } });
    const { token } = await addInstallation(s.providerId, 'B', [rule('paper', 1, '18:57')]);
    await lastCompleted('2026-12-15T17:55:00Z'); // 18:55

    const report = await s.run('2026-12-15T18:00:20Z'); // 19:00
    expect(report.minutesProcessed).toBe(5); // 18:56 .. 19:00
    expect(sentTo(s, token)).toHaveLength(1);
    expect(sentTo(s, token)[0]?.android?.notification?.tag).toBe('2026-12-15T18:57');
  });

  it('goes back at most nine minutes after a longer outage', async () => {
    const s = setup({ B: { '2026-12-16': ['paper'] } });
    const tooOld = await addInstallation(s.providerId, 'B', [rule('paper', 1, '18:30')]);
    const recent = await addInstallation(s.providerId, 'B', [rule('paper', 1, '18:52')]);
    await lastCompleted('2026-12-15T17:00:00Z'); // 18:00, an hour ago

    const report = await s.run(AT_19_00);
    expect(report.minutesProcessed).toBe(10); // 18:51 .. 19:00
    expect(sentTo(s, tooOld.token)).toHaveLength(0);
    expect(sentTo(s, recent.token)).toHaveLength(1);
  });

  it('starts with the current minute only on the very first run', async () => {
    const s = setup({ B: { '2026-12-16': ['paper'] } });
    const { token } = await addInstallation(s.providerId, 'B', [rule('paper', 1, '18:58')]);
    expect((await s.run(AT_19_00)).minutesProcessed).toBe(1);
    expect(sentTo(s, token)).toHaveLength(0);
  });

  it('releases the lock and keeps its progress when sending fails', async () => {
    const s = setup({ B: { '2026-12-16': ['paper'] } });
    await addInstallation(s.providerId, 'B', [rule('paper', 1, '19:00')]);
    const failing: DispatcherDeps = {
      db,
      zones: () => Promise.resolve(s.zones),
      send: () => Promise.reject(new Error('FCM down')),
      deleteAuthUser: () => Promise.resolve(),
      now: () => new Date(AT_19_00),
    };
    await expect(runDispatcher(failing)).rejects.toThrow('FCM down');

    const state = (await db.collection('dispatcher').doc('state').get()).data();
    expect(state?.['lockedUntil']).toBe(0);
    expect(state?.['lastCompleted']).toBeUndefined(); // the failed minute is retried by the next run
  });
});

describe('failures', () => {
  it('removes installations whose push token is no longer registered, with their Auth user', async () => {
    const s = setup({ B: { '2026-12-16': ['paper'] } });
    const dead = await addInstallation(s.providerId, 'B', [rule('paper', 1, '19:00')]);
    const alive = await addInstallation(s.providerId, 'B', [rule('paper', 1, '19:00')]);
    await getAuth().createUser({ uid: dead.uid });
    s.outcomes.set(dead.token, { success: false, errorCode: 'messaging/registration-token-not-registered' });

    const report = await s.run(AT_19_00);

    expect(report).toMatchObject({ sent: 1, failed: 1, removed: 1 });
    expect((await db.collection('installations').doc(dead.uid).get()).exists).toBe(false);
    await expect(getAuth().getUser(dead.uid)).rejects.toMatchObject({ code: 'auth/user-not-found' });
    expect((await db.collection('installations').doc(alive.uid).get()).exists).toBe(true);
  });

  it('keeps installations after other send errors and counts them', async () => {
    const s = setup({ B: { '2026-12-16': ['paper'] } });
    const { uid, token } = await addInstallation(s.providerId, 'B', [rule('paper', 1, '19:00')]);
    s.outcomes.set(token, { success: false, errorCode: 'messaging/internal-error' });

    expect(await s.run(AT_19_00)).toMatchObject({ sent: 0, failed: 1, removed: 0 });
    expect((await db.collection('installations').doc(uid).get()).exists).toBe(true);
  });
});

describe('daylight saving', () => {
  it('sends a reminder set for the skipped hour at 03:00 on the spring-forward day, once', async () => {
    const s = setup({ B: { '2027-03-28': ['household'] } });
    const { token } = await addInstallation(s.providerId, 'B', [rule('household', 0, '02:30')]);

    await s.run('2027-03-28T00:59:30Z'); // 01:59, nothing yet
    expect(sentTo(s, token)).toHaveLength(0);
    await s.run('2027-03-28T01:00:20Z'); // 03:00, the skipped hour is due now
    await s.run('2027-03-28T01:01:20Z');
    await s.run('2027-03-28T01:30:20Z');
    expect(sentTo(s, token)).toHaveLength(1);
    expect(sentTo(s, token)[0]?.notification?.title).toBe('Kehricht heute');
  });

  it('sends a reminder for 02:30 on the fall-back day at its first occurrence only', async () => {
    const s = setup({ B: { '2027-10-31': ['household'] } });
    const { token } = await addInstallation(s.providerId, 'B', [rule('household', 0, '02:30')]);

    await s.run('2027-10-31T00:30:20Z'); // 02:30 CEST, the first time
    await s.run('2027-10-31T01:30:20Z'); // 02:30 CET, the second time
    expect(sentTo(s, token)).toHaveLength(1);
  });

  it('computes the pickup day in Swiss time just after midnight in summer', async () => {
    const s = setup({ B: { '2027-07-01': ['paper'] } });
    const { token } = await addInstallation(s.providerId, 'B', [rule('paper', 0, '00:30')]);
    await s.run('2027-06-30T22:30:20Z'); // 00:30 on 1 July in Zurich, still 30 June in UTC
    expect(sentTo(s, token)).toHaveLength(1);
  });
});
