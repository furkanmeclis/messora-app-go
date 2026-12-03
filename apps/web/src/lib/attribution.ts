import type { Schemas } from '@/lib/types';

/**
 * Sign-up attribution. The website (messora.tech,
 * apps/website/src/scripts/attribution.ts) appends the visitor's last marketing
 * touch to every sign-up link as utm_*, gclid/gbraid/wbraid/fbclid, lp, ref
 * and at, and the first touch with an ft_ prefix when it differs. An ad may
 * also point straight at /signup?utm_…; then the sign-up page is the
 * landing page. What the visitor allowed comes along: mc=1 for marketing
 * consent (without it the API stores no ad click id), cid and sid, Google
 * Analytics' ids, for consent to analytics. The sign-up form sends both touches with the request; the
 * API stores them on the new workspace for the platform admin panel only.
 */

export type AttributionTouch = Schemas['AttributionTouch'];
export type SignupAttribution = Schemas['SignupAttribution'];

type Query = Record<string, string | string[] | undefined>;

const CAMPAIGN = ['source', 'medium', 'campaign', 'term', 'content'] as const;
const CLICK_IDS = ['gclid', 'gbraid', 'wbraid', 'fbclid'] as const;
/** Same limits as the API (AttributionTouch). */
const LIMIT: Record<keyof AttributionTouch, number> = {
    source: 100,
    medium: 100,
    campaign: 100,
    term: 100,
    content: 100,
    gclid: 200,
    gbraid: 200,
    wbraid: 200,
    fbclid: 200,
    landing_page: 200,
    referrer: 100,
    at: 40,
};
/** Hosts whose referral is navigation, not a marketing touch. */
const OWN = /(^|\.)messora\.tech$/;

function clip(v: unknown, n: number): string | undefined {
    if (typeof v !== 'string') return undefined;
    const s = v.replace(/[\u0000-\u001F\u007F]/g, '').trim();
    return s ? [...s].slice(0, n).join('').trim() || undefined : undefined;
}

function hostOf(v: unknown): string | undefined {
    const s = clip(v, 300);
    if (!s) return undefined;
    let host = s;
    if (s.includes('://')) {
        try {
            host = new URL(s).hostname;
        } catch {
            return undefined;
        }
    }
    host = host.toLowerCase().replace(/\.$/, '');
    return clip(host, LIMIT.referrer);
}

function pathOf(v: unknown): string | undefined {
    const s = clip(v, 500);
    return s ? clip(s.split(/[?#]/)[0], LIMIT.landing_page) : undefined;
}

function timeOf(v: unknown, now: Date): string | undefined {
    const s = clip(v, LIMIT.at);
    if (!s) return undefined;
    const t = Date.parse(s);
    if (Number.isNaN(t)) return undefined;
    const year = 365 * 86_400_000;
    if (t > now.getTime() + 3_600_000 || t < now.getTime() - year) {
        return undefined;
    }
    return new Date(t).toISOString();
}

/** A touch with every value checked and clipped; undefined when empty. */
export function cleanTouch(
    raw: Record<string, unknown> | undefined | null,
    now = new Date(),
): AttributionTouch | undefined {
    if (!raw || typeof raw !== 'object') return undefined;
    const t: AttributionTouch = {};
    for (const k of [...CAMPAIGN, ...CLICK_IDS]) {
        const v = clip(raw[k], LIMIT[k]);
        if (v) t[k] = v;
    }
    const lp = pathOf(raw.landing_page);
    if (lp) t.landing_page = lp;
    const ref = hostOf(raw.referrer);
    if (ref && !OWN.test(ref)) t.referrer = ref;
    const at = timeOf(raw.at, now);
    if (at) t.at = at;
    return Object.keys(t).length ? t : undefined;
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

function touchFromQuery(
    q: Query,
    prefix: '' | 'ft_',
    now: Date,
): AttributionTouch | undefined {
    const raw: Record<string, unknown> = {};
    for (const k of CAMPAIGN) {
        raw[k] = one(q[prefix ? `ft_${k}` : `utm_${k}`]);
    }
    for (const k of CLICK_IDS) raw[k] = one(q[prefix + k]);
    raw.landing_page = one(q[prefix + 'lp']);
    raw.referrer = one(q[prefix + 'ref']);
    raw.at = one(q[prefix + 'at']);
    return cleanTouch(raw, now);
}

/**
 * The attribution of a sign-up page request: its query (the website's
 * parameters, or an ad's utm_* straight on /signup) and its Referer.
 */
export function attributionFromRequest(
    query: Query,
    referer: string | null | undefined,
    now = new Date(),
): SignupAttribution | undefined {
    let last = touchFromQuery(query, '', now);
    const first = touchFromQuery(query, 'ft_', now);
    const fromSite = !!one(query.lp);
    if (last && !fromSite) {
        // Not from the website: the sign-up page itself is the landing page.
        last = { ...last, landing_page: '/signup', at: now.toISOString() };
    }
    const ref = hostOf(referer);
    if (!last && ref && !OWN.test(ref)) {
        last = {
            referrer: ref,
            landing_page: '/signup',
            at: now.toISOString(),
        };
    } else if (last && !last.referrer && !fromSite && ref && !OWN.test(ref)) {
        last = { ...last, referrer: ref };
    }
    const allowed = consentOf(
        one(query.mc) === '1',
        one(query.cid),
        one(query.sid),
    );
    if (!last && !first) {
        return allowed.ga_client_id ? allowed : undefined;
    }
    return {
        first_touch: first ?? last,
        last_touch: last ?? first,
        ...allowed,
    };
}

/** What the website's visitor allowed; ids of another form are dropped. */
function consentOf(
    marketing: unknown,
    client: unknown,
    session: unknown,
): Pick<
    SignupAttribution,
    'marketing_consent' | 'ga_client_id' | 'ga_session_id'
> {
    const cid =
        typeof client === 'string' && /^\d{1,20}\.\d{1,20}$/.test(client)
            ? client
            : undefined;
    const sid =
        cid && typeof session === 'string' && /^\d{1,20}$/.test(session)
            ? session
            : undefined;
    return {
        ...(marketing === true ? { marketing_consent: true } : {}),
        ...(cid ? { ga_client_id: cid } : {}),
        ...(sid ? { ga_session_id: sid } : {}),
    };
}

/** Reads the form's hidden attribution field (JSON), checking every value. */
export function parseAttribution(
    raw: string | null | undefined,
    now = new Date(),
): SignupAttribution | undefined {
    if (!raw) return undefined;
    let v: unknown;
    try {
        v = JSON.parse(raw);
    } catch {
        return undefined;
    }
    if (!v || typeof v !== 'object') return undefined;
    const o = v as Record<string, unknown>;
    const touch = (t: unknown) =>
        cleanTouch(t as Record<string, unknown> | undefined, now);
    const first = touch(o.first_touch);
    const last = touch(o.last_touch);
    const allowed = consentOf(
        o.marketing_consent,
        o.ga_client_id,
        o.ga_session_id,
    );
    if (!first && !last && !allowed.ga_client_id) return undefined;
    return {
        ...(first ? { first_touch: first } : {}),
        ...(last ? { last_touch: last } : {}),
        ...allowed,
    };
}
