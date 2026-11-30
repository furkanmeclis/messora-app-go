/**
 * Company data requests (export, anonymization, deletion): the pure rules
 * the panel and the platform admin panel share. Unit-tested.
 */

export type DataRequestKind = 'export' | 'anonymize' | 'delete';

export const DATA_REQUEST_KINDS: DataRequestKind[] = [
    'export',
    'anonymize',
    'delete',
];

export const DATA_REQUEST_STATUSES = [
    'pending_approval',
    'queued',
    'running',
    'cooling_off',
    'ready',
    'completed',
    'rejected',
    'cancelled',
    'failed',
    'expired',
] as const;

export type DataRequestStatus = (typeof DATA_REQUEST_STATUSES)[number];

export type StatusTone = 'waiting' | 'active' | 'done' | 'bad' | 'muted';

/** How a status is shown: waiting for someone, working, done, bad, over. */
export function statusTone(s: string): StatusTone {
    switch (s) {
        case 'pending_approval':
        case 'cooling_off':
            return 'waiting';
        case 'queued':
        case 'running':
            return 'active';
        case 'ready':
        case 'completed':
            return 'done';
        case 'rejected':
        case 'failed':
            return 'bad';
        default:
            return 'muted';
    }
}

/** A request that is still open (counts against "one open per kind"). */
export function isOpen(s: string): boolean {
    return ['pending_approval', 'queued', 'running', 'cooling_off'].includes(s);
}

type Declaration = { key: string; text_tr: string; text_en: string };

/** A declaration's text in the screen's language. */
export function declarationText(d: Declaration, locale: string): string {
    return locale === 'tr' ? d.text_tr : d.text_en;
}

/** Every declaration of the kind is ticked. */
export function allAccepted(
    declarations: readonly Declaration[],
    accepted: ReadonlySet<string>,
): boolean {
    return (
        declarations.length > 0 &&
        declarations.every((d) => accepted.has(d.key))
    );
}

/** The kinds that can be requested now (no open request of that kind). */
export function requestableKinds(
    requests: readonly { kind: string; status: string }[],
): DataRequestKind[] {
    return DATA_REQUEST_KINDS.filter(
        (k) => !requests.some((r) => r.kind === k && isOpen(r.status)),
    );
}
