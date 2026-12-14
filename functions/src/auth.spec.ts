import { describe, expect, it, vi } from 'vitest';
import { type Verifiers, authenticate } from './auth.js';
import { HttpError } from './http.js';

const ID_TOKEN = 'a'.repeat(40);

function verifiers(overrides: Partial<Verifiers> = {}): Verifiers & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    verifyAppCheck: (token) => {
      calls.push(`appcheck:${token}`);
      return Promise.resolve();
    },
    verifyIdToken: (token) => {
      calls.push(`idtoken:${token}`);
      return Promise.resolve('user-1');
    },
    ...overrides,
  };
}

const headers = (overrides: Record<string, string | undefined> = {}) => ({
  'x-firebase-appcheck': 'app-check-token',
  authorization: `Bearer ${ID_TOKEN}`,
  ...overrides,
});

async function statusOf(promise: Promise<unknown>): Promise<number | undefined> {
  try {
    await promise;
    return undefined;
  } catch (error) {
    return error instanceof HttpError ? error.status : -1;
  }
}

describe('authenticate', () => {
  it('returns the user ID when both tokens are valid', async () => {
    const v = verifiers();
    expect(await authenticate(headers(), v)).toBe('user-1');
    expect(v.calls).toEqual(['appcheck:app-check-token', `idtoken:${ID_TOKEN}`]);
  });

  it.each([
    ['no App Check header', { 'x-firebase-appcheck': undefined }],
    ['empty App Check header', { 'x-firebase-appcheck': '' }],
    ['no Authorization header', { authorization: undefined }],
    ['Authorization without Bearer', { authorization: ID_TOKEN }],
    ['Basic authorization', { authorization: `Basic ${ID_TOKEN}` }],
    ['token with spaces', { authorization: `Bearer ${ID_TOKEN} extra` }],
    ['implausibly short token', { authorization: 'Bearer abc' }],
  ])('rejects %s with 401 before calling Firebase', async (_name, patch) => {
    const v = verifiers();
    expect(await statusOf(authenticate(headers(patch), v))).toBe(401);
    expect(v.calls).toEqual([]);
  });

  it('rejects an invalid App Check token without checking the ID token', async () => {
    const v = verifiers({ verifyAppCheck: vi.fn().mockRejectedValue(new Error('invalid')) });
    expect(await statusOf(authenticate(headers(), v))).toBe(401);
    expect(v.calls).toEqual([]);
  });

  it('rejects an invalid ID token', async () => {
    const v = verifiers({ verifyIdToken: vi.fn().mockRejectedValue(new Error('expired')) });
    expect(await statusOf(authenticate(headers(), v))).toBe(401);
  });

  it('gives the same answer for every failure, revealing nothing about the cause', async () => {
    const reasons = [
      verifiers({ verifyAppCheck: () => Promise.reject(new Error('app check: token expired')) }),
      verifiers({ verifyIdToken: () => Promise.reject(new Error('id token: user disabled')) }),
    ];
    const errors: HttpError[] = [];
    for (const v of reasons) {
      await authenticate(headers(), v).catch((error: unknown) => errors.push(error as HttpError));
    }
    expect(errors.map((error) => [error.status, error.code, error.extra, error.message])).toEqual([
      [401, 'unauthorized', {}, 'unauthorized'],
      [401, 'unauthorized', {}, 'unauthorized'],
    ]);
  });
});
