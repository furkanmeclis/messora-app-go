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
 *   are retried later and do not occupy the in-flight window, so they are
 *   neither in flight nor done.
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
    const done = Object.values(bar).reduce((a, b) => a + b, cancelled);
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
        deferred: n('deferred') + n('recipients_retry'),
        inFlight: n('pending') + n('sending'),
        waiting: n('recipients_pending'),
        bar,
        done: Math.min(done, recipients),
        percent:
            recipients > 0
                ? Math.min(100, Math.round((done / recipients) * 100))
                : 0,
    };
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
