import type { LocalDate } from './local-date.js';

const MINUTE = 60_000;

/** A Swiss wall-clock minute: what a clock on a wall in Switzerland shows. */
export interface WallClock {
  date: LocalDate;
  /** `HH:MM`, 24 hours. */
  time: string;
}

/** Last Sunday of a month (monthIndex 0-11) at the given UTC hour, in epoch milliseconds. */
function lastSundayUtc(year: number, monthIndex: number, hourUtc: number): number {
  const lastDay = new Date(Date.UTC(year, monthIndex + 1, 0, hourUtc));
  return lastDay.getTime() - lastDay.getUTCDay() * 86_400_000;
}

/** EU daylight-saving rule: summer time runs from the last Sunday of March to the last Sunday of October, 01:00 UTC. */
export function dstTransitions(year: number): { start: number; end: number } {
  return { start: lastSundayUtc(year, 2, 1), end: lastSundayUtc(year, 9, 1) };
}

/** Minutes east of UTC in Switzerland at an instant: 60 in winter (CET), 120 in summer (CEST). */
export function swissOffsetMinutes(instantMs: number): 60 | 120 {
  const { start, end } = dstTransitions(new Date(instantMs).getUTCFullYear());
  return instantMs >= start && instantMs < end ? 120 : 60;
}

/** The wall-clock date and time in Switzerland at an instant (seconds are dropped). */
export function swissWallClock(instantMs: number): WallClock {
  const iso = new Date(instantMs + swissOffsetMinutes(instantMs) * MINUTE).toISOString();
  return { date: iso.slice(0, 10) as LocalDate, time: iso.slice(11, 16) };
}

/**
 * The wall-clock minutes whose reminders are due at this instant (docs/adr/0007-reminder-dispatch.md):
 * - normally exactly the current minute;
 * - on the spring-forward day the clock jumps from 01:59 to 03:00, so at 03:00 the skipped
 *   minutes 02:00 to 02:59 are due as well (reminders set for the missing hour arrive at 03:00);
 * - on the fall-back day 02:00 to 02:59 occurs twice; only the first occurrence counts.
 */
export function wallClockMinutesDue(instantMs: number): WallClock[] {
  const minute = Math.floor(instantMs / MINUTE) * MINUTE;
  const { start, end } = dstTransitions(new Date(minute).getUTCFullYear());

  if (minute >= end && minute < end + 60 * MINUTE) return [];

  const current = swissWallClock(minute);
  if (minute === start) {
    const skipped: WallClock[] = [];
    for (let offset = 0; offset < 60; offset++) {
      skipped.push({ date: current.date, time: `02:${String(offset).padStart(2, '0')}` });
    }
    return [current, ...skipped];
  }
  return [current];
}

/**
 * The instant at which the Swiss wall clock shows `date` at `time`. For the repeated hour in autumn
 * the first occurrence is returned; for the skipped hour in spring, the moment of the switch.
 */
export function swissInstantAt(date: LocalDate, time: string): number {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  const [hours, minutes] = time.split(':').map(Number) as [number, number];
  const wallAsUtc = Date.UTC(year, month - 1, day, hours, minutes);
  for (const offset of [120, 60] as const) {
    const candidate = wallAsUtc - offset * MINUTE;
    if (swissOffsetMinutes(candidate) === offset) return candidate;
  }
  return dstTransitions(year).start;
}
