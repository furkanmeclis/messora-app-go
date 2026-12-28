/**
 * How far a campaign's current sending round is, from its counters (the
 * API's Campaign.progress, which older servers do not send). The people Meta
 * put off are tried again about a day later: they are `waiting`, neither
 * pending nor done, and do not hold the percentage back. done, pending and
 * waiting add up to the total.
 */
export type Round = {
    total: number;
    done: number;
    pending: number;
    waiting: number;
    /** done + pending. */
    size: number;
    /** 0…100; 100 only when nobody is pending. */
    percent: number;
    /** The sending is over, only later tries are left. */
    resendsOnly: boolean;
};

export function roundOf(
    counts: Record<string, number>,
    recipients: number,
    /** Who is done, for counters without a_pending. */
    fallback: number,
): Round {
    const n = (k: string) => Math.max(0, Number(counts[k] ?? 0) || 0);
    const total = Math.max(recipients, 0);
    const collected = counts.recipients === undefined ? total : n('recipients');
    const done = Math.min(
        total,
        counts.a_pending === undefined
            ? fallback
            : Math.max(0, collected - n('a_pending')),
    );
    const waiting = Math.min(
        n('recipients_retry') + n('deferred'),
        total - done,
    );
    const pending = total - done - waiting;
    const size = done + pending;
    return {
        total,
        done,
        pending,
        waiting,
        size,
        percent:
            total === 0
                ? 0
                : pending === 0
                  ? 100
                  : Math.min(99, Math.floor((done / size) * 100)),
        resendsOnly: pending === 0 && waiting > 0,
    };
}

/** The next try, when it is still ahead (a paused campaign's may be past). */
export function nextRetry(
    at: string | null | undefined,
    now = Date.now(),
): string | null {
    return at && Date.parse(at) > now ? at : null;
}
