import { describe, expect, it } from 'vitest';
import { MAX_RULES_PER_TYPE, installationInputSchema, zoneDocumentId, zoneDocumentSchema } from './api.js';

const valid = () => ({
  fcmToken: 'f'.repeat(30) + ':APA91b-token_value',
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
});

const issues = (input: unknown) => {
  const result = installationInputSchema.safeParse(input);
  return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
};

describe('installation input', () => {
  it('accepts a valid registration', () => {
    expect(installationInputSchema.safeParse(valid()).success).toBe(true);
  });

  it('accepts a type without reminders', () => {
    expect(installationInputSchema.safeParse({ ...valid(), rules: [] }).success).toBe(true);
  });

  it('rejects unknown fields (no mass assignment)', () => {
    expect(installationInputSchema.safeParse({ ...valid(), isAdmin: true }).success).toBe(false);
  });

  it.each([
    ['empty token', { fcmToken: '' }],
    ['short token', { fcmToken: 'abc' }],
    ['token with spaces', { fcmToken: 'a'.repeat(30) + ' b' }],
    ['token with slash', { fcmToken: 'a'.repeat(30) + '/b' }],
    ['huge token', { fcmToken: 'a'.repeat(5000) }],
    ['unknown provider', { providerId: 'zurich' }],
    ['lower-case zone', { zone: 'b' }],
    ['zone with path characters', { zone: '../x' }],
    ['empty zone', { zone: '' }],
    ['no waste types', { wasteTypes: [] }],
    ['unknown waste type', { wasteTypes: ['plastic'] }],
    ['unknown language', { language: 'fr' }],
    ['bad app version', { appVersion: '1.0 beta' }],
    ['missing field', { zone: undefined }],
  ])('rejects %s', (_name, patch) => {
    expect(installationInputSchema.safeParse({ ...valid(), ...patch }).success).toBe(false);
  });

  it('rejects duplicate waste types', () => {
    expect(issues({ ...valid(), wasteTypes: ['paper', 'paper'] })).toContain('wasteTypes: duplicate waste type');
  });

  it('rejects rules for a waste type that is not selected', () => {
    const input = { ...valid(), rules: [{ wasteType: 'green', offsetDays: 1, time: '19:00' }] };
    expect(issues(input)).toContain('rules.0.wasteType: waste type not selected');
  });

  it('rejects duplicate rules', () => {
    const rule = { wasteType: 'paper', offsetDays: 1, time: '19:00' };
    expect(issues({ ...valid(), rules: [rule, rule] })).toContain('rules.1: duplicate rule');
  });

  it('allows exactly the maximum number of rules per type and rejects one more', () => {
    const times = (count: number) =>
      Array.from({ length: count }, (_value, index) => ({
        wasteType: 'paper',
        offsetDays: 1,
        time: `${String(8 + index).padStart(2, '0')}:00`,
      }));
    expect(installationInputSchema.safeParse({ ...valid(), rules: times(MAX_RULES_PER_TYPE) }).success).toBe(true);
    expect(
      issues({ ...valid(), rules: times(MAX_RULES_PER_TYPE + 1) }).some((message) => message.includes('more than')),
    ).toBe(true);
  });

  it('does not echo submitted values in its issues (safe to return to clients)', () => {
    const secret = 'SECRET-TOKEN-VALUE-SECRET-TOKEN/';
    expect(JSON.stringify(issues({ ...valid(), fcmToken: secret }))).not.toContain('SECRET');
  });
});

describe('zone document', () => {
  const doc = {
    providerId: 'basel',
    zone: 'B',
    coverageUntil: '2026-12-31',
    pickups: [{ date: '2026-12-16', type: 'paper', source: 'open-data' }],
  };

  it('accepts what the daily job stores and ignores extra fields', () => {
    expect(zoneDocumentSchema.safeParse({ ...doc, sourceUpdatedAt: 'x' }).success).toBe(true);
  });

  it('rejects impossible dates', () => {
    expect(zoneDocumentSchema.safeParse({ ...doc, coverageUntil: '2026-02-30' }).success).toBe(false);
    expect(
      zoneDocumentSchema.safeParse({ ...doc, pickups: [{ date: '16.12.2026', type: 'paper', source: 'open-data' }] })
        .success,
    ).toBe(false);
  });

  it('builds document ids from provider and zone', () => {
    expect(zoneDocumentId('basel', 'GUF')).toBe('basel_GUF');
  });
});
