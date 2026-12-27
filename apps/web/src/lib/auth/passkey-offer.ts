/**
 * The panel's one-time offer to add a passkey after a sign-in with a
 * password (docs/SIGN_IN.md). Pure, so it can be unit-tested.
 */

/** Set by the sign-in, removed when the offer is shown. */
export const PASSKEY_OFFER_COOKIE = 'messora_passkey_offer';

/** The people (ids) who saw the offer in this browser, malformed data dropped. */
export function readOffered(raw: string | null): string[] {
    try {
        const v: unknown = JSON.parse(raw ?? '[]');
        return Array.isArray(v)
            ? v.filter((x): x is string => typeof x === 'string').slice(-20)
            : [];
    } catch {
        return [];
    }
}

export function withOffered(seen: string[], userId: string): string[] {
    return [...seen.filter((u) => u !== userId), userId].slice(-20);
}
