import type { Schemas } from '@/api/client';
import { roundOf } from '@/features/campaigns/round';
import type { Segment } from '@/ui/charts';

export type OpsOverview = Schemas['OpsOverview'];
export type OpsCampaign = Schemas['OpsCampaign'];
export type OpsPulse = Schemas['OpsPulse'];
/**
 * The sections the app reads. The hourly `activity` is left out: the home
 * shows the week's figures (`pulse`) instead.
 */
export type OpsSection =
    'campaigns' | 'conversations' | 'automations' | 'alerts' | 'pulse';

export const OPS_SECTIONS: readonly OpsSection[] = [
    'campaigns',
    'conversations',
    'automations',
    'alerts',
    'pulse',
];

type Counts = Record<string, number>;

/**
 * What happened to a campaign's recipients so far (the panel's
 * lib/campaign-counts.ts summarize): done and percent are of the current
 * round, without the people who wait for a later try.
 */
export function summarize(counts: Counts, total: number) {
    const n = (k: string) => counts[k] ?? 0;
    const recipients = Math.max(n('recipients'), total);
    const skipped = n('recipients_skipped') + n('skipped');
    const cancelled = n('recipients_cancelled') + n('cancelled');
    const delivered = n('delivered');
    const read = n('read');
    const sent = n('sent');
    // A withheld message counts as failed, its person waits.
    const failed = Math.min(n('failed'), counts.a_failed ?? n('failed'));
    const unknown = n('unknown');
    const done =
        skipped + cancelled + sent + delivered + read + failed + unknown;
    const r = roundOf(counts, recipients, done);
    return {
        recipients,
        skipped,
        sent,
        delivered,
        read,
        failed,
        unknown,
        done: r.done,
        round: r.size,
        waiting: r.waiting,
        percent: r.percent,
        resendsOnly: r.resendsOnly,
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
    progress?: unknown;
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
        progress:
            e.progress && typeof e.progress === 'object'
                ? (e.progress as OpsCampaign['progress'])
                : prev.progress,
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
