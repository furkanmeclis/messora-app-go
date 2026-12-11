// The mobile app's store badges. The listings and the switch that turns
// Google Play on live in server/app-stores.mjs (shared with the server's CSP).
import type { Lang } from '../data/types';
// @ts-ignore plain ES module shared with the server
import * as stores from '../../server/app-stores.mjs';

type Listing = { enabled: boolean; url: string; id?: string };
export const APP_STORES = stores.APP_STORES as { ios: Listing & { id: string }; android: Listing };
const HOST = stores.BADGE_HOST as Record<Store, string>;

export type Store = 'ios' | 'android';

// The stores' official badges in each language (Apple Marketing Tools and
// Google Play's badge artwork, used as published, not redrawn).
const APPLE_LOCALE: Record<Lang, string> = { tr: 'tr-tr', en: 'en-us', de: 'de-de', fr: 'fr-fr', it: 'it-it', es: 'es-es' };
const PLAY_LOCALE: Record<Lang, string> = { tr: 'tr', en: 'en', de: 'de', fr: 'fr', it: 'it', es: 'es' };

export interface Badge { store: Store; href: string; src: string; alt: string; width: number; height: number }

const ALT: Record<Store, Record<Lang, string>> = {
  ios: { tr: 'App Store’dan İndirin', en: 'Download on the App Store', de: 'Laden im App Store', fr: 'Télécharger dans l’App Store', it: 'Scarica su App Store', es: 'Descargar en el App Store' },
  android: { tr: 'Google Play’den alın', en: 'Get it on Google Play', de: 'Jetzt bei Google Play', fr: 'Disponible sur Google Play', it: 'Disponibile su Google Play', es: 'Disponible en Google Play' },
};

/** The enabled stores' badges in a language, App Store first. */
export function storeBadges(lang: Lang): Badge[] {
  const out: Badge[] = [];
  if (APP_STORES.ios.enabled) {
    out.push({
      store: 'ios',
      href: APP_STORES.ios.url,
      src: `${HOST.ios}/api/v2/badges/download-on-the-app-store/black/${APPLE_LOCALE[lang]}`,
      alt: ALT.ios[lang],
      width: 120,
      height: 40,
    });
  }
  if (APP_STORES.android.enabled) {
    out.push({
      store: 'android',
      href: APP_STORES.android.url,
      src: `${HOST.android}/intl/en_us/badges/static/images/badges/${PLAY_LOCALE[lang]}_badge_web_generic.png`,
      alt: ALT.android[lang],
      // The PNG has padding around the badge: 155×60 lines up with Apple's 120×40.
      width: 155,
      height: 60,
    });
  }
  return out;
}

/** Content of <meta name="apple-itunes-app"> (Safari's Smart App Banner). */
export const smartBanner = (): string | null => (APP_STORES.ios.enabled ? `app-id=${APP_STORES.ios.id}` : null);
