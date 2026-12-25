import { fold } from '../i18n/text.ts';

/**
 * The command palette's logic, free of React and Next so it can be unit
 * tested with node:test: the search request, the state reducer (query,
 * results, the active row, jumps between groups, contextual actions),
 * flattening sections into navigable rows, highlight ranges and recent
 * searches.
 */

export const SEARCH_TYPES = [
    'contacts',
    'conversations',
    'messages',
    'groups',
    'segments',
    'tags',
    'campaigns',
    'templates',
    'quick_replies',
    'automations',
    'offers',
    'ai_profiles',
    'phone_numbers',
    'webhooks',
    'users',
    'library',
    'extensions',
    'support_tickets',
    'help_articles',
] as const;
export type SearchType = (typeof SEARCH_TYPES)[number];

export const MAX_QUERY = 100;
export const DEFAULT_LIMIT = 5;

export type Range = { start: number; length: number };
export type SearchHit = {
    id: string;
    type: SearchType;
    title: string;
    subtitle?: string;
    url: string;
    highlights: { title: Range[]; subtitle: Range[] };
    contact_id?: string;
    conversation_id?: string;
    status?: string;
    at?: string;
};
export type SearchGroup = {
    type: SearchType;
    total: number;
    hits: SearchHit[];
};
export type QuickAction = {
    key: string;
    title: string;
    url: string;
    locked: boolean;
    feature?: string;
};
export type SearchResults = {
    query: string;
    engine: 'meilisearch' | 'database';
    groups: SearchGroup[];
    quick_actions: QuickAction[];
};

export function isSearchType(v: string): v is SearchType {
    return (SEARCH_TYPES as readonly string[]).includes(v);
}

/** A hit outside the panel (a help article), opened in a new tab. */
export function isExternal(url: string): boolean {
    return url.startsWith('https://');
}

/** The API query string for a search, with every value clamped. */
export function searchQuery(
    q: string,
    types: string[] = [],
    limit: number = DEFAULT_LIMIT,
): string {
    const p = new URLSearchParams();
    p.set('q', q.trim().slice(0, MAX_QUERY));
    const known = [...new Set(types.map((t) => t.trim()))].filter(isSearchType);
    if (known.length > 0) p.set('types', known.join(','));
    const n = Number.isFinite(limit) ? Math.trunc(limit) : DEFAULT_LIMIT;
    p.set('limit', String(Math.min(20, Math.max(1, n || DEFAULT_LIMIT))));
    return p.toString();
}

// ── Highlights ─────────────────────────────────────────────────────────────

export type Segment = { text: string; match: boolean };

/**
 * Splits text into plain and matched segments. Ranges are UTF-16 offsets
 * (what JavaScript strings index by); overlapping, unsorted or
 * out-of-bounds ranges are tolerated.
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

// ── Local matching (pages, settings, client actions) ───────────────────────

/** Every word of the query starts a word (or is inside) one of the texts. */
export function matchesQuery(query: string, ...texts: string[]): boolean {
    const words = fold(query).split(/\s+/).filter(Boolean);
    if (words.length === 0) return true;
    const hay = fold(texts.join(' '));
    return words.every((w) => hay.includes(w));
}

// ── Rows ───────────────────────────────────────────────────────────────────

export type SectionKey =
    'recent' | 'best' | SearchType | 'actions' | 'pages' | 'settings';

/**
 * What Messora offers every company, not the company's own records. These
 * match many words, and typing a command or a page and pressing Enter must
 * open that: they come last.
 */
const OFFERED: readonly SearchType[] = ['extensions', 'help_articles'];

/** Sections in display order; the palette renders only non-empty ones. */
export const SECTION_ORDER: readonly SectionKey[] = [
    'recent',
    'best',
    ...SEARCH_TYPES.filter((t) => !OFFERED.includes(t)),
    'pages',
    'settings',
    'actions',
    ...OFFERED,
];

export type Row<T = unknown> = {
    /** Unique within the palette. */
    id: string;
    section: SectionKey;
    payload: T;
};
export type Section<T = unknown> = { key: SectionKey; rows: Row<T>[] };

/**
 * How well a page's or action's own name answers what was typed: 2 when it
 * is the name, 1 when most of the name is typed, 0 otherwise. Such a row
 * comes before the records, so that Enter opens what the person named.
 */
