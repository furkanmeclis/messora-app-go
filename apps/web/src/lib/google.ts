import type { Schemas } from './types';

/** Helpers of the admin panel's Google pages (docs/GOOGLE.md). */

export type GoogleService = Schemas['PlatformGoogleService'];
export type Template = Schemas['CreatePlatformGoogleTagRequest']['template'];

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** The report's query from the page's address; anything odd is dropped. */
export function rangeQuery(sp: { from?: string; to?: string }): string {
    const q = new URLSearchParams();
    if (sp.from && DATE.test(sp.from)) q.set('from', sp.from);
    if (sp.to && DATE.test(sp.to)) q.set('to', sp.to);
    const s = q.toString();
    return s ? `?${s}` : '';
}

const withParam = (query: string, name: string, value: string) =>
    `${query}${query ? '&' : '?'}${name}=${value}`;

/** The conversions page's query: the last visit counts unless asked. */
export function conversionsQuery(sp: {
    from?: string;
    to?: string;
    touch?: string;
}): string {
    const q = rangeQuery(sp);
    return sp.touch === 'first' ? withParam(q, 'touch', 'first') : q;
}

/** The query of the Google Ads file. */
export function exportQuery(sp: {
    from?: string;
    to?: string;
    kind?: string;
}): string {
    return withParam(
        rangeQuery(sp),
        'kind',
        sp.kind === 'signups' ? 'signups' : 'first_payments',
    );
}

/**
 * Whether a Google Ads file can be downloaded: the platform switch is on and
 * the file holds a conversion.
 */
export function exportState(
    enabled: boolean,
    rows: number,
): 'off' | 'empty' | 'ready' {
    if (!enabled) return 'off';
    return rows > 0 ? 'ready' : 'empty';
}

/** The calendar day in a time zone, as YYYY-MM-DD. */
export function dayIn(timeZone: string, now: Date): string {
    return new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(now);
}

export function addDays(day: string, n: number): string {
    const d = new Date(`${day}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
}

export const PRESETS = [7, 28, 90] as const;

/** The last `days` days up to and including `last`. */
export function preset(last: string, days: number) {
    return { from: addDays(last, 1 - days), to: last };
}

/**
 * The change against the period before, as a fraction; null when there is
 * nothing to compare with.
 */
export function change(now: number, before: number): number | null {
    return before > 0 ? (now - before) / before : null;
}

/** The fewest days a chart of a property that counts since lately shows. */
const MIN_DAYS = 7;

/**
 * Where counting began, when it began inside the report's range: the period
 * before is empty and so are the range's first days. `shown` are the days
 * worth a chart (from the first one with data, at least a week).
 */
export function countingSince<
    D extends { date: string; visitors: number; page_views: number },
>(
    days: D[],
    before: { visitors: number; page_views: number },
): { since: string | null; counted: number; shown: D[] } {
    const first = days.findIndex((d) => d.visitors > 0 || d.page_views > 0);
    if (first <= 0 || before.visitors > 0 || before.page_views > 0)
        return { since: null, counted: days.length, shown: days };
    return {
        since: days[first]!.date,
        counted: days.length - first,
        shown: days.slice(Math.max(0, Math.min(first, days.length - MIN_DAYS))),
    };
}

/** 94.5 → "1:34". */
export function duration(seconds: number): string {
    const s = Math.round(seconds);
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const two = (v: number) => String(v).padStart(2, '0');
    return h > 0 ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
}

/**
 * A page's address without the property's own host; another host (www, a
 * sub-domain) or plain HTTP stays visible.
 */
export function shortUrl(url: string, site: string): string {
    try {
        const u = new URL(url);
        const own = site.startsWith('sc-domain:')
            ? site.slice('sc-domain:'.length)
            : new URL(site).host;
        const path = decodeURI(u.pathname + u.search);
        if (u.protocol !== 'https:') return `${u.protocol}//${u.host}${path}`;
        return u.host === own ? path : u.host + path;
    } catch {
        return url;
    }
}

/**
 * Google's reasons for a page's index status (always English in the API) by
 * their translation key; others are shown as Google says them.
 */
const REASONS = {
    'submitted and indexed': 'indexed',
    'indexed not submitted in sitemap': 'indexedUnsubmitted',
    'indexed though blocked by robots txt': 'indexedBlocked',
    'url is unknown to google': 'unknown',
    'discovered currently not indexed': 'discovered',
    'crawled currently not indexed': 'crawled',
    'page with redirect': 'redirect',
    'not found 404': 'notFound',
    'soft 404': 'soft404',
    'server error 5xx': 'serverError',
    'redirect error': 'redirectError',
    'excluded by noindex tag': 'noindex',
    'blocked by robots txt': 'robots',
    'alternate page with proper canonical tag': 'alternate',
    'duplicate without user selected canonical': 'duplicate',
    'duplicate google chose different canonical than user': 'otherCanonical',
} as const;

export type Reason = (typeof REASONS)[keyof typeof REASONS];

