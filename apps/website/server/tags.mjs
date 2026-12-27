// Measurement settings from the environment: what /api/config.js gives the
// page (src/scripts/site.ts) and the Content-Security-Policy that goes with
// it. A Google host is allowed only when a tag that needs it is configured.
import { badgeHosts } from './app-stores.mjs';

const ok = (v, re) => (v && re.test(v) ? v : '');

export function tagConfig(env) {
  return {
    gtag: ok(env.GTAG_ID, /^G-[A-Z0-9]{4,20}$/),
    gtm: ok(env.GTM_ID, /^GTM-[A-Z0-9]{4,12}$/),
    ads: ok(env.ADS_ID, /^AW-[0-9]{5,20}$/),
    leadLabel: ok(env.ADS_LEAD_LABEL, /^[A-Za-z0-9_-]{4,64}$/),
    signupLabel: ok(env.ADS_SIGNUP_LABEL, /^[A-Za-z0-9_-]{4,64}$/),
    mode: env.GTAG_CONSENT_MODE === 'advanced' ? 'advanced' : 'basic',
  };
}

// https://developers.google.com/tag-platform/security/guides/csp
const GTM = ['https://www.googletagmanager.com'];
const GA4 = ['https://*.google-analytics.com', 'https://*.google.com'];
// GA4's advertising features (Google signals) after marketing consent.
const GA4_ADS = ['https://*.google.com.tr', 'https://*.g.doubleclick.net', 'https://pagead2.googlesyndication.com'];
const ADS = ['https://www.googleadservices.com', 'https://*.g.doubleclick.net', 'https://pagead2.googlesyndication.com', 'https://www.google.com', 'https://www.google.com.tr'];

// The live status page: /status reads its public /status.json.
export const STATUS_ORIGIN = 'https://status.messora.tech';

export function csp(cfg, media) {
  const any = cfg.gtag || cfg.gtm || cfg.ads;
  const hosts = [...new Set([...(any ? GTM : []), ...(cfg.gtag ? [...GA4, ...GA4_ADS] : []), ...(cfg.ads ? ADS : [])])];
  const src = (name, ...values) => [name, ...values].join(' ');
  return [
    "default-src 'self'",
    src('script-src', "'self'", "'unsafe-inline'", ...(any ? GTM : []), ...(cfg.ads ? ['https://www.googleadservices.com', 'https://googleads.g.doubleclick.net', 'https://www.google.com'] : [])),
    "style-src 'self' 'unsafe-inline'",
    src('img-src', "'self'", 'data:', media, ...badgeHosts(), ...hosts),
    src('media-src', "'self'", media),
    "font-src 'self'",
    src('connect-src', "'self'", STATUS_ORIGIN, ...hosts, ...(cfg.ads ? ['https://ad.doubleclick.net'] : [])),
    src('frame-src', ...(any ? GTM : ["'none'"])),
    "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'", "object-src 'none'", 'upgrade-insecure-requests',
  ].join('; ');
}
