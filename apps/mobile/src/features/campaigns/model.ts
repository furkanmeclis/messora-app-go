import {
    CalendarClock,
    CircleCheck,
    CirclePause,
    CircleSlash,
    Hourglass,
    Megaphone,
    PencilLine,
    Send,
    TriangleAlert,
    type LucideIcon,
} from 'lucide-react-native';

import type { Translate } from '@/i18n/translate';
import type { Schemas } from '@/api/client';
import {
    issuesOf,
    paramsFromValues,
    shapeOf,
    type OfferFills,
    type ParamValues,
    type TemplateShape,
} from '@/features/templates/params';
import type { StatusTone } from './pills';
import {
    earliestTry,
    isOwnPlan,
    planBody,
    planProblems,
    type ResendPlan,
} from './resend-plan';
import { nextRetry, roundOf } from './round';

/**
 * Pure campaign helpers (status, progress, live events, the wizard's
 * request bodies), shared by the screens and unit-tested on their own.
 */

export type Campaign = Schemas['Campaign'];
export type CampaignStatus = Schemas['CampaignStatus'];
export type Audience = Schemas['CampaignAudience'];

/** What the list can be narrowed to, as a person asks for it. */
export const CAMPAIGN_FILTERS = [
    'all',
    'ongoing',
    'scheduled',
    'draft',
    'completed',
    'stopped',
] as const;
export type CampaignFilter = (typeof CAMPAIGN_FILTERS)[number];

export const FILTER_STATUSES: Record<
    CampaignFilter,
    readonly CampaignStatus[]
> = {
    all: [],
    ongoing: ['preparing', 'running', 'paused', 'paused_limit'],
    scheduled: ['scheduled'],
    draft: ['draft'],
    completed: ['completed'],
    stopped: ['cancelled', 'failed'],
};

export function statusTone(s: CampaignStatus): StatusTone {
    switch (s) {
        case 'running':
        case 'preparing':
            return 'primary';
        case 'completed':
            return 'success';
        case 'paused':
        case 'paused_limit':
        case 'scheduled':
            return 'warning';
        case 'failed':
            return 'danger';
        default:
            return 'neutral';
    }
}

export const STATUS_ICON: Record<CampaignStatus, LucideIcon> = {
    draft: PencilLine,
    scheduled: CalendarClock,
    preparing: Send,
    running: Send,
    paused: CirclePause,
    paused_limit: Hourglass,
    completed: CircleCheck,
    cancelled: CircleSlash,
    failed: TriangleAlert,
};

export const FILTER_ICON: Record<CampaignFilter, LucideIcon> = {
    all: Megaphone,
    ongoing: Send,
    scheduled: CalendarClock,
    draft: PencilLine,
    completed: CircleCheck,
    stopped: CircleSlash,
};

/** Sending right now (live counters, polling fallback). */
export function isActive(s: CampaignStatus): boolean {
    return s === 'running' || s === 'preparing' || s === 'paused_limit';
}

export type Progress = {
    total: number;
    /** Recipients handled (sent, failed or skipped). */
    done: number;
    sent: number;
    delivered: number;
    read: number;
    failed: number;
    skipped: number;
    /** Still to be sent in this round, or on the way. */
    pending: number;
    /** Put off by Meta, tried again later. */
    waiting: number;
    /** done + pending: the current round. */
    round: number;
    /** 0…1 of the current round */
    ratio: number;
    /** The sending is over, only later tries are left. */
    resendsOnly: boolean;
};

const n = (c: Record<string, number> | undefined, k: string) =>
    Math.max(0, Number(c?.[k] ?? 0) || 0);

