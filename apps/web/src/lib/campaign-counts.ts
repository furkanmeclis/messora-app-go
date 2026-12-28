export type Counts = Record<string, number>;

/**
 * Aggregates a campaign's counters, the same way on every page.
 *
 * - sent, delivered, read, failed: people, cumulative (the a_* counters):
 *   who has read it was also delivered to and sent to. Sent is what Meta
 *   accepted, so a message that failed afterwards is in both.
 * - bar: where each recipient's message is now; every person is in one
 *   part only, so the parts add up to done.
 * - skipped: recipients skipped when they were collected plus messages
 *   consent stopped right before sending (message status "skipped").
 * - deferred: messages Meta withheld for ecosystem health (131049); they
 *   are retried about a day later, so they are neither in flight, pending
 *   nor failed.
 * - pending: everybody else who is not done; done, pending and deferred add
 *   up to the recipients.
 * - round, percent: the current sending round, without the people who wait
 *   for a later try (the API's Campaign.progress). 100 only when nobody is
 *   pending.
 * - resendsOnly: the sending is over, only those later tries are left.
 */
export function summarize(counts: Counts, total: number) {
    const n = (k: string) => counts[k] ?? 0;
    const recipients = Math.max(n('recipients'), total);
    const bar = {
        read: n('read'),
        delivered: n('delivered'),
        sent: n('sent'),
        unknown: n('unknown'),
        // A withheld message counts as failed, its person waits (deferred).
        failed: Math.min(n('failed'), counts.a_failed ?? n('failed')),
        skipped: n('recipients_skipped') + n('skipped'),
    };
    const cancelled = n('recipients_cancelled') + n('cancelled');
    const done = Math.min(
        Object.values(bar).reduce((a, b) => a + b, cancelled),
        recipients,
    );
    const deferred = Math.min(
        n('deferred') + n('recipients_retry'),
        recipients - done,
    );
    const pending = recipients - done - deferred;
    const round = done + pending;
    return {
        recipients,
        skipped: bar.skipped,
        cancelled,
        sent: counts.a_sent ?? bar.sent + bar.delivered + bar.read,
        delivered: counts.a_delivered ?? bar.delivered + bar.read,
        read: counts.a_read ?? bar.read,
        replied: n('a_replied'),
        failed: counts.a_failed ?? bar.failed,
        unknown: bar.unknown,
        held: n('held'),
        deferred,
        pending,
        resendsOnly: pending === 0 && deferred > 0,
        inFlight: n('pending') + n('sending'),
        waiting: n('recipients_pending'),
        bar,
        done,
        round,
        percent:
            recipients === 0
                ? 0
                : pending === 0
                  ? 100
                  : Math.min(99, Math.floor((done / round) * 100)),
    };
}

/** Sending is over and only later tries are left, although it still runs. */
export function resendsWaiting(c: {
    status: string;
    counts: Counts;
    total_recipients: number;
}): boolean {
    return (
        c.status === 'running' &&
        summarize(c.counts, c.total_recipients).resendsOnly
    );
}

/** The next try, when it is still ahead (a paused campaign's may be past). */
export function nextRetry(
    at: string | null | undefined,
    now = Date.now(),
): string | null {
    return at && Date.parse(at) > now ? at : null;
}

/** a / b, or null when there is nothing to compare with. */
export function ratio(a: number, b: number): number | null {
    return b > 0 ? a / b : null;
}

/**
 * A sending rate in the unit people can picture: per second, below one
 * per second per minute, below one per minute per hour.
 */
export function rateParts(perSecond: number): {
    value: number;
    digits: number;
    unit: 'ratePerSecond' | 'ratePerMinute' | 'ratePerHour';
} {
    const [value, unit] =
        perSecond <= 0 || perSecond >= 1
            ? ([Math.max(0, perSecond), 'ratePerSecond'] as const)
            : perSecond * 60 >= 1
              ? ([perSecond * 60, 'ratePerMinute'] as const)
              : ([perSecond * 3600, 'ratePerHour'] as const);
    return { value, digits: value < 10 ? 1 : 0, unit };
}

/**
 * How a cost reads: "unknown" when nobody has a price, "atLeast" when some
 * recipients have none. A missing price must never look like zero.
 */
export function costState(
    priced: number,
    unpriced: number,
): 'exact' | 'atLeast' | 'unknown' {
    if (unpriced <= 0) return 'exact';
    return priced > 0 ? 'atLeast' : 'unknown';
}

const HOUR = 3_600_000;

/**
 * Hourly points for a time axis. The API leaves hours without any event
 * out; the line has to fall to zero there instead of joining both sides,
 * and it starts from zero, so that a single hour shows as well.
 */
export function withQuietHours<T extends { hour: string }>(
    points: T[],
    empty: Omit<T, 'hour'>,
): (T & { at: number })[] {
    const out: (T & { at: number })[] = [];
    const quiet = (at: number) =>
        out.push({
            ...empty,
            hour: new Date(at).toISOString(),
            at,
        } as T & { at: number });
    for (const p of points) {
        const at = Date.parse(p.hour);
        const last = out.at(-1)?.at;
        if (last === undefined) quiet(at - HOUR);
        else if (at - last > HOUR) {
            quiet(last + HOUR);
            if (at - last > 2 * HOUR) quiet(at - HOUR);
        }
        out.push({ ...p, at });
    }
    return out;
}

/** What else the pause notice says about a reason, if anything. */
export function pauseHint(c: {
    paused_reason?: string | null;
    resume_at?: string | null;
}): 'resumesAfterReconnect' | 'contactLimitHint' | null {
    if (c.paused_reason === 'contact_limit') return 'contactLimitHint';
    if (c.paused_reason === 'channel_disconnected' && !c.resume_at)
        return 'resumesAfterReconnect';
    return null;
}
