import { detectLanguage, isLanguage } from './detect-language';

describe('detectLanguage', () => {
  it('chooses German for every German locale', () => {
    for (const tag of ['de', 'de-CH', 'de-DE', 'de-AT', 'DE-ch', 'de_CH']) expect(detectLanguage([tag])).toBe('de');
  });

  it('chooses English for everything else', () => {
    for (const tag of ['en', 'en-GB', 'fr-CH', 'it', 'es-ES', 'deu', 'den', 'dev-IN', 'xx'])
      expect(detectLanguage([tag])).toBe('en');
  });

  it('uses the most preferred language of the phone, not the first German one', () => {
    expect(detectLanguage(['en-GB', 'de-CH'])).toBe('en');
    expect(detectLanguage(['de-CH', 'en-GB'])).toBe('de');
  });

  it('falls back to English without information', () => {
    expect(detectLanguage(undefined)).toBe('en');
    expect(detectLanguage([])).toBe('en');
    expect(detectLanguage(['', '  '])).toBe('en');
  });
});

describe('isLanguage', () => {
  it('accepts only the supported languages', () => {
    expect(isLanguage('de')).toBe(true);
    expect(isLanguage('en')).toBe(true);
    for (const value of ['fr', '', 'DE', null, undefined, 1]) expect(isLanguage(value)).toBe(false);
  });
});
