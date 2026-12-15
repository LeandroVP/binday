import { randomUUID } from 'node:crypto';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { firebaseDeps } from '../src/firebase-deps.js';
import { getFirestore } from 'firebase-admin/firestore';
import { beforeAll, describe, expect, it } from 'vitest';
import { type HandlerDeps, handleRequest } from '../src/handler.js';
import type { ApiRequest, ApiResponse } from '../src/http.js';

// Runs inside `firebase emulators:exec` (npm run test:emulators at the repository root).
// Firestore and Authentication are the real emulators. App Check has no emulator, so its
// verifier is replaced: it accepts exactly the token "valid-app-check".

const authHost = process.env['FIREBASE_AUTH_EMULATOR_HOST'] ?? '127.0.0.1:9099';
const VALID_APP_CHECK = 'valid-app-check';

let db: FirebaseFirestore.Firestore;
let clock = new Date('2026-12-14T10:00:00Z');

const deps = (): HandlerDeps => ({
  ...firebaseDeps('test'),
  verifyAppCheck: (token) => (token === VALID_APP_CHECK ? Promise.resolve() : Promise.reject(new Error('bad token'))),
  now: () => clock,
});

beforeAll(async () => {
  if (getApps().length === 0) initializeApp({ projectId: 'demo-binday' });
  db = getFirestore();
  // The API accepts a registration only for zones that the daily data job has stored.
  for (const zone of ['A', 'B', 'C', 'D']) {
    await db
      .collection('zones')
      .doc(`basel_${zone}`)
      .set({
        providerId: 'basel',
        zone,
        coverageUntil: '2026-12-31',
        pickups: [{ date: '2026-12-31', type: 'household', source: 'open-data' }],
      });
  }
});

interface TestUser {
  uid: string;
  idToken: string;
}

/** Anonymous sign-in against the Auth emulator, like the app does. */
async function signInAnonymously(): Promise<TestUser> {
  const response = await fetch(
    `http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake-api-key`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ returnSecureToken: true }),
    },
  );
  const data = (await response.json()) as { idToken: string; localId: string };
  return { uid: data.localId, idToken: data.idToken };
}

const registration = (overrides: Record<string, unknown> = {}) => ({
  fcmToken: `token-${randomUUID()}`.padEnd(40, 'x'),
  providerId: 'basel',
  zone: 'B',
  wasteTypes: ['household', 'paper'],
  rules: [
    { wasteType: 'household', offsetDays: 1, time: '19:00' },
    { wasteType: 'paper', offsetDays: 1, time: '19:00' },
    { wasteType: 'paper', offsetDays: 0, time: '07:00' },
  ],
  language: 'de',
  appVersion: '1.0.0',
  ...overrides,
});

function call(
  method: string,
  path: string,
  options: { user?: TestUser; appCheck?: string | null; body?: unknown } = {},
): Promise<ApiResponse> {
  const headers: ApiRequest['headers'] = {};
  if (options.appCheck !== null) headers['x-firebase-appcheck'] = options.appCheck ?? VALID_APP_CHECK;
  if (options.user) headers['authorization'] = `Bearer ${options.user.idToken}`;
  return handleRequest({ method, path, headers, body: options.body }, deps());
}

const installation = async (uid: string) => (await db.collection('installations').doc(uid).get()).data();

describe('authentication', () => {
  it('serves the health check without credentials', async () => {
    expect((await call('GET', '/v1/health', { appCheck: null })).status).toBe(200);
  });

  it.each([
    ['PUT', '/v1/installation'],
    ['DELETE', '/v1/installation'],
    ['GET', '/v1/zones/basel/B'],
  ])('rejects %s %s without credentials', async (method, path) => {
    expect((await call(method, path, { appCheck: null })).status).toBe(401);
  });

  it('rejects a valid user without a valid App Check token', async () => {
    const user = await signInAnonymously();
    expect((await call('PUT', '/v1/installation', { user, appCheck: 'forged', body: registration() })).status).toBe(
      401,
    );
    expect((await call('PUT', '/v1/installation', { user, appCheck: null, body: registration() })).status).toBe(401);
    expect(await installation(user.uid)).toBeUndefined();
  });

  it('rejects a valid App Check token without a valid ID token', async () => {
    const user = await signInAnonymously();
    const forged = { ...user, idToken: `${user.idToken.slice(0, -4)}AAAA` };
    expect((await call('PUT', '/v1/installation', { user: forged, body: registration() })).status).toBe(401);
    expect((await call('PUT', '/v1/installation', { body: registration() })).status).toBe(401);
  });

  it('does not reveal why a request was rejected', async () => {
    const user = await signInAnonymously();
    const noAppCheck = await call('GET', '/v1/zones/basel/B', { user, appCheck: 'forged' });
    const noUser = await call('GET', '/v1/zones/basel/B', {});
    expect(noAppCheck).toEqual(noUser);
  });
});

