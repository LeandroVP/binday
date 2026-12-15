import { InjectionToken } from '@angular/core';
import { Preferences } from '@capacitor/preferences';

/** Small persistent key-value storage. */
export interface KeyValueStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
}

/** Capacitor Preferences on a phone, localStorage in a browser. Tests provide their own. */
export const KEY_VALUE_STORE = new InjectionToken<KeyValueStore>('KeyValueStore', {
  providedIn: 'root',
  factory: () => ({
    get: async (key) => (await Preferences.get({ key })).value,
    set: async (key, value) => {
      await Preferences.set({ key, value });
    },
  }),
});