export function reasonKey(coverage: string | undefined): Reason | null {
    const k = (coverage ?? '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
    return REASONS[k as keyof typeof REASONS] ?? null;
}

/** Tag Manager's tag types the panel can name. */
const TAG_TYPES = [
    'googtag',
    'gaawe',
    'awct',
    'sp',
    'gclidw',
    'html',
    'img',
    'built_in',
    'v',
    'customEvent',
] as const;

export function tagTypeKey(type: string): (typeof TAG_TYPES)[number] | null {
    return TAG_TYPES.find((v) => v === type) ?? null;
}

/** The website counts visits by itself and keeps these tags from running. */
const BLOCKED_ON_WEBSITE = ['googtag', 'gaawc', 'gaawe'];

/**
 * What of Tag Manager is in place, as far as the container tells: a tag
 * that can run, and everything published. Whether the website loads the
 * container is set on its server and cannot be read here.
 */
export function tagSetup(
    data: Pick<
        Schemas['PlatformGoogleTags'],
        'tags' | 'changes' | 'conflicts' | 'live_version'
    >,
): { hasTag: boolean; published: boolean; blocked: string[] } {
    const kept = data.tags.filter((x) => x.change !== 'deleted' && !x.paused);
    const isBlocked = (type: string) => BLOCKED_ON_WEBSITE.includes(type);
    const hasTag = kept.some((x) => !isBlocked(x.type));
    return {
        hasTag,
        published:
            hasTag &&
            !!data.live_version &&
            data.changes.length === 0 &&
            data.conflicts === 0,
        blocked: kept.filter((x) => isBlocked(x.type)).map((x) => x.name),
    };
}

// ── Adding a pixel ─────────────────────────────────────────────────────────

export const TEMPLATES: Template[] = [
    'ga4',
    'google_ads',
    'meta_pixel',
    'linkedin',
    'tiktok',
];

/** What each id looks like; the API checks them again. */
const PIXEL_ID: Record<Template, RegExp> = {
    ga4: /^G-[A-Z0-9]{4,20}$/i,
    google_ads: /^(AW-)?\d{6,15}$/i,
    meta_pixel: /^\d{8,20}$/,
    linkedin: /^\d{3,12}$/,
    tiktok: /^[A-Z0-9]{10,30}$/i,
};

export const PIXEL_PLACEHOLDER: Record<Template, string> = {
    ga4: 'G-ABC1234567',
    google_ads: 'AW-123456789',
    meta_pixel: '123456789012345',
    linkedin: '1234567',
    tiktok: 'C9ABC123DEF456GHI789',
};

/** Events the website sends (apps/website), offered in the form. */
export const WEBSITE_EVENTS = ['generate_lead', 'sign_up_click'];

export type PixelForm = {
    template: Template;
    pixelId: string;
    event: string;
    label: string;
    value: string;
    currency: string;
    pixelEvent: string;
    name: string;
};

export type PixelErrors = Partial<
    Record<
        'pixelId' | 'event' | 'label' | 'value' | 'pixelEvent',
        'format' | 'required'
    >
>;

/** Whether the template runs on an event the admin names. */
export const eventMode = (t: Template): 'none' | 'optional' | 'required' =>
    t === 'ga4' ? 'none' : t === 'google_ads' ? 'required' : 'optional';

export function pixelErrors(f: PixelForm): PixelErrors {
    const e: PixelErrors = {};
    const id = f.pixelId.trim();
    if (!id) e.pixelId = 'required';
    else if (!PIXEL_ID[f.template].test(id)) e.pixelId = 'format';
    const event = eventMode(f.template) === 'none' ? '' : f.event.trim();
    if (eventMode(f.template) === 'required' && !event) e.event = 'required';
    else if (event && !/^[A-Za-z][A-Za-z0-9_.:-]{0,99}$/.test(event))
        e.event = 'format';
    if (f.template === 'google_ads') {
        if (!f.label.trim()) e.label = 'required';
        else if (!/^[A-Za-z0-9_-]{5,60}$/.test(f.label.trim()))
            e.label = 'format';
        if (f.value.trim() && !/^\d{1,9}(\.\d{1,2})?$/.test(f.value.trim()))
            e.value = 'format';
    } else if (event) {
        const p = f.pixelEvent.trim();
        if (f.template === 'linkedin') {
            if (!p) e.pixelEvent = 'required';
            else if (!/^\d{3,12}$/.test(p)) e.pixelEvent = 'format';
        } else if (p && !/^[A-Za-z][A-Za-z0-9]{1,49}$/.test(p))
            e.pixelEvent = 'format';
    }
    return e;
}

/** The request of a valid form: only what the template uses. */
export function pixelRequest(
    workspaceId: string,
    f: PixelForm,
): Schemas['CreatePlatformGoogleTagRequest'] {
    const r: Schemas['CreatePlatformGoogleTagRequest'] = {
        workspace_id: workspaceId,
        template: f.template,
        pixel_id: f.pixelId.trim(),
    };
    if (f.name.trim()) r.name = f.name.trim();
    const event = eventMode(f.template) === 'none' ? '' : f.event.trim();
    if (event) r.event_name = event;
    if (f.template === 'google_ads') {
        r.conversion_label = f.label.trim();
        if (f.value.trim()) {
            r.conversion_value = f.value.trim();
            r.conversion_currency = f.currency;
        }
    } else if (event && f.pixelEvent.trim()) {
        r.pixel_event = f.pixelEvent.trim();
    }
    return r;
}
