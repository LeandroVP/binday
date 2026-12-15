import { Component, inject } from '@angular/core';
import { WASTE_TYPES } from '@binday/shared';
import { IonContent, IonHeader, IonLabel, IonSegment, IonSegmentButton, IonTitle, IonToolbar } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';

import { isLanguage } from '../i18n/detect-language';
import { LanguageService } from '../i18n/language.service';

/** Placeholder home screen of the scaffold; replaced by the Home design in #14. */
@Component({
  selector: 'app-home',
  templateUrl: 'home.page.html',
  styleUrls: ['home.page.scss'],
  imports: [IonHeader, IonToolbar, IonTitle, IonContent, IonSegment, IonSegmentButton, IonLabel, TranslocoPipe],
})
export class HomePage {
  protected readonly languageService = inject(LanguageService);
  readonly wasteTypeCount = WASTE_TYPES.length;

  protected onLanguageChange(event: Event): void {
    const value = (event as CustomEvent<{ value?: unknown }>).detail.value;
    if (isLanguage(value) && value !== this.languageService.language()) void this.languageService.set(value);
  }
}
