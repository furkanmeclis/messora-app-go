// Marketing attribution: how a visitor reached the
// site, first and last touch, carried to app.messora.tech/signup.
//
// Kept in one first-party cookie (msr_attr, 90 days). It holds campaign
// parameters (utm_*), the landing path, the referring site's host name and
// times; never anything that identifies the visitor, and it is not read by
// any third party. Ad click identifiers (gclid, gbraid, wbraid, fbclid) are
// kept only with marketing consent. A visitor who rejects all optional
// cookies gets no attribution cookie at all.
//
// Pure functions (no DOM), so they run under `node --test`.

export const CAMPAIGN = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'] as const;
export const CLICK_IDS = ['gclid', 'gbraid', 'wbraid', 'fbclid'] as const;
export const COOKIE = 'msr_attr';
export const WINDOW_DAYS = 90;

type CampaignKey = 'source' | 'medium' | 'campaign' | 'term' | 'content';
type ClickKey = (typeof CLICK_IDS)[number];

export interface Touch extends Partial<Record<CampaignKey | ClickKey, string>> {
  /** landing path (with no query) */
  lp?: string;
  /** referring site's host name, when it is not ours */
  ref?: string;
  /** time of the touch, ms since epoch */
  at: number;
}

export interface Attribution { v: 1; ft: Touch; lt: Touch }

const MAX = 100;
const clip = (v: string, n = MAX) => v.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, n);
const short = (k: string) => k.replace(/^utm_/, '') as CampaignKey;

export interface Visit {
  search: string;
  referrer: string;
  path: string;
  now: number;
  /** marketing consent: keep click identifiers */
  clickIds: boolean;
  /** our own host names (a referrer from these is navigation, not a touch) */
  own?: string[];
}

const OWN = ['messora.tech', 'www.messora.tech', 'app.messora.tech'];

/** The touch a page view represents and whether it is a new marketing touch
 * (campaign parameters, a click identifier or a referral from another site). */
export function touchOf(v: Visit): { touch: Touch; fresh: boolean } {
  const p = new URLSearchParams(v.search);
  const t: Touch = { at: v.now, lp: clip(v.path || '/', 200) };
  let fresh = false;
  for (const k of CAMPAIGN) {
    const val = p.get(k);
    if (val && clip(val)) { t[short(k)] = clip(val); fresh = true; }
  }
  for (const k of CLICK_IDS) {
    const val = p.get(k);
    if (!val || !clip(val, 200)) continue;
    fresh = true;
    if (v.clickIds) t[k] = clip(val, 200);
  }
  let host = '';
  try { host = v.referrer ? new URL(v.referrer).hostname.toLowerCase() : ''; } catch { host = ''; }
  const own = v.own ?? OWN;
  if (host && !own.includes(host)) { t.ref = clip(host); fresh = true; }
  return { touch: t, fresh };
}

/** The attribution after a page view. The first touch is kept for 90 days;
 * the last touch moves on every new marketing touch. */
export function update(prev: Attribution | null, visit: Visit): Attribution {
  const { touch, fresh } = touchOf(visit);
  const expired = !prev || visit.now - prev.ft.at > WINDOW_DAYS * 86_400_000;
  if (expired) return { v: 1, ft: touch, lt: touch };
  return fresh ? { v: 1, ft: prev.ft, lt: touch } : prev;
}

/** The attribution without ad click identifiers (no marketing consent). */
export function withoutClickIds(a: Attribution): Attribution {
  const strip = (t: Touch): Touch => {
    const o = { ...t };
    for (const k of CLICK_IDS) delete o[k];
    return o;
  };
  return { v: 1, ft: strip(a.ft), lt: strip(a.lt) };
}

export function encode(a: Attribution): string {
  return encodeURIComponent(JSON.stringify(a));
}

export function decode(raw: string | undefined | null): Attribution | null {
  if (!raw) return null;
  try {
    const a = JSON.parse(decodeURIComponent(raw));
    if (!a || a.v !== 1 || typeof a.ft?.at !== 'number' || typeof a.lt?.at !== 'number') return null;
    return a as Attribution;
  } catch { return null; }
}

/** Query parameters for a sign-up link: the last touch as the standard
 * names (utm_*, click identifiers, lp, ref, at) and the first touch with an
 * ft_ prefix, left out while both are the same touch. The app
 * (apps/web/src/lib/attribution.ts) reads the same names. */
export function signupParams(a: Attribution): Record<string, string> {
  const out: Record<string, string> = {};
  const put = (t: Touch, prefix: string) => {
    for (const k of CAMPAIGN) { const v = t[short(k)]; if (v) out[prefix ? `${prefix}${short(k)}` : k] = v; }
    for (const k of CLICK_IDS) { const v = t[k]; if (v) out[prefix + k] = v; }
    if (t.lp) out[prefix + 'lp'] = t.lp;
    if (t.ref) out[prefix + 'ref'] = t.ref;
    out[prefix + 'at'] = new Date(t.at).toISOString();
  };
  put(a.lt, '');
  // One touch so far: the app takes the last touch as the first one too.
  if (JSON.stringify(a.ft) !== JSON.stringify(a.lt)) put(a.ft, 'ft_');
  return out;
}

/** What the visitor allowed, for the sign-up link: `mc` proves marketing
 * consent (the app stores ad click identifiers only with it), `cid` and `sid`
 * are Google Analytics' ids of the visitor and the session, only with consent
 * to analytics. The app's server uses them once, to report a completed
 * sign-up. The app reads the same names. */
export const CONSENT_PARAMS = ['mc', 'cid', 'sid'] as const;
export function consentParams(c: { a: boolean; m: boolean } | null, ga: { client?: string; session?: string }): Record<string, string> {
  const out: Record<string, string> = {};
  if (c?.m) out.mc = '1';
  if (c?.a && ga.client) {
    out.cid = ga.client;
    if (ga.session) out.sid = ga.session;
  }
  return out;
}

/** A flat summary for the contact forms' internal e-mail. */
export function formSummary(a: Attribution | null): Record<string, string> {
  if (!a) return {};
  const out: Record<string, string> = {};
  for (const k of CAMPAIGN) { const v = a.lt[short(k)]; if (v) out[k] = v; }
  for (const k of CLICK_IDS) { const v = a.lt[k]; if (v) out[k] = v; }
  if (a.lt.ref) out.referrer = a.lt.ref;
  if (a.ft.source || a.ft.ref) out.first_source = a.ft.source || a.ft.ref || '';
  if (a.ft.lp) out.first_landing = a.ft.lp;
  return out;
}

/** The invitation code of a referral link (?invite=CODE), as the app takes
 * it: letters and digits, upper-cased, 6 to 16 characters. It is the
 * visitor's own intent, not a marketing touch: the site keeps it for the
 * visit (sessionStorage) and adds it to the sign-up links, consent or not. */
export const INVITE = 'invite';
export function inviteFrom(search: string): string | undefined {
  const raw = new URLSearchParams(search).get(INVITE);
  if (!raw) return undefined;
  const c = raw.replace(/[\s-]/g, '').toUpperCase();
  return /^[A-Z0-9]{6,16}$/.test(c) ? c : undefined;
}