describe('PUT /v1/installation', () => {
  it('creates the installation with computed rule keys', async () => {
    const user = await signInAnonymously();
    const body = registration();
    const response = await call('PUT', '/v1/installation', { user, body });
    expect(response).toEqual({ status: 200, body: { status: 'ok' } });

    const stored = await installation(user.uid);
    expect(stored).toMatchObject({
      fcmToken: body.fcmToken,
      providerId: 'basel',
      zone: 'B',
      language: 'de',
      ruleKeys: ['07:00|0|paper', '19:00|1|household', '19:00|1|paper'],
      notPublishedToldFor: null,
    });
    expect(stored?.['createdAt'].toDate()).toEqual(clock);
  });

  it('is idempotent and keeps createdAt on later updates', async () => {
    const user = await signInAnonymously();
    const body = registration();
    await call('PUT', '/v1/installation', { user, body });
    const created = (await installation(user.uid))?.['createdAt'].toMillis();

    clock = new Date(clock.getTime() + 60_000);
    const changed = { ...body, language: 'en', rules: [{ wasteType: 'paper', offsetDays: 2, time: '18:30' }] };
    expect((await call('PUT', '/v1/installation', { user, body: changed })).status).toBe(200);

    const stored = await installation(user.uid);
    expect(stored?.['createdAt'].toMillis()).toBe(created);
    expect(stored?.['lastSeenAt'].toDate()).toEqual(clock);
    expect(stored).toMatchObject({ language: 'en', ruleKeys: ['18:30|2|paper'] });
  });

  it('keeps the notice flag in the same zone and resets it when the zone changes', async () => {
    const user = await signInAnonymously();
    const body = registration();
    await call('PUT', '/v1/installation', { user, body });
    await db.collection('installations').doc(user.uid).update({ notPublishedToldFor: '2026-12-31' });

    await call('PUT', '/v1/installation', { user, body: { ...body, language: 'en' } });
    expect((await installation(user.uid))?.['notPublishedToldFor']).toBe('2026-12-31');

    await call('PUT', '/v1/installation', { user, body: { ...body, zone: 'C' } });
    expect((await installation(user.uid))?.['notPublishedToldFor']).toBeNull();
  });

  it('refreshes tokenUpdatedAt only when the push token changes', async () => {
    const user = await signInAnonymously();
    const body = registration();
    await call('PUT', '/v1/installation', { user, body });
    const first = (await installation(user.uid))?.['tokenUpdatedAt'].toMillis();

    clock = new Date(clock.getTime() + 60_000);
    await call('PUT', '/v1/installation', { user, body });
    expect((await installation(user.uid))?.['tokenUpdatedAt'].toMillis()).toBe(first);

    await call('PUT', '/v1/installation', { user, body: { ...body, fcmToken: `new-${randomUUID()}`.padEnd(40, 'y') } });
    expect((await installation(user.uid))?.['tokenUpdatedAt'].toMillis()).toBeGreaterThan(first);
  });

  it('removes another installation that holds the same push token, so the phone gets no duplicates', async () => {
    const oldUser = await signInAnonymously();
    const newUser = await signInAnonymously();
    const body = registration();
    await call('PUT', '/v1/installation', { user: oldUser, body });

    await call('PUT', '/v1/installation', { user: newUser, body });

    expect(await installation(oldUser.uid)).toBeUndefined();
    expect(await installation(newUser.uid)).toBeDefined();
    await expect(getAuth().getUser(oldUser.uid)).rejects.toMatchObject({ code: 'auth/user-not-found' });
  });

  it('never touches another user’s installation', async () => {
    const [a, b] = [await signInAnonymously(), await signInAnonymously()];
    await call('PUT', '/v1/installation', { user: a, body: registration({ zone: 'A' }) });
    await call('PUT', '/v1/installation', { user: b, body: registration({ zone: 'D' }) });
    expect((await installation(a.uid))?.['zone']).toBe('A');
    expect((await installation(b.uid))?.['zone']).toBe('D');
  });

  it.each([
    ['unknown provider', { providerId: 'zurich' }],
    ['zone with path characters', { zone: '../../users' }],
    ['no waste types', { wasteTypes: [] }],
    ['rule for an unselected type', { rules: [{ wasteType: 'green', offsetDays: 1, time: '19:00' }] }],
    ['unknown field', { admin: true }],
  ])('rejects %s with 400 and stores nothing', async (_name, patch) => {
    const user = await signInAnonymously();
    const response = await call('PUT', '/v1/installation', { user, body: registration(patch) });
    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ error: 'invalid_input' });
    expect(await installation(user.uid)).toBeUndefined();
  });

  it('rejects a zone that the data job has not stored, and stores nothing', async () => {
    const user = await signInAnonymously();
    const response = await call('PUT', '/v1/installation', { user, body: registration({ zone: 'Z9' }) });
    expect(response).toMatchObject({
      status: 400,
      body: { error: 'invalid_input', issues: [{ path: 'zone', message: 'unknown zone' }] },
    });
    expect(await installation(user.uid)).toBeUndefined();
  });

  it('rejects a body that is not an object, and does not echo submitted values', async () => {
    const user = await signInAnonymously();
    for (const body of [undefined, null, 'text', 42, []]) {
      expect((await call('PUT', '/v1/installation', { user, body })).status).toBe(400);
    }
    const secret = 'SECRET-VALUE-THAT-MUST-NOT-COME-BACK';
    const response = await call('PUT', '/v1/installation', { user, body: registration({ fcmToken: `${secret}/` }) });
    expect(JSON.stringify(response.body)).not.toContain('SECRET');
  });
});

