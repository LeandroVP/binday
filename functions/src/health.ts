import { BACKEND_REGION } from '@binday/shared';

export interface HealthReport {
  status: 'ok';
  region: string;
  version: string;
}

/** Body of GET /v1/health. Coverage and last dispatcher run are added with #32. */
export function healthReport(version: string): HealthReport {
  return { status: 'ok', region: BACKEND_REGION, version };
}
