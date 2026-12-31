import type { Schemas } from '@/lib/types';

/**
 * The choices of the numbers open to a ClickFix connection
 * (docs/CLICKFIX.md §6). Free of React, so it can be unit-tested.
 */

export type Owner = Schemas['AutomaticReplyOwner'];
export type NumberChoice = { id: string; ai: Owner; automations: Owner };

export const OWNERS: Owner[] = ['messora', 'clickfix', 'off'];

/** The parameters of a connect request (OAuth 2.1 code with PKCE). */
export const CONNECT_PARAMS = [
    'response_type',
    'client_id',
    'redirect_uri',
    'state',
    'code_challenge',
    'code_challenge_method',
    'organization_id',
    'organization_name',
] as const;

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/**
 * The connect request an address holds: the whole one, or the id of the one
 * Messora kept while the extension was being installed.
 */
export function connectRequest(
    sp: Record<string, string | string[] | undefined>,
): Schemas['ClickfixConnectRequest'] {
    const one = (k: string) => {
        const v = sp[k];
        return Array.isArray(v) ? v[0] : v;
    };
    const kept = one('request');
    if (kept && UUID.test(kept)) return { request_id: kept };
    const out: Record<string, string> = {};
    for (const k of CONNECT_PARAMS) {
        const v = one(k);
        if (v) out[k] = v.slice(0, 1000);
    }
    return out;
}

/** The address that opens the same request again. */
export function connectAddress(
    request: Schemas['ClickfixConnectRequest'],
): string {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(request))
        if (v) q.set(k === 'request_id' ? 'request' : k, v);
    return `/connect/clickfix?${q.toString()}`;
}

/** The choices of numbers that are open already. */
export const choicesOf = (
    numbers: Schemas['ConnectionNumber'][],
): NumberChoice[] =>
    numbers.map((n) => ({
        id: n.id,
        ai: n.ai_replies,
        automations: n.automations,
    }));

export const toRequest = (
    list: NumberChoice[],
): Schemas['ClickfixNumberChoice'][] =>
    list.map((c) => ({
        id: c.id,
        ai_replies: c.ai,
        automations: c.automations,
    }));

/** Opens or closes a number; a newly opened one stays with Messora. */
export function toggle(
    list: NumberChoice[],
    id: string,
    open: boolean,
): NumberChoice[] {
    const rest = list.filter((c) => c.id !== id);
    if (!open) return rest;
    return list.some((c) => c.id === id)
        ? list
        : [...list, { id, ai: 'messora', automations: 'messora' }];
}

export const sameChoices = (a: NumberChoice[], b: NumberChoice[]) =>
    a.length === b.length &&
    a.every((x) =>
        b.some(
            (y) =>
                x.id === y.id &&
                x.ai === y.ai &&
                x.automations === y.automations,
        ),
    );
