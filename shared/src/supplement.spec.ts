import { describe, expect, it } from 'vitest';
import { type LocalDate } from './local-date.js';
import type { Pickup } from './model.js';
import { mergeSupplement, supplementFileSchema, supplementPickups } from './supplement.js';

const pickup = (date: string, type: Pickup['type'], source: Pickup['source'] = 'open-data'): Pickup => ({
  date: date as LocalDate,
  type,
  source,
});

const file = () => ({
  providerId: 'basel',
  year: 2027,
  source: 'https://www.bs.ch/example-calendar-2027.pdf',
  zones: {
    B: [
      { date: '2027-01-05', type: 'household' },
      { date: '2027-01-13', type: 'paper' },
    ],
  },
});

describe('supplement file', () => {
  it('accepts a valid file', () => {
    expect(supplementFileSchema.safeParse(file()).success).toBe(true);
  });

  it.each([
    ['dates outside the year', { zones: { B: [{ date: '2026-12-31', type: 'household' }] } }],
    ['impossible dates', { zones: { B: [{ date: '2027-02-30', type: 'household' }] } }],
    ['unknown waste types', { zones: { B: [{ date: '2027-01-05', type: 'plastic' }] } }],
    [
      'duplicates',
      {
        zones: {
          B: [
            { date: '2027-01-05', type: 'household' },
            { date: '2027-01-05', type: 'household' },
          ],
        },
      },
    ],
    ['no zones', { zones: {} }],
    ['bad zone keys', { zones: { 'b/../x': [] } }],
    ['unknown provider', { providerId: 'zurich' }],
    ['missing source', { source: undefined }],
    ['source that is not a URL', { source: 'the pdf' }],
    ['extra fields', { note: 'x' }],
  ])('rejects %s', (_name, patch) => {
    expect(supplementFileSchema.safeParse({ ...file(), ...patch }).success).toBe(false);
  });

  it('marks pickups as supplement data', () => {
    const parsed = supplementFileSchema.parse(file());
    expect(supplementPickups(parsed).get('B')).toEqual([
      { date: '2027-01-05', type: 'household', source: 'supplement' },
      { date: '2027-01-13', type: 'paper', source: 'supplement' },
    ]);
  });
});

describe('mergeSupplement', () => {
  const open = [pickup('2026-12-16', 'paper'), pickup('2026-12-31', 'household')];

  it('uses the supplement only after the last open-data date', () => {
    const supplement = [pickup('2027-01-05', 'household', 'supplement'), pickup('2027-01-13', 'paper', 'supplement')];
    const merged = mergeSupplement(open, supplement);
    expect(merged.pickups.map((p) => `${p.date} ${p.source}`)).toEqual([
      '2026-12-16 open-data',
      '2026-12-31 open-data',
      '2027-01-05 supplement',
      '2027-01-13 supplement',
    ]);
    expect(merged).toMatchObject({ supplementUsed: 2, supplementDropped: 0 });
  });

  it('lets the official data win when it already covers the supplement dates', () => {
    const supplement = [
      pickup('2026-12-31', 'household', 'supplement'),
      pickup('2027-01-04', 'household', 'supplement'),
    ];
    const merged = mergeSupplement([...open, pickup('2027-01-04', 'household')], supplement);
    expect(merged.pickups.some((p) => p.source === 'supplement')).toBe(false);
    expect(merged).toMatchObject({ supplementUsed: 0, supplementDropped: 2 });
  });

  it('uses the whole supplement when the open data has no dates', () => {
    const supplement = [pickup('2027-01-05', 'household', 'supplement')];
    expect(mergeSupplement([], supplement).pickups).toHaveLength(1);
  });

  it('sorts by date, then in waste-type display order', () => {
    const merged = mergeSupplement(
      [],
      [
        pickup('2027-01-05', 'metal', 'supplement'),
        pickup('2027-01-05', 'household', 'supplement'),
        pickup('2027-01-02', 'paper', 'supplement'),
      ],
    );
    expect(merged.pickups.map((p) => `${p.date} ${p.type}`)).toEqual([
      '2027-01-02 paper',
      '2027-01-05 household',
      '2027-01-05 metal',
    ]);
  });

  it('does nothing without a supplement', () => {
    expect(mergeSupplement(open, [])).toEqual({ pickups: open, supplementUsed: 0, supplementDropped: 0 });
  });
});