/** Counters of a campaign as the panel's dashboard reads them. */
export function progressOf(
    c: Pick<Campaign, 'counts' | 'total_recipients'>,
): Progress {
    const counts = c.counts as Record<string, number>;
    const sent = n(counts, 'a_sent') || n(counts, 'sent');
    const delivered = n(counts, 'a_delivered') || n(counts, 'delivered');
    const read = n(counts, 'a_read') || n(counts, 'read');
    // A withheld message counts as failed, its person waits: people first.
    const failed = n(
        counts,
        counts.a_failed === undefined ? 'failed' : 'a_failed',
    );
    const skipped = n(counts, 'recipients_skipped');
    const r = roundOf(counts, c.total_recipients ?? 0, sent + failed + skipped);
    return {
        total: r.total,
        done: r.done,
        sent,
        delivered,
        read,
        failed,
        skipped,
        pending: r.pending,
        waiting: r.waiting,
        round: r.size,
        ratio: r.percent / 100,
        resendsOnly: r.resendsOnly,
    };
}

/** Its state in words: "running" is over once only later tries are left. */
export function statusText(
    t: Translate,
    c: Pick<Campaign, 'status' | 'counts' | 'total_recipients'>,
): string {
    return c.status === 'running' && progressOf(c).resendsOnly
        ? t('campaigns.resends.status')
        : t(`campaigns.status.${c.status}`);
}

/** "11 people are tried again later · next try 2 Dec 09:04"; null for none. */
export function resendText(
    t: Translate,
    waiting: number,
    at: string | null | undefined,
    format: (at: string) => string,
): string | null {
    if (!waiting) return null;
    const next = nextRetry(at);
    return [
        t('campaigns.resends.count', { count: waiting }),
        next ? t('campaigns.resends.next', { at: format(next) }) : null,
    ]
        .filter(Boolean)
        .join(' · ');
}

export type Results = {
    recipients: number;
    /** Recipients minus those the consent rules left out. */
    eligible: number;
    sent: number;
    delivered: number;
    read: number;
    replied: number;
    failed: number;
    optedOut: number;
    /** Null when there is nothing to divide by. */
    rates: {
        sent: number | null;
        delivery: number | null;
        read: number | null;
        reply: number | null;
        optOut: number | null;
        failed: number | null;
    };
};

const share = (part: number, whole: number) =>
    whole > 0 ? Math.min(1, part / whole) : null;

/**
 * What came of one campaign, or of several together. The shares are the
 * panel's (docs/CAMPAIGN_ANALYTICS.md): sent of the eligible, delivered of
 * the sent, read, replied and opted out of the delivered.
 */
export function resultsOf(
    campaigns: readonly Pick<Campaign, 'counts' | 'total_recipients'>[],
): Results {
    const r = {
        recipients: 0,
        eligible: 0,
        sent: 0,
        delivered: 0,
        read: 0,
        replied: 0,
        failed: 0,
        optedOut: 0,
    };
    for (const c of campaigns) {
        const counts = c.counts as Record<string, number>;
        const p = progressOf(c);
        r.recipients += p.total;
        r.eligible += Math.max(0, p.total - n(counts, 'a_blocked'));
        r.sent += p.sent;
        r.delivered += p.delivered;
        r.read += p.read;
        r.failed += p.failed;
        r.replied += n(counts, 'a_replied');
        r.optedOut += n(counts, 'a_opted_out');
    }
    return {
        ...r,
        rates: {
            sent: share(r.sent, r.eligible),
            delivery: share(r.delivered, r.sent),
            read: share(r.read, r.delivered),
            reply: share(r.replied, r.delivered),
            optOut: share(r.optedOut, r.delivered),
            failed: share(r.failed, r.eligible),
        },
    };
}

export type CampaignAction = 'start' | 'pause' | 'resume' | 'cancel' | 'delete';

/** What the status allows and the role may do. */
export function allowedActions(
    s: CampaignStatus,
    can: (p: string) => boolean,
    readOnly = false,
): CampaignAction[] {
    const out: CampaignAction[] = [];
    if (s === 'draft' && can('campaigns.start') && !readOnly) out.push('start');
    if ((s === 'running' || s === 'preparing') && can('campaigns.pause'))
        out.push('pause');
    if (
        (s === 'paused' || s === 'paused_limit') &&
        can('campaigns.pause') &&
        !readOnly
    )
        out.push('resume');
    if (
        [
            'scheduled',
            'preparing',
            'running',
            'paused',
            'paused_limit',
        ].includes(s) &&
        can('campaigns.pause')
    )
        out.push('cancel');
    if (
        ['draft', 'completed', 'cancelled', 'failed'].includes(s) &&
        can('campaigns.delete')
    )
        out.push('delete');
    return out;
}

