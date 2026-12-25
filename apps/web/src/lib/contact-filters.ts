// The contact list's filters: from the address, to the address, to the API.
import { isConsentStatus } from './consent.ts';
import type { Schemas } from './types';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const KEYS = [
    'q',
    'tag_id',
    'group_id',
    'segment_id',
    'marketing_consent',
    'service_consent',
    'opted_out',
    'reachability',
    'ai_profile',
    'import_id',
] as const;

/** Empty strings are "no filter". */
export type ContactFilterState = Record<(typeof KEYS)[number], string>;
export type ContactFilterKey = Exclude<keyof ContactFilterState, 'q'>;

function valid(key: keyof ContactFilterState, v: string): boolean {
    switch (key) {
        case 'q':
            return true;
        case 'marketing_consent':
        case 'service_consent':
            return isConsentStatus(v);
        case 'opted_out':
            return v === 'true' || v === 'false';
        case 'reachability':
            return v === 'meta_marketing_stopped' || v === 'undeliverable';
        case 'ai_profile':
            return v === 'true';
        default:
            return UUID.test(v);
    }
}

/** The filters of an address; unknown values count as "no filter". */
export function parseContactFilters(sp: URLSearchParams): ContactFilterState {
    const out = {} as ContactFilterState;
    for (const k of KEYS) {
        const v = (sp.get(k) ?? '').trim().slice(0, 100);
        out[k] = v && valid(k, v) ? v : '';
    }
    return out;
}

/** The parameters of these filters: the same in the address and the API. */
export function contactParams(f: ContactFilterState): URLSearchParams {
    const p = new URLSearchParams();
    for (const k of KEYS) if (f[k]) p.set(k, f[k]);
    return p;
}

/** The filters that are on, without the search, which shows itself. */
export function activeContactFilters(
    f: ContactFilterState,
): ContactFilterKey[] {
    return KEYS.filter((k): k is ContactFilterKey => k !== 'q' && f[k] !== '');
}

/** The filters as the bulk API takes them. */
export function contactBulkFilter(
    f: ContactFilterState,
): NonNullable<Schemas['ContactBulkRequest']['filter']> {
    const { opted_out, ai_profile, ...rest } = f;
    return {
        ...Object.fromEntries(Object.entries(rest).filter(([, v]) => v)),
        ...(opted_out ? { opted_out: opted_out === 'true' } : {}),
        ...(ai_profile ? { ai_profile: true } : {}),
    };
}
