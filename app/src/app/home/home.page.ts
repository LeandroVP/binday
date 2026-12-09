import { Component } from '@angular/core';
import { WASTE_TYPES } from '@binday/shared';
import { IonContent, IonHeader, IonTitle, IonToolbar } from '@ionic/angular';

/** Placeholder home screen of the scaffold; replaced by the Home design in #14. */
@Component({
  selector: 'app-home',
  templateUrl: 'home.page.html',
  styleUrls: ['home.page.scss'],
  imports: [IonHeader, IonToolbar, IonTitle, IonContent],
})
export class HomePage {
  readonly wasteTypeCount = WASTE_TYPES.length;
}
