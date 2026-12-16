/**
 * Global search (`GET /search`), free of React for unit tests:
 * highlight splitting, the order of groups, recent searches and where a
 * hit or quick action leads (the app's own screen or the web panel).
 */
import type { Schemas } from '@/api/client';
import { routeForPath } from '@/navigation/deep-links';

export type SearchType = Schemas['SearchType'];
export type SearchHit = Schemas['SearchHit'];
export type SearchGroup = Schemas['SearchGroup'];
export type QuickAction = Schemas['SearchQuickAction'];
export type Range = { start: number; length: number };

/** Shorter queries are not sent (too many matches to be useful). */
export const MIN_QUERY = 2;
export const MAX_QUERY = 100;
export const DEBOUNCE_MS = 250;
export const MAX_RECENT = 8;

/** The query as sent: trimmed, inner spaces collapsed, clamped. */
export function normalizeQuery(q: string): string {
    return q.trim().replace(/\s+/g, ' ').slice(0, MAX_QUERY);
}

export function isSearchable(q: string): boolean {
    return normalizeQuery(q).length >= MIN_QUERY;
}

// ── Highlights ─────────────────────────────────────────────────────────

export type Segment = { text: string; match: boolean };

/**
 * Splits text into plain and matched segments. Ranges are UTF-16 offsets;
 * overlapping, unsorted or out-of-bounds ranges are tolerated (as in the
 * panel's apps/web/src/lib/search-palette.ts).
 */
export function splitHighlights(text: string, ranges: Range[] = []): Segment[] {
    const clamp = (n: number) => Math.max(0, Math.min(text.length, n));
    const spans = ranges
        .map((r) => ({ s: clamp(r.start), e: clamp(r.start + r.length) }))
        .filter((r) => r.e > r.s)
        .sort((a, b) => a.s - b.s);
    const merged: { s: number; e: number }[] = [];
    for (const r of spans) {
        const last = merged[merged.length - 1];
        if (last && r.s <= last.e) last.e = Math.max(last.e, r.e);
        else merged.push({ ...r });
    }
    const out: Segment[] = [];
    let at = 0;
    for (const { s, e } of merged) {
        if (s > at) out.push({ text: text.slice(at, s), match: false });
        out.push({ text: text.slice(s, e), match: true });
        at = e;
    }
    if (at < text.length) out.push({ text: text.slice(at), match: false });
    return out;
}

// ── Groups ─────────────────────────────────────────────────────────────

/** What a member reaches for most first; the rest keep the API's order. */
const ORDER: SearchType[] = [
    'conversations',
    'contacts',
    'messages',
    'templates',
    'quick_replies',
    'offers',
    'campaigns',
    'groups',
    'segments',
    'tags',
    'automations',
    'automation_presets',
    'library',
    'phone_numbers',
    'users',
    'ai_profiles',
    'extensions',
    'support_tickets',
    'help_articles',
];

/**
 * The kinds the app has a name and a place for, named in every search: the
 * server sends the app newer kinds only when it asks for them.
 */
export const APP_TYPES: readonly SearchType[] = ORDER;

/**
 * Groups with hits only, in the app's order. Webhooks are for developers:
 * the app has nothing to show for them.
 */
export function orderGroups(groups: SearchGroup[]): SearchGroup[] {
    const rank = (t: SearchType) => {
        const i = ORDER.indexOf(t);
        return i < 0 ? ORDER.length : i;
    };
    return groups
        .filter((g) => g.hits.length > 0 && g.type !== 'webhooks')
        .map((g, i) => ({ g, i }))
        .sort((a, b) => rank(a.g.type) - rank(b.g.type) || a.i - b.i)
        .map(({ g }) => g);
}

export function totalHits(groups: SearchGroup[]): number {
    return groups.reduce((n, g) => n + g.hits.length, 0);
}

// ── Recent searches ────────────────────────────────────────────────────

const same = (a: string, b: string) =>
    a.toLocaleLowerCase('tr') === b.toLocaleLowerCase('tr');

/** Adds a query on top (once, case-insensitively), keeping MAX_RECENT. */
export function addRecent(list: string[], q: string): string[] {
    const v = normalizeQuery(q);
    if (v.length < MIN_QUERY) return list;
    return [v, ...list.filter((x) => !same(x, v))].slice(0, MAX_RECENT);
}

