import type { Schemas } from '@/lib/types';

/**
 * What the campaign page's recipient list shows, as query parameters: Back
 * from a contact, a reload or a shared link opens the same list.
 */

export const STATUS_FILTERS = [
    'sent',
    'delivered',
    'read',
    'failed',
    'pending',
    'replied',
    'read_no_reply',
    'positive',
    'negative',
    'neutral',
    'opted_out',
    'rejected',
    'blocked',
    'unknown',
    'cancelled',
    'temporary',
    'ecosystem_limit',
    'undeliverable',
    'permanent',
    'never_sent',
    'user_stopped_marketing',
    'blocked_by_consent',
] as const;

export const DEFAULT_SORT = '-created';
export const DEFAULT_LIMIT = 50;

export type RecipientsView = {
    q: string;
    statuses: string[];
    /** Tag, group, segment, contact type and attribute. */
    adv: Schemas['CampaignRecipientFilter'];
    sort: string;
    page: number;
    limit: number;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const IDS = {
    tag: 'tag_id',
    group: 'group_id',
    segment: 'segment_id',
} as const;
const PARAMS = [
    'q',
    'status',
    'tag',
    'group',
    'segment',
    'type',
    'attr',
    'value',
    'sort',
    'page',
    'limit',
];

export function readRecipientsView(p: {
    get: (key: string) => string | null;
}): RecipientsView {
    const adv: RecipientsView['adv'] = {};
    for (const [param, key] of Object.entries(IDS)) {
        const v = p.get(param);
        if (v && UUID.test(v)) adv[key as (typeof IDS)[keyof typeof IDS]] = v;
    }
    const type = p.get('type');
    if (type) adv.contact_type = type.slice(0, 60);
    const attr = p.get('attr');
    if (attr) {
        adv.attr_key = attr.slice(0, 100);
        adv.attr_value = (p.get('value') ?? '').slice(0, 200);
    }
    const whole = (key: string, fallback: number, max: number) => {
        const v = Number(p.get(key));
        return Number.isInteger(v) && v > 0 && v <= max ? v : fallback;
    };
    const sort = p.get('sort') ?? '';
    return {
        q: (p.get('q') ?? '').slice(0, 100),
        statuses: (p.get('status') ?? '')
            .split(',')
            .filter((s) => STATUS_FILTERS.some((x) => x === s)),
        adv,
        sort: /^-?[a-z_]{1,30}$/.test(sort) ? sort : DEFAULT_SORT,
        page: whole('page', 1, 1_000_000),
        limit: whole('limit', DEFAULT_LIMIT, 200),
    };
}

/** The query string with this view; other parameters stay. */
export function recipientsQuery(current: string, v: RecipientsView): string {
    const p = new URLSearchParams(current);
    for (const key of PARAMS) p.delete(key);
    if (v.q.trim()) p.set('q', v.q.trim());
    if (v.statuses.length) p.set('status', v.statuses.join(','));
    for (const [param, key] of Object.entries(IDS)) {
        const id = v.adv[key as (typeof IDS)[keyof typeof IDS]];
        if (id) p.set(param, id);
    }
    if (v.adv.contact_type) p.set('type', v.adv.contact_type);
    if (v.adv.attr_key) {
        p.set('attr', v.adv.attr_key);
        p.set('value', v.adv.attr_value ?? '');
    }
    if (v.sort !== DEFAULT_SORT) p.set('sort', v.sort);
    if (v.page > 1) p.set('page', String(v.page));
    if (v.limit !== DEFAULT_LIMIT) p.set('limit', String(v.limit));
    return p.toString();
}
