import { HttpClient, provideHttpClient } from '@angular/common/http';
import { type EnvironmentProviders, Injectable, type Provider, inject, isDevMode } from '@angular/core';
import { LANGUAGES } from '@binday/shared';
import type { TranslocoLoader, Translation } from '@jsverse/transloco';
import { provideTransloco } from '@jsverse/transloco';
import type { Observable } from 'rxjs';

import { FALLBACK_LANGUAGE } from './detect-language';

/** Loads `assets/i18n/<language>.json`; the files are part of the app, so this works offline. */
@Injectable({ providedIn: 'root' })
export class TranslocoHttpLoader implements TranslocoLoader {
  private readonly http = inject(HttpClient);

  getTranslation(language: string): Observable<Translation> {
    return this.http.get<Translation>(`assets/i18n/${language}.json`);
  }
}

export function provideTranslations(): (Provider | EnvironmentProviders)[] {
  return [
    provideHttpClient(),
    provideTransloco({
      config: {
        availableLangs: [...LANGUAGES],
        defaultLang: FALLBACK_LANGUAGE,
        fallbackLang: FALLBACK_LANGUAGE,
        reRenderOnLangChange: true,
        prodMode: !isDevMode(),
        missingHandler: { useFallbackTranslation: true },
      },
      loader: TranslocoHttpLoader,
    }),
  ];
}
