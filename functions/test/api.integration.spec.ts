import { beforeAll, describe, expect, it } from 'vitest';

// Runs inside `firebase emulators:exec` (npm run test:emulators at the repository root).
const host = process.env['FUNCTIONS_EMULATOR_HOST'] ?? '127.0.0.1:5001';
const base = `http://${host}/demo-binday/europe-west6/api`;

describe('api (emulator)', () => {
  // The emulator starts the function's worker on the first request (cold start),
  // which can take several seconds; do it once before the assertions.
  beforeAll(async () => {
    await fetch(`${base}/v1/health`);
  }, 30_000);

  it('answers the health check', async () => {
    const response = await fetch(`${base}/v1/health`);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ status: 'ok', region: 'europe-west6' });
  });

  it('rejects unauthenticated writes and reads with 401', async () => {
    const put = await fetch(`${base}/v1/installation`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    });
    expect(put.status).toBe(401);
    expect(await put.json()).toEqual({ error: 'unauthorized' });
    expect((await fetch(`${base}/v1/zones/basel/B`)).status).toBe(401);
  });

  it('answers the CORS preflight of the Android WebView and sends no-store', async () => {
    const preflight = await fetch(`${base}/v1/installation`, {
      method: 'OPTIONS',
      headers: {
        origin: 'https://localhost',
        'access-control-request-method': 'PUT',
        'access-control-request-headers': 'authorization,content-type,x-firebase-appcheck',
      },
    });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get('access-control-allow-origin')).toBe('https://localhost');
    // The Functions emulator reflects every origin, so the allow-list itself cannot be tested here;
    // in production only config.ts ALLOWED_ORIGINS receive CORS headers.
    const health = await fetch(`${base}/v1/health`);
    expect(health.headers.get('cache-control')).toBe('no-store');
  });

  it('returns 404 for unknown paths', async () => {
    const response = await fetch(`${base}/v1/unknown`);
    expect(response.status).toBe(404);
  });
});
