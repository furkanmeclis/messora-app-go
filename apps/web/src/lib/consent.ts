import type { Schemas } from './types';

/**
 * Consent vocabulary shared by contacts, campaigns, inbox and settings.
 * Mirrors apps/backend/internal/modules/consent (docs/CONSENT.md); pure, so it can be
 * unit tested.
 */

export type ConsentStatus = Schemas['ConsentStatus'];
export type ConsentCategory = 'marketing' | 'service';
export type PreflightReason = Schemas['PreflightReason']['reason'];
/** Also a contact deleted while the message waited. */
export type SkipReason = PreflightReason | 'contact_deleted';

export const CONSENT_STATUSES: ConsentStatus[] = [
    'opted_in',
    'unknown',
    'opt_out_requested',
    'opted_out',
    'resubscribed',
];

export const CONSENT_CATEGORIES: ConsentCategory[] = ['marketing', 'service'];

/** Why consent keeps a message from a contact (campaign skip reasons too). */
export const CONSENT_REASONS: SkipReason[] = [
    'contact_deleted',
    'opted_out',
    'meta_marketing_stopped',
    'undeliverable',
    'opt_out_requested',
    'consent_unknown',
    'replied_after_opt_out',
    'authentication_needs_phone',
    'no_whatsapp_id',
    'iys_required',
    'iys_ret',
    'iys_unknown',
    'iys_unavailable',
    'iys_no_consent',
];

export function isConsentStatus(v: unknown): v is ConsentStatus {
    return CONSENT_STATUSES.includes(v as ConsentStatus);
}

export function isConsentReason(v: unknown): v is SkipReason {
    return CONSENT_REASONS.includes(v as SkipReason);
}

/**
 * Whether a permission for the category would take back a refusal, or a
 * request to stop. The team then writes down how it was given.
 */
export function overridesRefusal(
    consent: Record<ConsentCategory, { status: ConsentStatus }>,
    category: ConsentCategory | 'all',
): boolean {
    return CONSENT_CATEGORIES.some(
        (k) =>
            (category === 'all' || category === k) &&
            ['opted_out', 'opt_out_requested'].includes(consent[k].status),
    );
}

/** The badge tone of a status: may receive, unclear, or blocked. */
export function statusTone(
    s: ConsentStatus,
): 'ok' | 'neutral' | 'warn' | 'bad' {
    switch (s) {
        case 'opted_in':
        case 'resubscribed':
            return 'ok';
        case 'opt_out_requested':
            return 'warn';
        case 'opted_out':
            return 'bad';
        default:
            return 'neutral';
    }
}

/**
 * Who said "no" (opted out, stopped marketing in WhatsApp or asked to stop),
 * as opposed to contacts blocked for other reasons (undeliverable number,
 * unknown consent under a blocking policy).
 */
export function refusedCount(reasons: { reason: string; count: number }[]) {
    return reasons
        .filter(
            (r) =>
                r.reason === 'opted_out' ||
                r.reason === 'meta_marketing_stopped' ||
                r.reason === 'opt_out_requested',
        )
        .reduce((sum, r) => sum + r.count, 0);
}

/** Puts hard blocks first, then the larger groups. */
export function sortReasons<T extends { count: number; hard: boolean }>(
    list: T[],
): T[] {
    return [...list].sort(
        (a, b) => Number(b.hard) - Number(a.hard) || b.count - a.count,
    );
}

/** Cleans a keyword list: trimmed, without blanks or repeats (any case). */
export function cleanKeywords(list: string[]): string[] {
    const out: string[] = [];
    const seen = new Set<string>();
    for (const raw of list) {
        const w = raw.trim();
        const key = w.toLocaleLowerCase();
        if (!w || seen.has(key)) continue;
        seen.add(key);
        out.push(w);
    }
    return out;
}