export function namedBy(query: string, label: string): 0 | 1 | 2 {
    const q = fold(query).trim();
    const name = fold(label).trim();
    if (!q) return 0;
    if (q === name) return 2;
    return q.length >= 4 && name.startsWith(q) && q.length * 2 >= name.length
        ? 1
        : 0;
}

/** Flattens sections, in SECTION_ORDER, into the navigable row list. */
export function flatten<T>(sections: Section<T>[]): Row<T>[] {
    const by = new Map(sections.map((s) => [s.key, s.rows]));
    return SECTION_ORDER.flatMap((k) => by.get(k) ?? []);
}

/**
 * The first row of the next (dir 1) or previous (dir -1) section, wrapping
 * around. Shift+Tab inside a section goes to that section's first row
 * first, like a document outline.
 */
export function jumpSection(rows: Row[], active: number, dir: 1 | -1): number {
    const starts: number[] = [];
    rows.forEach((r, i) => {
        if (i === 0 || rows[i - 1]?.section !== r.section) starts.push(i);
    });
    const n = starts.length;
    if (n === 0) return 0;
    const cur = Math.max(0, Math.min(rows.length - 1, active));
    let idx = 0;
    starts.forEach((start, i) => {
        if (start <= cur) idx = i;
    });
    const at = (i: number) => starts[((i % n) + n) % n] ?? 0;
    if (dir === 1) return at(idx + 1);
    if (at(idx) < cur) return at(idx);
    return at(idx - 1);
}

// ── State ──────────────────────────────────────────────────────────────────

export type Status = 'idle' | 'loading' | 'done' | 'error';

export type PaletteState = {
    query: string;
    status: Status;
    results: SearchResults | null;
    /** The request whose answer is wanted; older answers are dropped. */
    seq: number;
    active: number;
    /** The row whose contextual actions are open. */
    context: string | null;
    contextActive: number;
    rateLimited: boolean;
};

export const initialState: PaletteState = {
    query: '',
    status: 'idle',
    results: null,
    seq: 0,
    active: 0,
    context: null,
    contextActive: 0,
    rateLimited: false,
};

export type PaletteAction =
    | { type: 'reset' }
    | { type: 'query'; query: string }
    | { type: 'request'; seq: number }
    | { type: 'success'; seq: number; results: SearchResults }
    | { type: 'failure'; seq: number; rateLimited?: boolean }
    | { type: 'move'; delta: number; count: number }
    | { type: 'set'; index: number }
    | { type: 'jump'; dir: 1 | -1; rows: Row[] }
    | { type: 'openContext'; id: string }
    | { type: 'moveContext'; delta: number; count: number }
    | { type: 'closeContext' };

export function reducer(s: PaletteState, a: PaletteAction): PaletteState {
    switch (a.type) {
        case 'reset':
            return { ...initialState, seq: s.seq };
        case 'query': {
            const query = a.query.slice(0, MAX_QUERY);
            const empty = query.trim() === '';
            return {
                ...s,
                query,
                active: 0,
                context: null,
                rateLimited: false,
                // An empty query shows no hits; its quick actions stay.
                status: empty ? 'idle' : 'loading',
                results: empty
                    ? s.results && { ...s.results, groups: [] }
                    : s.results,
            };
        }
        case 'request':
            return { ...s, seq: a.seq };
        case 'success':
            if (a.seq !== s.seq) return s;
            return {
                ...s,
                status: 'done',
                results: a.results,
                active: 0,
                rateLimited: false,
            };
        case 'failure':
            if (a.seq !== s.seq) return s;
            return { ...s, status: 'error', rateLimited: !!a.rateLimited };
        case 'move':
            if (a.count <= 0) return { ...s, active: 0 };
            return { ...s, active: (s.active + a.delta + a.count) % a.count };
        case 'set':
            return { ...s, active: Math.max(0, a.index) };
        case 'jump':
            return { ...s, active: jumpSection(a.rows, s.active, a.dir) };
        case 'openContext':
            return { ...s, context: a.id, contextActive: 0 };
        case 'moveContext':
            if (a.count <= 0) return s;
            return {
                ...s,
                contextActive: (s.contextActive + a.delta + a.count) % a.count,
            };
        case 'closeContext':
            return { ...s, context: null, contextActive: 0 };
    }
}

