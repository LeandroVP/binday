import { DOCUMENT } from '@angular/common';
import { Injectable, inject, signal } from '@angular/core';
import type { Language } from '@binday/shared';
import { TranslocoService } from '@jsverse/transloco';

import { FALLBACK_LANGUAGE, detectLanguage, isLanguage } from './detect-language';
import { KEY_VALUE_STORE } from './key-value-store';

export const LANGUAGE_STORAGE_KEY = 'binday.language';

/**
 * The app language (US-8): the stored choice if there is one, otherwise German on a German phone and
 * English everywhere else. Changing it switches the whole app immediately and is remembered.
 */
@Injectable({ providedIn: 'root' })
export class LanguageService {
  private readonly transloco = inject(TranslocoService);
  private readonly store = inject(KEY_VALUE_STORE);
  private readonly document = inject(DOCUMENT);

  private readonly current = signal<Language>(FALLBACK_LANGUAGE);
  readonly language = this.current.asReadonly();

  /** Called once before the first screen is shown. */
  async init(): Promise<void> {
    const stored = await this.readStored();
    this.apply(stored ?? detectLanguage(this.document.defaultView?.navigator.languages));
  }

  /** Switches the app language and remembers the choice. */
  async set(language: Language): Promise<void> {
    this.apply(language);
    await this.store.set(LANGUAGE_STORAGE_KEY, language);
  }

  private async readStored(): Promise<Language | undefined> {
    try {
      const value = await this.store.get(LANGUAGE_STORAGE_KEY);
      return isLanguage(value) ? value : undefined;
    } catch {
      return undefined; // unreadable storage must never keep the app from starting
    }
  }

  private apply(language: Language): void {
    this.current.set(language);
    this.transloco.setActiveLang(language);
    this.document.documentElement.lang = language;
  }
}
