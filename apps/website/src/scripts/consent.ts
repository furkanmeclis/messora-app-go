// What may load and receive events for a consent choice (pure; consent.test.ts).
export type TagConfig = { gtag?: string; gtm?: string; ads?: string; leadLabel?: string; signupLabel?: string; mode?: 'basic' | 'advanced' };
/** a = analytics, m = marketing, v = version of the question, t = time of the answer */
export type Consent = { a: boolean; m: boolean; v: number; t: number };

/** Raise it when a category starts covering something new (e.g. a pixel of
 * another company): earlier answers no longer count and the banner asks again. */
export const CONSENT_VERSION = 2;

export function parseConsent(raw: string | undefined): Consent | null {
  if (!raw) return null;
  try {
    const c = JSON.parse(decodeURIComponent(raw)) as Consent;
    if (!c || typeof c.a !== 'boolean' || typeof c.m !== 'boolean') return null;
    // A refusal stands whatever was added since.
    return c.v === CONSENT_VERSION || (!c.a && !c.m) ? c : null;
  } catch { return null; }
}

export function consentState(c: Consent | null) {
  const a = c?.a ? 'granted' : 'denied';
  const m = c?.m ? 'granted' : 'denied';
  return { analytics_storage: a, ad_storage: m, ad_user_data: m, ad_personalization: m };
}

/** The Google tag's destinations: GA4 with analytics consent, Google Ads with
 * marketing consent. Advanced Consent Mode runs both and lets Google send
 * cookieless pings while a category is denied. */
export function destinations(cfg: TagConfig, c: Consent | null): string[] {
  const all = cfg.mode === 'advanced';
  return [(all || c?.a) && cfg.gtag, (all || c?.m) && cfg.ads].filter((x): x is string => !!x);
}

/** The GTM container carries pixels, so it needs marketing consent in every mode. */
export const gtmAllowed = (cfg: TagConfig, c: Consent | null): boolean => !!cfg.gtm && !!c?.m;

export const hasTags = (cfg: TagConfig): boolean => !!(cfg.gtag || cfg.gtm || cfg.ads);

/** Names of the cookies to delete when a category is withdrawn. */
export function withdrawnCookies(names: string[], c: Consent): string[] {
  return names.filter((n) => (!c.a && /^_ga(_|$)/.test(n)) || (!c.m && /^_(gcl|gac)_/.test(n)));
}