// ── Recent searches ────────────────────────────────────────────────────────

export const MAX_RECENT = 6;

/** Adds q to the front of the list (case-insensitive, without duplicates). */
export function pushRecent(
    list: string[],
    q: string,
    max = MAX_RECENT,
): string[] {
    const v = q.trim().slice(0, MAX_QUERY);
    if (v.length < 2) return list;
    const key = fold(v);
    return [v, ...list.filter((x) => fold(x) !== key)].slice(0, max);
}

export function recentKey(userId: string): string {
    return `messora:search:recent:${userId}`;
}

/** Parses stored recents, dropping anything that is not a short string. */
export function parseRecent(raw: string | null): string[] {
    if (!raw) return [];
    try {
        const v: unknown = JSON.parse(raw);
        return Array.isArray(v)
            ? v
                  .filter(
                      (x): x is string =>
                          typeof x === 'string' && x.length <= MAX_QUERY,
                  )
                  .slice(0, MAX_RECENT)
            : [];
    } catch {
        return [];
    }
}

// ── Contextual actions ─────────────────────────────────────────────────────

export type ContextAction = {
    key:
        | 'open'
        | 'openNewTab'
        | 'openConversation'
        | 'openContact'
        | 'addToCampaign'
        | 'sendCampaign'
        | 'copyPhone'
        | 'edit'
        | 'runs'
        | 'newCampaign';
    href?: string;
    /** Text copied to the clipboard instead of navigating. */
    copy?: string;
    newTab?: boolean;
};

const PHONE_RE = /^\+?[\d\s()-]{6,}$/;

/** What can be done with a hit, the first being opening it. */
export function contextActions(
    hit: SearchHit,
    permissions: string[],
): ContextAction[] {
    if (isExternal(hit.url))
        return [{ key: 'openNewTab', href: hit.url, newTab: true }];
    const has = (p: string) => permissions.includes(p);
    const out: ContextAction[] = [{ key: 'open', href: hit.url }];
    const inbox = has('conversations.read') || has('conversations.read_all');
    const phone =
        hit.subtitle && PHONE_RE.test(hit.subtitle) ? hit.subtitle : '';
    switch (hit.type) {
        case 'contacts':
            if (inbox)
                out.push({
                    key: 'openConversation',
                    href: `/inbox?status=all&q=${encodeURIComponent(phone || hit.title)}`,
                });
            if (has('campaigns.create'))
                out.push({
                    key: 'addToCampaign',
                    href: `/campaigns/new?contacts=${encodeURIComponent(hit.id)}`,
                });
            if (phone) out.push({ key: 'copyPhone', copy: phone });
            break;
        case 'conversations':
        case 'messages':
            if (hit.contact_id && has('contacts.read'))
                out.push({
                    key: 'openContact',
                    href: `/contacts/${hit.contact_id}`,
                });
            if (hit.contact_id && has('campaigns.create'))
                out.push({
                    key: 'addToCampaign',
                    href: `/campaigns/new?contacts=${encodeURIComponent(hit.contact_id)}`,
                });
            break;
        case 'groups':
        case 'segments':
            if (has('campaigns.create'))
                out.push({
                    key: 'sendCampaign',
                    href: `/campaigns/new?${hit.type === 'groups' ? 'group' : 'segment'}=${encodeURIComponent(hit.id)}`,
                });
            break;
        case 'phone_numbers': {
            // Without a name the number itself is the title.
            const own = phone || (PHONE_RE.test(hit.title) ? hit.title : '');
            if (own) out.push({ key: 'copyPhone', copy: own });
            break;
        }
        case 'campaigns':
            if (hit.status === 'draft' && has('campaigns.create'))
                out.push({ key: 'edit', href: `/campaigns/${hit.id}/edit` });
            break;
        case 'automations':
            out.push({ key: 'runs', href: `/automations/${hit.id}/runs` });
            break;
        case 'templates':
            if (has('campaigns.create'))
                out.push({ key: 'newCampaign', href: '/campaigns/new' });
            break;
    }
    out.push({ key: 'openNewTab', href: hit.url, newTab: true });
    return out;
}