describe('DELETE /v1/installation', () => {
  it('removes the installation, the counters and the Auth user', async () => {
    const user = await signInAnonymously();
    await call('PUT', '/v1/installation', { user, body: registration() });

    expect((await call('DELETE', '/v1/installation', { user })).status).toBe(204);

    expect(await installation(user.uid)).toBeUndefined();
    expect((await db.collection('rateLimits').doc(`${user.uid}_write`).get()).exists).toBe(false);
    await expect(getAuth().getUser(user.uid)).rejects.toMatchObject({ code: 'auth/user-not-found' });
  });

  it('rejects the old token afterwards, so a deleted installation cannot be re-created', async () => {
    const user = await signInAnonymously();
    await call('PUT', '/v1/installation', { user, body: registration() });
    await call('DELETE', '/v1/installation', { user });

    expect((await call('PUT', '/v1/installation', { user, body: registration() })).status).toBe(401);
    expect(await installation(user.uid)).toBeUndefined();
  });

  it('succeeds when there is nothing to delete', async () => {
    const user = await signInAnonymously();
    expect((await call('DELETE', '/v1/installation', { user })).status).toBe(204);
  });

  it('cannot delete another user’s data', async () => {
    const [a, b] = [await signInAnonymously(), await signInAnonymously()];
    await call('PUT', '/v1/installation', { user: a, body: registration() });
    await call('DELETE', '/v1/installation', { user: b });
    expect(await installation(a.uid)).toBeDefined();
  });
});

