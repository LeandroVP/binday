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

  it('returns 404 for unknown paths', async () => {
    const response = await fetch(`${base}/v1/unknown`);
    expect(response.status).toBe(404);
  });
});