export function removeRecent(list: string[], q: string): string[] {
    return list.filter((x) => !same(x, q));
}

export function parseRecent(raw: string | null): string[] {
    if (!raw) return [];
    try {
        const v = JSON.parse(raw) as unknown;
        return Array.isArray(v)
            ? v
                  .filter((x): x is string => typeof x === 'string' && !!x)
                  .slice(0, MAX_RECENT)
            : [];
    } catch {
        return [];
    }
}

// ── Where things lead ──────────────────────────────────────────────────

export type PathTarget =
    { kind: 'native'; href: string } | { kind: 'web'; path: string };
export type Target =
    | PathTarget
    /** A help article on the Messora website. */
    | { kind: 'site'; url: string };

const HELP_ARTICLE =
    /^https:\/\/messora\.tech\/(?:en\/)?help\/[a-z0-9][a-z0-9-]*$/;
const EXTENSION = /^\/market\/[a-z0-9][a-z0-9-]*$/;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A panel path: the app's screen when it has one, else the web panel. */
export function targetForPath(path: string): PathTarget {
    const r = routeForPath(path);
    if (r.native) return { kind: 'native', href: r.href };
    return { kind: 'web', path: /^\/(?!\/)/.test(path) ? path : '/' };
}

/** Where tapping a hit goes. Conversations and contacts open natively. */
export function targetForHit(hit: SearchHit): Target {
    if (hit.type === 'conversations') {
        const id = hit.conversation_id ?? hit.id;
        if (UUID.test(id)) return { kind: 'native', href: `/inbox/${id}` };
    }
    if (
        hit.type === 'messages' &&
        hit.conversation_id &&
        UUID.test(hit.conversation_id)
    )
        return { kind: 'native', href: `/inbox/${hit.conversation_id}` };
    if (hit.type === 'contacts') {
        const id = hit.contact_id ?? hit.id;
        if (UUID.test(id)) return { kind: 'native', href: `/contacts/${id}` };
    }
    // The app has no page of one group, segment or tag.
    if (['groups', 'segments', 'tags'].includes(hit.type))
        return { kind: 'web', path: hit.url };
    switch (hit.type) {
        case 'help_articles':
            return HELP_ARTICLE.test(hit.url)
                ? { kind: 'site', url: hit.url }
                : { kind: 'web', path: '/' };
        case 'extensions':
            return EXTENSION.test(hit.url)
                ? { kind: 'native', href: hit.url }
                : { kind: 'web', path: '/market' };
        case 'automation_presets':
            return { kind: 'native', href: '/automations/presets' };
        // The app has no page of the quick replies.
        case 'quick_replies':
            return { kind: 'web', path: hit.url };
    }
    return targetForPath(hit.url);
}

export type HitAction = { key: 'message' | 'profile' | 'web'; target: Target };

/** Extra actions shown beside a hit (the row itself opens targetForHit). */
export function hitActions(hit: SearchHit): HitAction[] {
    if (hit.type === 'contacts') {
        const id = hit.contact_id ?? hit.id;
        if (!UUID.test(id)) return [];
        return [
            {
                key: 'message',
                target: {
                    kind: 'native',
                    href:
                        hit.conversation_id && UUID.test(hit.conversation_id)
                            ? `/inbox/${hit.conversation_id}`
                            : `/inbox/new?contact=${id}`,
                },
            },
        ];
    }
    if (
        (hit.type === 'conversations' || hit.type === 'messages') &&
        hit.contact_id &&
        UUID.test(hit.contact_id)
    )
        return [
            {
                key: 'profile',
                target: { kind: 'native', href: `/contacts/${hit.contact_id}` },
            },
        ];
    return [];
}

/** The address of a target that opens in the browser. */
export function browserUrl(
    origin: string,
    target: Exclude<Target, { kind: 'native' }>,
): string {
    return target.kind === 'site' ? target.url : webUrl(origin, target.path);
}

/** A web panel address of the workspace (only its own paths). */
export function webUrl(origin: string, path: string): string {
    const p = /^\/(?!\/)/.test(path) ? path : '/';
    return `${origin.replace(/\/$/, '')}${p}`;
}