describe('GET /v1/zones/{providerId}/{zone}', () => {
  const zone = {
    providerId: 'basel',
    zone: 'T1',
    coverageUntil: '2026-12-31',
    pickups: [
      { date: '2026-12-31', type: 'household', source: 'open-data' },
      { date: '2026-12-16', type: 'paper', source: 'open-data' },
    ],
  };

  it('returns the zone with the waste types it collects', async () => {
    await db
      .collection('zones')
      .doc('basel_T1')
      .set({ ...zone, sourceUpdatedAt: new Date() });
    const user = await signInAnonymously();
    const response = await call('GET', '/v1/zones/basel/T1', { user });
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ...zone, wasteTypes: ['household', 'paper'] });
  });

  it('returns 404 for unknown zones, providers and malformed paths', async () => {
    const user = await signInAnonymously();
    for (const path of [
      '/v1/zones/basel/NOPE',
      '/v1/zones/zurich/B',
      '/v1/zones/basel/b',
      '/v1/zones/basel/B/extra',
      '/v1/zones/basel/..',
    ]) {
      expect((await call('GET', path, { user })).status, path).toBe(404);
    }
  });

  it('answers 500 without details when the stored zone is corrupt', async () => {
    await db
      .collection('zones')
      .doc('basel_T2')
      .set({ ...zone, zone: 'T2', coverageUntil: '2026-02-30' });
    const user = await signInAnonymously();
    const response = await call('GET', '/v1/zones/basel/T2', { user });
    expect(response).toEqual({ status: 500, body: { error: 'internal' } });
  });
});

describe('routing', () => {
  it('answers 404 for unknown paths and 405 for wrong methods', async () => {
    const user = await signInAnonymously();
    expect((await call('GET', '/v1/nothing', { user })).status).toBe(404);
    expect((await call('GET', '/', { user })).status).toBe(404);
    const wrongMethod = await call('POST', '/v1/installation', { user });
    expect(wrongMethod.status).toBe(405);
    expect(wrongMethod.headers).toEqual({ Allow: 'PUT, DELETE' });
    expect((await call('POST', '/v1/health', {})).status).toBe(405);
  });
});

describe('rate limits', () => {
  it('limits writes per installation and recovers after the window', async () => {
    const user = await signInAnonymously();
    const body = registration();
    clock = new Date('2026-12-14T12:00:00Z');
    for (let index = 0; index < 30; index++) {
      expect((await call('PUT', '/v1/installation', { user, body })).status, `request ${index + 1}`).toBe(200);
    }
    const limited = await call('PUT', '/v1/installation', { user, body });
    expect(limited.status).toBe(429);
    expect(limited.body).toEqual({ error: 'rate_limited' });
    expect(limited.headers?.['Retry-After']).toBe('3600');

    clock = new Date(clock.getTime() + 30 * 60_000);
    expect((await call('PUT', '/v1/installation', { user, body })).headers?.['Retry-After']).toBe('1800');

    clock = new Date(clock.getTime() + 31 * 60_000);
    expect((await call('PUT', '/v1/installation', { user, body })).status).toBe(200);
  });

  it('does not let one installation use up another’s allowance', async () => {
    const [a, b] = [await signInAnonymously(), await signInAnonymously()];
    clock = new Date('2026-12-14T15:00:00Z');
    const body = registration();
    for (let index = 0; index < 30; index++) await call('PUT', '/v1/installation', { user: a, body });
    expect((await call('PUT', '/v1/installation', { user: a, body })).status).toBe(429);
    expect((await call('PUT', '/v1/installation', { user: b, body: registration() })).status).toBe(200);
  });

  it('counts requests that fail validation, so invalid input cannot be hammered', async () => {
    const user = await signInAnonymously();
    clock = new Date('2026-12-14T18:00:00Z');
    for (let index = 0; index < 30; index++) {
      expect((await call('PUT', '/v1/installation', { user, body: {} })).status).toBe(400);
    }
    expect((await call('PUT', '/v1/installation', { user, body: {} })).status).toBe(429);
  });

  it('limits reads separately from writes', async () => {
    const user = await signInAnonymously();
    clock = new Date('2026-12-14T20:00:00Z');
    for (let index = 0; index < 120; index++) await call('GET', '/v1/zones/basel/B', { user });
    expect((await call('GET', '/v1/zones/basel/B', { user })).status).toBe(429);
    expect((await call('PUT', '/v1/installation', { user, body: registration() })).status).toBe(200);
  });
});
