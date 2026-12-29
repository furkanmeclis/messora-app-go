import { Badge } from '@/components/ui/badge';
import { useFormatDateTime } from '@/components/display-preferences';
import { useNumbers, useT } from '@/i18n/client';
import { toneOf } from './[id]/analysis-parts';
import type { Numbers } from '@/i18n/numbers';
import type { Translate } from '@/i18n/translate';
import type { CampaignStatus } from '@/lib/types';
import { CAMPAIGN_STATUS_ICON, FallbackStatusIcon } from '@/lib/status-icons';
import { cn } from '@/lib/utils';
import {
    costState,
    nextRetry,
    rateParts,
    summarize,
    type Counts,
} from '@/lib/campaign-counts';
import { isConsentReason } from '@/lib/consent';
import type { Schemas } from '@/lib/types';

export const CAMPAIGN_STATUSES: CampaignStatus[] = [
    'draft',
    'scheduled',
    'preparing',
    'running',
    'paused',
    'paused_limit',
    'completed',
    'cancelled',
    'failed',
];

const STATUS_VARIANT: Record<
    CampaignStatus,
    'default' | 'secondary' | 'destructive' | 'outline'
> = {
    draft: 'outline',
    scheduled: 'outline',
    preparing: 'default',
    running: 'default',
    paused: 'secondary',
    paused_limit: 'secondary',
    completed: 'secondary',
    cancelled: 'outline',
    failed: 'destructive',
};

function isStatus(s: string): s is CampaignStatus {
    return s in STATUS_VARIANT;
}

export function statusLabel(t: Translate, s: string): string {
    return isStatus(s) ? t(`campaigns.statuses.${s}`) : s;
}

function StatusIcon({ status }: { status: string }) {
    const Icon = CAMPAIGN_STATUS_ICON[status] ?? FallbackStatusIcon;
    return (
        <Icon
            className={cn('size-3', status === 'preparing' && 'animate-spin')}
            aria-hidden
        />
    );
}

export function CampaignStatusBadge({
    status,
    resendsOnly = false,
}: {
    status: string;
    /** Sending is over, later tries are left (resendsWaiting). */
    resendsOnly?: boolean;
}) {
    const t = useT();
    if (resendsOnly)
        return (
            <Badge
                variant="secondary"
                data-testid="campaign-status"
                data-status={status}
                data-resends-only
                className="gap-1"
            >
                <StatusIcon status="paused_limit" />
                {t('campaigns.resends.status')}
            </Badge>
        );
    return (
        <Badge
            variant={isStatus(status) ? STATUS_VARIANT[status] : 'outline'}
            data-testid="campaign-status"
            data-status={status}
            className="gap-1"
        >
            <StatusIcon status={status} />
            {statusLabel(t, status)}
        </Badge>
    );
}

export {
    ratio,
    resendsWaiting,
    summarize,
    type Counts,
} from '@/lib/campaign-counts';

const SEGMENTS = [
    'read',
    'delivered',
    'sent',
    'unknown',
    'failed',
    'skipped',
] as const;

