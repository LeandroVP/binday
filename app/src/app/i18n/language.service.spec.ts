import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { vi } from 'vitest';

import { KEY_VALUE_STORE, type KeyValueStore } from './key-value-store';
import { LANGUAGE_STORAGE_KEY, LanguageService } from './language.service';
import { translocoTesting } from './testing';

function memoryStore(initial: Record<string, string> = {}): KeyValueStore & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    get: (key) => Promise.resolve(data[key] ?? null),
    set: (key, value) => {
      data[key] = value;
      return Promise.resolve();
    },
  };
}

function setup(options: { store?: KeyValueStore; phoneLanguages?: string[] } = {}) {
  vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(options.phoneLanguages ?? ['en-US']);
  const store = options.store ?? memoryStore();
  TestBed.configureTestingModule({
    imports: [translocoTesting()],
    providers: [{ provide: KEY_VALUE_STORE, useValue: store }],
  });
  return { service: TestBed.inject(LanguageService), transloco: TestBed.inject(TranslocoService), store };
}

afterEach(() => {
  vi.restoreAllMocks();
  document.documentElement.lang = '';
});

describe('LanguageService', () => {
  it('uses German on a German phone and English otherwise (US-8 AC1)', async () => {
    const german = setup({ phoneLanguages: ['de-CH', 'en'] });
    await german.service.init();
    expect(german.service.language()).toBe('de');
    expect(german.transloco.getActiveLang()).toBe('de');

    TestBed.resetTestingModule();
    const french = setup({ phoneLanguages: ['fr-CH'] });
    await french.service.init();
    expect(french.service.language()).toBe('en');
  });

  it('prefers the stored choice over the phone language', async () => {
    const { service } = setup({ store: memoryStore({ [LANGUAGE_STORAGE_KEY]: 'en' }), phoneLanguages: ['de-CH'] });
    await service.init();
    expect(service.language()).toBe('en');
  });

  it('ignores an invalid stored value', async () => {
    const { service } = setup({ store: memoryStore({ [LANGUAGE_STORAGE_KEY]: 'klingon' }), phoneLanguages: ['de'] });
    await service.init();
    expect(service.language()).toBe('de');
  });

  it('still starts when the storage cannot be read', async () => {
    const broken: KeyValueStore = {
      get: () => Promise.reject(new Error('storage unavailable')),
      set: () => Promise.resolve(),
    };
    const { service } = setup({ store: broken, phoneLanguages: ['de'] });
    await expect(service.init()).resolves.toBeUndefined();
    expect(service.language()).toBe('de');
  });

  it('switches the whole app immediately and remembers the choice (US-8 AC2)', async () => {
    const { service, transloco, store } = setup();
    await service.init();
    expect(transloco.translate('home.title')).toBe('binday');
    expect(transloco.translate('language.label')).toBe('Language');

    await service.set('de');

    expect(service.language()).toBe('de');
    expect(transloco.getActiveLang()).toBe('de');
    expect(transloco.translate('language.label')).toBe('Sprache');
    expect(document.documentElement.lang).toBe('de');
    expect((store as ReturnType<typeof memoryStore>).data[LANGUAGE_STORAGE_KEY]).toBe('de');
  });

  it('keeps the new language after a restart', async () => {
    const store = memoryStore();
    await setup({ store, phoneLanguages: ['en'] }).service.set('de');

    TestBed.resetTestingModule();
    const restarted = setup({ store, phoneLanguages: ['en'] });
    await restarted.service.init();
    expect(restarted.service.language()).toBe('de');
  });
});
