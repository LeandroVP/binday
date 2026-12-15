import { LANGUAGES, type Language } from '@binday/shared';

export const FALLBACK_LANGUAGE: Language = 'en';

export function isLanguage(value: unknown): value is Language {
  return typeof value === 'string' && (LANGUAGES as readonly string[]).includes(value);
}

/**
 * US-8 AC1: German if the phone is set to German (de, de-CH, de-DE, ...), otherwise English.
 * `languages` is the phone's preference list, most preferred first (`navigator.languages`).
 */
export function detectLanguage(languages: readonly string[] | undefined): Language {
  const preferred = languages?.find((tag) => tag.trim() !== '');
  // The primary language subtag must be exactly "de"; a prefix match would also accept tags such as "den" or "dev".
  const primary = preferred?.trim().toLowerCase().split(/[-_]/)[0];
  return primary === 'de' ? 'de' : FALLBACK_LANGUAGE;
}