/** Patches a campaign from a `campaign.updated` / `campaign.progress` event. */
export function applyCampaignEvent<
    T extends Pick<Campaign, 'id' | 'status' | 'counts'> &
        Partial<
            Pick<
                Campaign,
                'eta_seconds' | 'send_rate' | 'paused_reason' | 'progress'
            >
        >,
>(c: T, e: Record<string, unknown>): T {
    if (e.campaign_id !== c.id) return c;
    const next = { ...c };
    if (typeof e.status === 'string') next.status = e.status as CampaignStatus;
    if (e.counts && typeof e.counts === 'object')
        next.counts = e.counts as Record<string, number>;
    if (e.progress && typeof e.progress === 'object')
        next.progress = e.progress as Campaign['progress'];
    if ('eta_seconds' in e)
        next.eta_seconds =
            typeof e.eta_seconds === 'number' ? e.eta_seconds : null;
    if (typeof e.rate === 'number') next.send_rate = e.rate;
    if ('paused_reason' in e)
        next.paused_reason =
            typeof e.paused_reason === 'string' ? e.paused_reason : null;
    return next;
}

/** "1 h 5 min", "3 min", "40 s". */
export function formatEta(
    seconds: number | null | undefined,
    units: { h: string; min: string; s: string },
): string | null {
    if (seconds === null || seconds === undefined || seconds < 0) return null;
    if (seconds < 60) return `${Math.max(1, Math.round(seconds))} ${units.s}`;
    const m = Math.round(seconds / 60);
    if (m < 60) return `${m} ${units.min}`;
    const h = Math.floor(m / 60);
    const rest = m % 60;
    return rest ? `${h} ${units.h} ${rest} ${units.min}` : `${h} ${units.h}`;
}

export function percent(ratio: number | null | undefined, intl: string) {
    if (ratio === null || ratio === undefined || !Number.isFinite(ratio))
        return '–';
    return new Intl.NumberFormat(intl, {
        style: 'percent',
        maximumFractionDigits: 1,
    }).format(ratio);
}

export function count(v: number | null | undefined, intl: string) {
    if (v === null || v === undefined || !Number.isFinite(v)) return '–';
    return new Intl.NumberFormat(intl).format(v);
}

/** "USD 12.40" as the person's language writes it. */
export function money(
    amount: string | number,
    currency: string,
    intl: string,
): string {
    const v = Number(amount);
    if (!Number.isFinite(v)) return '–';
    // Meta's prices are fractions of a cent: small sums keep them.
    const digits = v !== 0 && Math.abs(v) < 1 ? 4 : 2;
    try {
        return new Intl.NumberFormat(intl, {
            style: 'currency',
            currency,
            minimumFractionDigits: 2,
            maximumFractionDigits: digits,
        }).format(v);
    } catch {
        return `${v.toFixed(digits)} ${currency}`;
    }
}

// ── The wizard ───────────────────────────────────────────────────────────

/** Who receives it, in the panel's order. */
export const AUDIENCE_KINDS = [
    'segment',
    'group',
    'tag',
    'all',
    'previous',
] as const;
export type AudienceKind = (typeof AUDIENCE_KINDS)[number];

type PreviousAudience = NonNullable<Audience['previous_campaign']>;
export type UnreachedClass = PreviousAudience['classes'][number];

/** Why an earlier campaign did not reach someone, as it can be chosen. */
export const UNREACHED_CLASSES: readonly UnreachedClass[] = [
    'temporary',
    'ecosystem_limit',
    'never_sent',
    'rejected_by_meta',
    'undeliverable',
    'permanent',
];

