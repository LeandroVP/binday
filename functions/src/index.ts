import { BACKEND_REGION } from '@binday/shared';
import { setGlobalOptions } from 'firebase-functions/v2';
import { onRequest } from 'firebase-functions/v2/https';
import { healthReport } from './health.js';

// Hard limits are the first layer of cost protection (docs/adr/0010-cost-protection.md).
setGlobalOptions({ region: BACKEND_REGION, maxInstances: 2, timeoutSeconds: 30, memory: '256MiB' });

const VERSION = process.env['K_REVISION'] ?? 'local';

/**
 * binday HTTPS API (docs/adr/0008-api-and-security.md).
 * Only the unauthenticated health endpoint exists so far; installation and zone
 * endpoints with App Check and ID-token verification follow in #28.
 */
export const api = onRequest((request, response) => {
  if (request.method === 'GET' && request.path === '/v1/health') {
    response.status(200).json(healthReport(VERSION));
    return;
  }
  response.status(404).json({ error: 'not_found' });
});
