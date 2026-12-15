import { BACKEND_REGION } from '@binday/shared';
import { setGlobalOptions } from 'firebase-functions/v2';
import { onRequest } from 'firebase-functions/v2/https';
import { ALLOWED_ORIGINS } from './config.js';
import { firebaseDeps } from './firebase-deps.js';
import { handleRequest } from './handler.js';

// Hard limits are the first layer of cost protection (docs/adr/0010-cost-protection.md).
setGlobalOptions({ region: BACKEND_REGION, maxInstances: 2, timeoutSeconds: 30, memory: '256MiB' });

const VERSION = process.env['K_REVISION'] ?? 'local';

export { dailyDataJob } from './daily.js';
export { dispatchReminders } from './dispatch.js';

/** binday HTTPS API (docs/adr/0008-api-and-security.md). */
export const api = onRequest({ cors: [...ALLOWED_ORIGINS] }, async (request, response) => {
  const headers: Record<string, string | undefined> = {};
  for (const [name, value] of Object.entries(request.headers)) {
    headers[name.toLowerCase()] = Array.isArray(value) ? value[0] : value;
  }
  const result = await handleRequest(
    { method: request.method, path: request.path, headers, body: request.body },
    firebaseDeps(VERSION),
  );
  response.set('Cache-Control', 'no-store');
  for (const [name, value] of Object.entries(result.headers ?? {})) response.set(name, value);
  if (result.body === undefined) response.status(result.status).end();
  else response.status(result.status).json(result.body);
});
