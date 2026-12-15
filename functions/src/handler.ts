import type { Firestore } from 'firebase-admin/firestore';
import { PROVIDER_IDS, installationInputSchema, zoneDocumentId, zoneKeySchema } from '@binday/shared';
import { logger } from 'firebase-functions/logger';
import { type Verifiers, authenticate } from './auth.js';
import { type ApiRequest, type ApiResponse, HttpError, json, noContent } from './http.js';
import { healthReport } from './health.js';
import { type DeleteAuthUser, deleteInstallation, putInstallation } from './installations.js';
import { consumeRateLimit } from './rate-limit.js';
import { getZone } from './zones.js';

export interface HandlerDeps extends Verifiers {
  db: Firestore;
  deleteAuthUser: DeleteAuthUser;
  now(): Date;
  version: string;
}

const ZONE_PATH = /^\/v1\/zones\/([a-z]+)\/([A-Za-z0-9]+)$/;

/**
 * The binday API (docs/adr/0008-api-and-security.md). Every route except the health check
 * requires App Check and an anonymous-user ID token, and is rate limited per installation.
 * Order matters: authenticate, then rate-limit, then validate, then act.
 */
export async function handleRequest(request: ApiRequest, deps: HandlerDeps): Promise<ApiResponse> {
  try {
    return await route(request, deps);
  } catch (error) {
    if (error instanceof HttpError) return json(error.status, { error: error.code, ...error.extra }, error.headers);
    logger.error('Unexpected API error', { name: (error as Error).name, message: (error as Error).message });
    return json(500, { error: 'internal' });
  }
}

async function route(request: ApiRequest, deps: HandlerDeps): Promise<ApiResponse> {
  const { method, path } = request;

  if (path === '/v1/health') {
    if (method !== 'GET') throw methodNotAllowed('GET');
    return json(200, healthReport(deps.version));
  }

  if (path === '/v1/installation') {
    if (method !== 'PUT' && method !== 'DELETE') throw methodNotAllowed('PUT, DELETE');
    const uid = await authenticate(request.headers, deps);
    await consumeRateLimit(deps.db, uid, 'write', deps.now());

    if (method === 'DELETE') {
      await deleteInstallation(deps.db, uid, deps.deleteAuthUser);
      return noContent();
    }
    const parsed = installationInputSchema.safeParse(request.body);
    if (!parsed.success) {
      const issues = parsed.error.issues
        .slice(0, 10)
        .map((issue) => ({ path: issue.path.join('.'), message: issue.message }));
      throw new HttpError(400, 'invalid_input', { issues });
    }
    const zone = await deps.db.collection('zones').doc(zoneDocumentId(parsed.data.providerId, parsed.data.zone)).get();
    if (!zone.exists) {
      throw new HttpError(400, 'invalid_input', { issues: [{ path: 'zone', message: 'unknown zone' }] });
    }
    await putInstallation(deps.db, uid, parsed.data, deps.now(), deps.deleteAuthUser);
    return json(200, { status: 'ok' });
  }

  const zoneMatch = ZONE_PATH.exec(path);
  if (zoneMatch) {
    if (method !== 'GET') throw methodNotAllowed('GET');
    const uid = await authenticate(request.headers, deps);
    await consumeRateLimit(deps.db, uid, 'read', deps.now());

    const providerId = (PROVIDER_IDS as readonly string[]).find((id) => id === zoneMatch[1]);
    const zone = zoneKeySchema.safeParse(zoneMatch[2]);
    if (!providerId || !zone.success) throw new HttpError(404, 'not_found');
    const result = await getZone(deps.db, providerId, zone.data);
    if (!result) throw new HttpError(404, 'not_found');
    return json(200, result);
  }

  throw new HttpError(404, 'not_found');
}

function methodNotAllowed(allow: string): HttpError {
  return new HttpError(405, 'method_not_allowed', {}, { Allow: allow });
}
