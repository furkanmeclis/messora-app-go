// The mobile app's store listings, shared by the pages (src/lib/app-stores.ts)
// and the server's Content-Security-Policy (tags.mjs). Turning on Google Play
// is the one-line switch below (android.enabled: true) once the listing is
// public: the badges, the home page section, the footer and the policy follow.
export const APP_STORES = {
  ios: { enabled: true, id: '6842808570', url: 'https://apps.apple.com/app/id6842808570' },
  android: { enabled: false, url: 'https://play.google.com/store/apps/details?id=tech.messora.app' },
};

// Where the stores' official badges load from.
export const BADGE_HOST = { ios: 'https://toolbox.marketingtools.apple.com', android: 'https://play.google.com' };

/** The badge hosts of the enabled stores (img-src). */
export const badgeHosts = () => Object.keys(APP_STORES).filter((k) => APP_STORES[k].enabled).map((k) => BADGE_HOST[k]);
