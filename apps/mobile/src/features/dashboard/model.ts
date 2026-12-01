import type { Schemas } from '@/api/client';
import type { Segment } from '@/ui/charts';

export type OpsOverview = Schemas['OpsOverview'];
export type OpsCampaign = Schemas['OpsCampaign'];
export type OpsSection =
    'campaigns' | 'conversations' | 'activity' | 'automations' | 'alerts';

export const OPS_SECTIONS: readonly OpsSection[] = [
    'campaigns',
    'conversations',
    'activity',
    'automations',
    'alerts',
];

type Counts = Record<string, number>;

/**
 * What happened to a campaign's recipients so far (the panel's
 * lib/campaign-counts.ts summarize).
 */
export function summarize(counts: Counts, total: number) {
    const n = (k: string) => counts[k] ?? 0;
    const recipients = Math.max(n('recipients'), total);
    const skipped = n('recipients_skipped') + n('skipped');
    const cancelled = n('recipients_cancelled') + n('cancelled');
    const delivered = n('delivered');
    const read = n('read');
    const sent = n('sent');
    const failed = n('failed');
    const unknown = n('unknown');
    const done =
        skipped + cancelled + sent + delivered + read + failed + unknown;
    return {
        recipients,
        skipped,
        sent,
        delivered,
        read,
        failed,
        unknown,
        done: Math.min(done, recipients),
        percent:
            recipients > 0
                ? Math.min(100, Math.round((done / recipients) * 100))
                : 0,
    };
}

export type ProgressLabels = Record<
    'read' | 'delivered' | 'sent' | 'unknown' | 'failed' | 'skipped',
    string
>;

/** The stacked bar's segments, in the panel's order. */
export function progressSegments(
    s: ReturnType<typeof summarize>,
    labels: ProgressLabels,
): Segment[] {
    return [
        { label: labels.read, value: s.read, tone: 'success' as const },
        { label: labels.delivered, value: s.delivered, tone: 'ai' as const },
        { label: labels.sent, value: s.sent, tone: 'primary' as const },
        { label: labels.unknown, value: s.unknown, tone: 'warning' as const },
        { label: labels.failed, value: s.failed, tone: 'danger' as const },
        {
            label: labels.skipped,
            value: s.skipped,
            tone: 'textMuted' as const,
        },
    ].filter((x) => x.value > 0);
}

export type CampaignEvent = {
    campaign_id?: unknown;
    status?: unknown;
    counts?: unknown;
    rate?: unknown;
    eta_seconds?: unknown;
    paused_reason?: unknown;
    resume_at?: unknown;
};

/**
 * Applies a campaign event (campaign.updated / campaign.progress) to the
 * list; `refetch` when the section must be read again (a new campaign or
 * a change of state, which moves the counts by state).
 */
export function applyCampaign(
    list: OpsCampaign[],
    e: CampaignEvent,
): { list: OpsCampaign[]; refetch: boolean } {
    const id = typeof e.campaign_id === 'string' ? e.campaign_id : '';
    const i = list.findIndex((c) => c.id === id);
    if (i < 0) return { list, refetch: true };
    const prev = list[i]!;
    const status =
        typeof e.status === 'string'
            ? (e.status as OpsCampaign['status'])
            : prev.status;
    const counts =
        e.counts && typeof e.counts === 'object'
            ? (e.counts as Counts)
            : prev.counts;
    const next: OpsCampaign = {
        ...prev,
        status,
        counts,
        send_rate: typeof e.rate === 'number' ? e.rate : prev.send_rate,
        eta_seconds:
            status === 'running'
                ? typeof e.eta_seconds === 'number'
                    ? e.eta_seconds
                    : prev.eta_seconds
                : null,
        paused_reason:
            typeof e.paused_reason === 'string' ? e.paused_reason : null,
        resume_at: typeof e.resume_at === 'string' ? e.resume_at : null,
        spam_errors:
            (counts.a_err_131048 ?? 0) +
            (counts.a_err_131049 ?? 0) +
            (counts.a_err_131050 ?? 0),
    };
    const out = list.slice();
    out[i] = next;
    return { list: out, refetch: status !== prev.status };
}

/** Whether something is sending right now (polling fallback). */
export function isSending(o: OpsOverview | undefined): boolean {
    return (
        o?.campaigns?.active.some(
            (c) => c.status === 'running' || c.status === 'preparing',
        ) ?? false
    );
}

/** Messages per hour of the last 24 hours, every hour present. */
export function activitySeries(
    hours: Schemas['OpsActivityHour'][],
    now: Date,
    intl: string,
): {
    outbound: { label: string; value: number }[];
    inbound: { label: string; value: number }[];
} {
    const byHour = new Map<number, Schemas['OpsActivityHour']>();
    for (const h of hours) {
        const t = new Date(h.hour);
        t.setMinutes(0, 0, 0);
        byHour.set(t.getTime(), h);
    }
    const end = new Date(now);
    end.setMinutes(0, 0, 0);
    const fmt = new Intl.DateTimeFormat(intl, { hour: '2-digit' });
    const outbound: { label: string; value: number }[] = [];
    const inbound: { label: string; value: number }[] = [];
    for (let i = 23; i >= 0; i--) {
        const at = end.getTime() - i * 3_600_000;
        const h = byHour.get(at);
        const label = fmt.format(new Date(at));
        outbound.push({ label, value: h?.outbound ?? 0 });
        inbound.push({ label, value: h?.inbound ?? 0 });
    }
    return { outbound, inbound };
}

/** "2 h 5 min", "45 s": a short duration. */
export function formatDuration(
    seconds: number,
    units: { h: string; m: string; s: string },
): string {
    const s = Math.max(0, Math.round(seconds));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    if (h > 0) return `${h} ${units.h} ${m} ${units.m}`;
    if (m > 0) return `${m} ${units.m}`;
    return `${s} ${units.s}`;
}

/** Waiting time since a moment ("12 min", "3 h", "2 d"). */
export function waitingFor(
    iso: string,
    now: number,
    units: { m: string; h: string; d: string },
): string {
    const mins = Math.max(
        0,
        Math.floor((now - new Date(iso).getTime()) / 60_000),
    );
    if (mins < 60) return `${mins} ${units.m}`;
    const h = Math.floor(mins / 60);
    if (h < 48) return `${h} ${units.h}`;
    return `${Math.floor(h / 24)} ${units.d}`;
}
