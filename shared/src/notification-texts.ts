import type { Language } from './api.js';
import { type LocalDate } from './local-date.js';
import type { WasteType } from './waste-types.js';
import { WASTE_TYPES } from './waste-types.js';

/** Waste-type names as shown to the user (docs/02-ux/design-system.md). */
export const WASTE_TYPE_NAMES: Readonly<Record<Language, Readonly<Record<WasteType, string>>>> = {
  en: {
    household: 'Household waste',
    paper: 'Paper & carton',
    green: 'Green waste',
    metal: 'Metal',
    bulky: 'Bulky waste',
    inert: 'Non-combustible waste',
    chipping: 'Chipping service',
  },
  de: {
    household: 'Kehricht',
    paper: 'Papier & Karton',
    green: 'Grüngut',
    metal: 'Metall',
    bulky: 'Sperrgut',
    inert: 'Unbrennbares',
    chipping: 'Häckseldienst',
  },
};

const RELATIVE: Readonly<Record<Language, Readonly<Record<number, string>>>> = {
  en: { 0: 'today', 1: 'tomorrow', 2: 'in 2 days', 7: 'in one week' },
  de: { 0: 'heute', 1: 'morgen', 2: 'in 2 Tagen', 7: 'in einer Woche' },
};

const WEEKDAYS: Readonly<Record<Language, readonly string[]>> = {
  en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  de: ['So.', 'Mo.', 'Di.', 'Mi.', 'Do.', 'Fr.', 'Sa.'],
};

const MONTHS: Readonly<Record<Language, readonly string[]>> = {
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  de: ['Jan.', 'Feb.', 'März', 'Apr.', 'Mai', 'Juni', 'Juli', 'Aug.', 'Sept.', 'Okt.', 'Nov.', 'Dez.'],
};

/** "Wed 16 Dec" / "Mi., 16. Dez." Texts live in tables: no dependence on the platform's locale data. */
export function formatPickupDate(date: LocalDate, language: Language): string {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  const weekday = WEEKDAYS[language][new Date(Date.UTC(year, month - 1, day)).getUTCDay()] as string;
  const monthName = MONTHS[language][month - 1] as string;
  return language === 'de' ? `${weekday}, ${day}. ${monthName}` : `${weekday} ${day} ${monthName}`;
}

function joinNames(names: readonly string[], language: Language): string {
  const and = language === 'de' ? 'und' : 'and'; // a word, because the names themselves contain "&"
  if (names.length <= 2) return names.join(` ${and} `);
  return `${names.slice(0, -1).join(', ')} ${and} ${names.at(-1)}`;
}

/** Reminders that fire at the same minute for one pickup day, sharing one offset. */
export interface ReminderGroup {
  offsetDays: number;
  pickupDate: LocalDate;
  types: readonly WasteType[];
}

export interface RenderedNotification {
  title: string;
  body: string;
}

/**
 * One notification for everything due in the same minute, e.g.
 * "Household waste & paper tomorrow" with "Collection on Wed 16 Dec".
 * Groups are ordered by pickup date; types within a group in display order.
 */
export function renderReminder(groups: readonly ReminderGroup[], language: Language): RenderedNotification {
  const ordered = [...groups].sort((a, b) => (a.pickupDate < b.pickupDate ? -1 : a.pickupDate > b.pickupDate ? 1 : 0));
  const title = ordered
    .map((group) => {
      const names = WASTE_TYPES.filter((type) => group.types.includes(type)).map(
        (type) => WASTE_TYPE_NAMES[language][type],
      );
      const relative = RELATIVE[language][group.offsetDays] ?? '';
      return `${joinNames(names, language)} ${relative}`.trim();
    })
    .join(' · ');
  const dates = [...new Set(ordered.map((group) => formatPickupDate(group.pickupDate, language)))].join(' · ');
  return { title, body: language === 'de' ? `Abfuhr am ${dates}` : `Collection on ${dates}` };
}
