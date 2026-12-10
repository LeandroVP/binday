import { describe, expect, it } from 'vitest';
import { healthReport } from './health.js';

describe('healthReport', () => {
  it('reports ok, the Zurich region and the deployed version', () => {
    expect(healthReport('0.0.0')).toEqual({ status: 'ok', region: 'europe-west6', version: '0.0.0' });
  });
});