/** The reasons where a second try makes sense (chosen at the start). */
export const RETRY_CLASSES: readonly UnreachedClass[] = [
    'temporary',
    'ecosystem_limit',
    'never_sent',
];

export type WizardState = {
    name: string;
    phoneNumberId?: string;
    audienceKind?: AudienceKind;
    /** The segment, group or tag, or the earlier campaign. */
    audienceId?: string;
    /** With an earlier campaign: whom of it. */
    classes: readonly UnreachedClass[];
    template?: Schemas['Template'];
    values: ParamValues;
    /** Start now, or at this time. */
    scheduledAt?: Date;
    /**
     * The offer the campaign promotes ("Start a campaign" on an offer): it
     * fills the countdown, the coupon and an image, and pauses the
     * campaign when it ends.
     */
    offer?: Schemas['Offer'];
    /** Turkish numbers without recorded marketing consent are skipped. */
    consentedOnly?: boolean;
    /** When the people Meta puts off are tried again (nothing: as usual). */
    resend?: ResendPlan;
    /** The campaign's labels (their ids). */
    labelIds?: readonly string[];
};

/**
 * The plan for the people Meta puts off, when somebody chose one: only
 * marketing messages are put off.
 */
export function resendPlanOf(s: WizardState): ResendPlan | undefined {
    return isMarketing(s) && isOwnPlan(s.resend) ? s.resend : undefined;
}

export function isMarketing(s: WizardState): boolean {
    return s.template?.category?.toUpperCase() === 'MARKETING';
}

/** What a linked offer fills in, so the wizard does not ask for it. */
export function offerFills(o: Schemas['Offer'] | undefined): OfferFills {
    return o
        ? {
              expiration: true,
              coupon: Boolean(o.coupon_code),
              media: Boolean(
                  o.image_url || o.image_media_id || o.image_asset_id,
              ),
          }
        : {};
}

export function audienceOf(s: WizardState): Audience | undefined {
    const a = baseAudience(s);
    return a && s.consentedOnly ? { ...a, consented_only: true } : a;
}

function baseAudience(s: WizardState): Audience | undefined {
    if (s.audienceKind === 'all') return { all: true };
    if (!s.audienceId) return undefined;
    switch (s.audienceKind) {
        case 'tag':
            return { tag_id: s.audienceId };
        case 'group':
            return { group_id: s.audienceId };
        case 'segment':
            return { segment_id: s.audienceId };
        case 'previous':
            return s.classes.length
                ? {
                      previous_campaign: {
                          campaign_id: s.audienceId,
                          classes: [...s.classes],
                      },
                  }
                : undefined;
        default:
            return undefined;
    }
}

export type WizardStep =
    'basics' | 'audience' | 'template' | 'variables' | 'review';

/** Whether a template asks for anything when it is sent. */
export function needsValues(shape: TemplateShape): boolean {
    return Boolean(
        shape.headerVars.length ||
        shape.bodyVars.length ||
        shape.urlButtons.length ||
        shape.copyCode.length ||
        shape.otp.length ||
        shape.lto ||
        shape.cards.length ||
        !['none', 'text'].includes(shape.header),
    );
}

/** The steps; a template without variables has no step for them. */
export function wizardSteps(
    template: Schemas['Template'] | undefined,
): WizardStep[] {
    return template && !needsValues(shapeOf(template))
        ? ['basics', 'audience', 'template', 'review']
        : ['basics', 'audience', 'template', 'variables', 'review'];
}

export type WizardProblem = {
    /** What is missing (a key of `campaigns.wizard.missing`). */
    reason:
        | 'name'
        | 'number'
        | 'audience'
        | 'classes'
        | 'template'
        | 'notApproved'
        | 'file'
        | 'location'
        | 'values'
        | 'expiration'
        | 'schedule'
        | 'resendAt'
        | 'resendUntil';
    /** The field: the reason, or one value as `templateSlots` names it. */
    field: string;
    step: WizardStep;
};