/** Stacked bar of what happened to the recipients so far. */
export function CampaignProgress({
    counts,
    total,
    compact,
    label,
    nextRetryAt,
}: {
    counts: Counts;
    total: number;
    compact?: boolean;
    label: string;
    /** When the first person Meta put off is tried again, if known. */
    nextRetryAt?: string | null;
}) {
    const t = useT();
    const { number: fmt, percent } = useNumbers();
    const s = summarize(counts, total);
    return (
        <div className="space-y-1">
            <div
                role="progressbar"
                aria-label={label}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={s.percent}
                aria-valuetext={t('campaigns.progressValue', {
                    percent: s.percent,
                    done: s.done,
                    total: s.round,
                })}
                className={`flex w-full overflow-hidden rounded-full bg-muted ${compact ? 'h-1.5' : 'h-3'}`}
            >
                {s.round > 0 &&
                    SEGMENTS.map((key) => {
                        const v = s.bar[key];
                        if (!v) return null;
                        return (
                            <div
                                key={key}
                                style={{
                                    background: toneOf(key).color,
                                    width: `${(v / s.round) * 100}%`,
                                }}
                                title={`${t(`campaigns.segments.${key}`)}: ${fmt(v)}`}
                            />
                        );
                    })}
            </div>
            <div className="flex justify-between text-xs text-muted-foreground">
                <span>
                    {t(
                        s.skipped > 0
                            ? 'campaigns.processedSkipped'
                            : 'campaigns.processed',
                        {
                            done: fmt(s.done),
                            total: fmt(s.round),
                            skipped: fmt(s.skipped),
                        },
                    )}
                </span>
                <span>{percent(s.percent / 100, 0)}</span>
            </div>
            <ResendNote
                count={s.deferred}
                nextRetryAt={nextRetryAt}
                compact={compact}
            />
            {!compact && (
                <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    {SEGMENTS.map((key) => (
                        <li key={key} className="flex items-center gap-1">
                            <span
                                aria-hidden
                                className="inline-block size-2 rounded-full"
                                style={{ background: toneOf(key).color }}
                            />
                            {t(`campaigns.segments.${key}`)}
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}

/** The people Meta put off: how many, when they are tried again and why. */
function ResendNote({
    count,
    nextRetryAt,
    compact,
}: {
    count: number;
    nextRetryAt?: string | null;
    compact?: boolean;
}) {
    const t = useT();
    const formatDateTime = useFormatDateTime();
    if (count === 0) return null;
    const at = nextRetry(nextRetryAt);
    return (
        <p
            className="text-xs text-muted-foreground"
            data-testid="campaign-retry"
            title={compact ? t('campaigns.resends.why') : undefined}
        >
            <span className="font-medium text-foreground">
                {t('campaigns.resends.count', { count })}
            </span>
            {at &&
                ` · ${t('campaigns.resends.next', { at: formatDateTime(at) })}`}
            {!compact && (
                <span className="block">{t('campaigns.resends.why')}</span>
            )}
        </p>
    );
}

/** Describes an audience for lists and the review step. */
export function audienceLabel(
    t: Translate,
    a: Record<string, unknown>,
    names: Record<string, string> = {},
): string {
    if (a.all) return t('campaigns.audience.all');
    if (Array.isArray(a.contact_ids))
        return t('campaigns.audience.contacts', {
            count: a.contact_ids.length,
        });
    if (typeof a.segment_id === 'string')
        return t('campaigns.audience.segment', {
            name: names[a.segment_id] ?? t('campaigns.audience.savedSegment'),
        });
    if (typeof a.group_id === 'string')
        return t('campaigns.audience.group', {
            name: names[a.group_id] ?? t('campaigns.audience.contactGroup'),
        });
    if (typeof a.tag_id === 'string')
        return t('campaigns.audience.tag', {
            name: names[a.tag_id] ?? t('campaigns.audience.someTag'),
        });
    const prev = a.previous_campaign as { campaign_id?: unknown } | undefined;
    if (prev && typeof prev.campaign_id === 'string')
        return t('campaigns.engine.audienceLabel', {
            name:
                names[prev.campaign_id] ??
                t('campaigns.engine.anotherCampaign'),
        });
    return '—';
}

/** Statuses in which a campaign can be resumed (every pause kind). */
export function isPaused(status: string): boolean {
    return status.startsWith('paused');
}

export const PRIORITIES = ['high', 'normal', 'low'] as const;
export type Priority = (typeof PRIORITIES)[number];

export function priorityLabel(t: Translate, p: string): string {
    const k = PRIORITIES.find((x) => x === p);
    return k ? t(`campaigns.engine.priorities.${k}`) : p;
}

const PAUSE_REASONS = [
    'manual',
    'system',
    'messaging_limit',
    'contact_limit',
    // Stored on campaigns paused by the former licence check.
    'license_restricted',
    'offer_expired',
    'channel_disconnected',
    'template_unavailable',
    'template_category_changed',
    'template_category_unverified',
    // Why a campaign ended, in the event log.
    'ended_while_disconnected',
    'offer_ended',
    'last_date_passed',
    'spam_protection',
    'quiet_hours',
    'iys_unavailable',
    'subscription_read_only',
    'message_balance',
] as const;

/** Why a campaign was paused (unknown reasons are shown as they are). */
export function pauseReasonLabel(
    t: Translate,
    reason: string,
    by?: string | null,
): string {
    if (reason === 'manual' && by)
        return t('campaigns.engine.pausedBy', { name: by });
    const k = PAUSE_REASONS.find((x) => x === reason);
    return k
        ? t(`campaigns.engine.pauseReasons.${k}`)
        : reason.replaceAll('_', ' ');
}

/** Classes a previous-campaign audience may select. */
export const SELECTABLE_CLASSES = [
    'temporary',
    'rejected_by_meta',
    'ecosystem_limit',
    'undeliverable',
    'permanent',
    'never_sent',
] as const;
/** Classes that are hard blocks and never targeted again. */
export const BLOCKED_CLASSES = [
    'user_stopped_marketing',
    'blocked_by_consent',
] as const;
const ALL_CLASSES = [
    ...SELECTABLE_CLASSES,
    ...BLOCKED_CLASSES,
    'reached',
] as const;

/** Why a recipient was not reached. */
export function unreachedLabel(t: Translate, c: string): string {
    const k = ALL_CLASSES.find((x) => x === c);
    return k ? t(`campaigns.engine.classes.${k}`) : c;
}

/** A duration in seconds as "1 h 5 min", "3 min", "40 s". */
export function formatDuration(t: Translate, seconds: number): string {
    const s = Math.max(0, Math.round(seconds));
    if (s < 60) return t('common.duration.seconds', { n: s });
    const m = Math.round(s / 60);
    if (m < 60) return t('common.duration.minutes', { n: m });
    const h = Math.floor(m / 60);
    const rest = m % 60;
    if (h >= 48) return t('common.duration.days', { n: Math.round(h / 24) });
    return rest
        ? t('common.duration.hoursMinutes', { h, m: rest })
        : t('common.duration.hours', { n: h });
}

/** A sending rate with its unit: "20/s", "3/min", "18/h". */
export function formatRate(
    t: Translate,
    { number }: Numbers,
    perSecond: number,
): string {
    const { value, digits, unit } = rateParts(perSecond);
    return t(`campaigns.engine.${unit}`, { rate: number(value, digits) });
}

/**
 * A cost with what is known about it: "Unknown" without any price, "At
 * least …" when some messages have none.
 */
export function costText(
    t: Translate,
    { amount }: Numbers,
    cost: {
        amount: string | null | undefined;
        currency: string;
        priced: number;
        unpriced: number;
    },
): string {
    const state = costState(cost.priced, cost.unpriced);
    if (state === 'unknown') return t('analytics.cost.unknown');
    const v = amount(cost.amount, cost.currency);
    return state === 'atLeast' ? t('analytics.cost.atLeast', { amount: v }) : v;
}

/** A recipient's skip reason (consent reasons are translated). */
export function skipReasonLabel(t: Translate, reason: string): string {
    if (reason === 'contact_deleted')
        return t('campaigns.engine.contactDeleted');
    if (reason === 'contact_merged') return t('campaigns.engine.contactMerged');
    return isConsentReason(reason)
        ? t(`consent.reasons.${reason}`)
        : reason.replaceAll('_', ' ');
}

/**
 * Why a message ended failed, skipped or cancelled: the same words as for a
 * recipient who was not reached.
 */
export function failureClassLabel(
    t: Translate,
    c: NonNullable<Schemas['FailureClass']> | string,
): string {
    return c === 'cancelled'
        ? t('campaigns.dashboard.cancelled')
        : unreachedLabel(t, c);
}

/** What to do about a class of failures; null for an unknown one. */
export function failureAdvice(t: Translate, c: string): string | null {
    const k = [...SELECTABLE_CLASSES, ...BLOCKED_CLASSES].find((x) => x === c);
    return k ? t(`campaigns.engine.classHints.${k}`) : null;
}

const META_STATUSES = [
    'APPROVED',
    'PENDING',
    'REJECTED',
    'PAUSED',
    'DISABLED',
] as const;
const META_QUALITIES = [
    'HIGH',
    'MEDIUM',
    'LOW',
    'GREEN',
    'YELLOW',
    'RED',
] as const;

/** A template status or quality of Meta (unknown values as Meta sends them). */
export function metaValueLabel(t: Translate, v: unknown): string {
    if (v == null || v === '') return '—';
    const status = META_STATUSES.find((x) => x === v);
    if (status) return t(`templates.statuses.${status}`);
    const quality = META_QUALITIES.find((x) => x === v);
    if (quality) return t(`templates.list.qualities.${quality}`);
    return v === 'UNKNOWN'
        ? t('channels.numbers.qualities.unknown')
        : String(v);
}
