import type { LocalDate } from '@binday/shared';

const ZURICH_DATE = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Zurich',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** The calendar date in Switzerland at the given instant (`en-CA` formats as YYYY-MM-DD). */
export function swissToday(now: Date): LocalDate {
  return ZURICH_DATE.format(now) as LocalDate;
}