/** Everything the person still has to fill in, in the wizard's order. */
export function wizardProblems(
    s: WizardState,
    now = Date.now(),
): WizardProblem[] {
    const out: WizardProblem[] = [];
    const add = (
        step: WizardStep,
        reason: WizardProblem['reason'],
        field: string = reason,
    ) => out.push({ step, reason, field });
    if (!s.name.trim()) add('basics', 'name');
    if (!s.phoneNumberId) add('basics', 'number');
    if (!audienceOf(s))
        add(
            'audience',
            s.audienceKind === 'previous' && s.audienceId
                ? 'classes'
                : 'audience',
            'audience',
        );
    if (!s.template) add('template', 'template');
    else {
        if (s.template.status.toUpperCase() !== 'APPROVED')
            add('template', 'notApproved', 'template');
        const shape = shapeOf(s.template);
        for (const x of issuesOf(s.values, shape, offerFills(s.offer))) {
            if (x.kind === 'media') add('variables', 'file', 'media');
            else if (x.kind === 'cardMedia')
                add('variables', 'file', `card:${x.card}:media`);
            else if (x.kind === 'location') add('variables', 'location');
            else if (x.kind === 'value') add('variables', 'values', x.slot);
        }
        const starts = s.scheduledAt?.getTime() ?? now;
        if (
            shape.lto &&
            s.values.expirationMs &&
            s.values.expirationMs <= starts
        )
            add('variables', 'expiration');
    }
    if (s.scheduledAt && s.scheduledAt.getTime() < now - 60_000)
        add('review', 'schedule');
    const plan = resendPlanOf(s);
    if (plan)
        for (const f of planProblems(
            plan,
            earliestTry(undefined, s.scheduledAt, now),
        ))
            add('review', f === 'at' ? 'resendAt' : 'resendUntil');
    return out;
}

/** POST /campaigns. */
export function createBody(s: WizardState): Schemas['CreateCampaignRequest'] {
    const audience = audienceOf(s);
    if (!audience || !s.template) throw new Error('incomplete wizard');
    const params = paramsFromValues(s.values, shapeOf(s.template));
    const plan = resendPlanOf(s);
    return {
        name: s.name.trim().slice(0, 120),
        phone_number_id: s.phoneNumberId,
        audience,
        template_name: s.template.name,
        template_language: s.template.language,
        ...(Object.keys(params).length ? { template_params: params } : {}),
        ...(s.offer ? { offer_id: s.offer.id } : {}),
        // Left out unless chosen: an older server does not know it.
        ...(plan ? { resend_plan: planBody(plan) } : {}),
        ...(s.labelIds?.length ? { label_ids: [...s.labelIds] } : {}),
    };
}

/** POST /campaigns/preflight (null until audience and template are set). */
export function preflightBody(
    s: WizardState,
): Schemas['CampaignPreflightRequest'] | null {
    const audience = audienceOf(s);
    if (!audience || !s.template) return null;
    return {
        audience,
        template_name: s.template.name,
        template_language: s.template.language,
        ...(s.phoneNumberId ? { phone_number_id: s.phoneNumberId } : {}),
    };
}

const PAUSE_REASONS = [
    'manual',
    'system',
    'messaging_limit',
    'contact_limit',
    'offer_expired',
    'channel_disconnected',
    'template_unavailable',
    'template_category_changed',
    'template_category_unverified',
    'spam_protection',
    'quiet_hours',
    'iys_unavailable',
    'subscription_read_only',
    // Legacy: the message balance is retired (companies pay Meta themselves),
    // but campaigns it paused before the retirement still carry this reason.
    'message_balance',
] as const;

/** Why a campaign is paused, in the app's language. */
export function pausedReason(t: Translate, reason: string): string {
    const known = PAUSE_REASONS.find((x) => x === reason);
    return known
        ? t(`campaigns.pausedReason.${known}`)
        : t('campaigns.pausedReason.other', { reason });
}
