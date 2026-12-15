import type { ComponentFixture } from '@angular/core/testing';
import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';

import { KEY_VALUE_STORE } from '../i18n/key-value-store';
import { LanguageService } from '../i18n/language.service';
import { translocoTesting } from '../i18n/testing';

import { HomePage } from './home.page';

describe('HomePage', () => {
  let fixture: ComponentFixture<HomePage>;
  const text = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${testId}"]`)?.textContent?.trim();

  /** The pipe re-renders after the language stream emits: let Angular settle, then render again. */
  async function settle(): Promise<void> {
    for (let round = 0; round < 3; round++) {
      await fixture.whenStable();
      fixture.detectChanges();
    }
  }

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [translocoTesting()],
      providers: [
        { provide: KEY_VALUE_STORE, useValue: { get: () => Promise.resolve(null), set: () => Promise.resolve() } },
      ],
    });
    fixture = TestBed.createComponent(HomePage);
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('uses the waste types from the shared package, in English', () => {
    expect(text('waste-type-count')).toBe('7 waste types known');
  });

  it('shows German texts when the language changes', async () => {
    TestBed.inject(TranslocoService).setActiveLang('de');
    await settle();
    expect(text('waste-type-count')).toBe('7 Abfallarten bekannt');
  });

  it('follows the language service', async () => {
    await TestBed.inject(LanguageService).set('de');
    await settle();
    expect(text('waste-type-count')).toBe('7 Abfallarten bekannt');
  });
});
