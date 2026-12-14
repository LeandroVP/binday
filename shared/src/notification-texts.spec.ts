import { describe, expect, it } from 'vitest';
import { LANGUAGES } from './api.js';
import { parseLocalDate } from './local-date.js';
import { WASTE_TYPE_NAMES, formatPickupDate, renderReminder } from './notification-texts.js';
import { WASTE_TYPES } from './waste-types.js';

const date = parseLocalDate;

describe('formatPickupDate', () => {
  it('formats English and German dates with weekday', () => {
    expect(formatPickupDate(date('2026-12-16'), 'en')).toBe('Wed 16 Dec');
    expect(formatPickupDate(date('2026-12-16'), 'de')).toBe('Mi., 16. Dez.');
    expect(formatPickupDate(date('2027-03-01'), 'de')).toBe('Mo., 1. März');
    expect(formatPickupDate(date('2028-02-29'), 'en')).toBe('Tue 29 Feb');
  });
});

describe('renderReminder', () => {
  it('renders the examples of the design system', () => {
    const group = { offsetDays: 1, pickupDate: date('2026-12-16'), types: ['paper'] as const };
    expect(renderReminder([group], 'en')).toEqual({
      title: 'Paper & carton tomorrow',
      body: 'Collection on Wed 16 Dec',
    });
    expect(renderReminder([group], 'de')).toEqual({ title: 'Papier & Karton morgen', body: 'Abfuhr am Mi., 16. Dez.' });
  });

  it('uses every relative phrase of the design system', () => {
    const phrases = (language: 'en' | 'de') =>
      [0, 1, 2, 7].map(
        (offsetDays) =>
          renderReminder([{ offsetDays, pickupDate: date('2026-12-16'), types: ['paper'] }], language).title,
      );
    expect(phrases('en')).toEqual([
      'Paper & carton today',
      'Paper & carton tomorrow',
      'Paper & carton in 2 days',
      'Paper & carton in one week',
    ]);
    expect(phrases('de')).toEqual([
      'Papier & Karton heute',
      'Papier & Karton morgen',
      'Papier & Karton in 2 Tagen',
      'Papier & Karton in einer Woche',
    ]);
  });

  it('merges several types of one day, in display order, whatever the input order', () => {
    const group = { offsetDays: 1, pickupDate: date('2026-12-16'), types: ['metal', 'household', 'paper'] as const };
    expect(renderReminder([group], 'en').title).toBe('Household waste, Paper & carton and Metal tomorrow');
    expect(renderReminder([{ ...group, types: ['paper', 'household'] }], 'de').title).toBe(
      'Kehricht und Papier & Karton morgen',
    );
  });

  it('joins groups for different days, soonest first, with each date once', () => {
    const result = renderReminder(
      [
        { offsetDays: 7, pickupDate: date('2026-12-23'), types: ['bulky'] },
        { offsetDays: 1, pickupDate: date('2026-12-17'), types: ['household'] },
        { offsetDays: 0, pickupDate: date('2026-12-17'), types: ['green'] },
      ],
      'en',
    );
    expect(result.title).toBe('Household waste tomorrow · Green waste today · Bulky waste in one week');
    expect(result.body).toBe('Collection on Thu 17 Dec · Wed 23 Dec');
  });

  it('has a name for every waste type in every language', () => {
    for (const language of LANGUAGES) {
      for (const type of WASTE_TYPES) expect(WASTE_TYPE_NAMES[language][type].length).toBeGreaterThan(0);
    }
  });

  it('never mentions an address (the backend does not know it)', () => {
    const text = JSON.stringify(
      renderReminder([{ offsetDays: 1, pickupDate: date('2026-12-16'), types: ['paper'] }], 'en'),
    );
    expect(text).not.toMatch(/strasse|street|[0-9]{4} /i);
  });
});
