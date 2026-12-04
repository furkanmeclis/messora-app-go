import type { Translate } from '@/i18n/translate';
import type { Schemas } from '@/api/client';
import {
    templateParams,
    type TemplateValues,
} from '@/features/inbox/template-params';
import { slotsOf } from '@/features/inbox/templates';
import type { StatusTone } from './pills';

/**
 * Pure campaign helpers (status, progress, live events, the wizard's
 * request bodies), shared by the screens and unit-tested on their own.
 */

export type Campaign = Schemas['Campaign'];
export type CampaignStatus = Schemas['CampaignStatus'];
export type Audience = Schemas['CampaignAudience'];

export const CAMPAIGN_STATUSES: readonly CampaignStatus[] = [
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
    pending: number;
    /** 0…1 */
    ratio: number;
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
    const failed = n(counts, 'a_failed') || n(counts, 'failed');
    const skipped = n(counts, 'recipients_skipped');
    const total = Math.max(c.total_recipients ?? 0, 0);
    const done = Math.min(total || Infinity, sent + failed + skipped);
    const pending = total ? Math.max(0, total - done) : 0;
    return {
        total,
        done: Number.isFinite(done) ? done : 0,
        sent,
        delivered,
        read,
        failed,
        skipped,
        pending,
        ratio: total > 0 ? Math.min(1, done / total) : 0,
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
        Partial<Pick<Campaign, 'eta_seconds' | 'send_rate' | 'paused_reason'>>,
>(c: T, e: Record<string, unknown>): T {
    if (e.campaign_id !== c.id) return c;
    const next = { ...c };
    if (typeof e.status === 'string') next.status = e.status as CampaignStatus;
    if (e.counts && typeof e.counts === 'object')
        next.counts = e.counts as Record<string, number>;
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

// ── The wizard ───────────────────────────────────────────────────────────

export type AudienceKind = 'all' | 'tag' | 'group' | 'segment';

export type WizardState = {
    name: string;
    phoneNumberId?: string;
    audienceKind: AudienceKind;
    /** The tag, group or segment id. */
    audienceId?: string;
    template?: Schemas['Template'];
    values: TemplateValues;
    /** A media header from the library. */
    headerAsset?: {
        id: string;
        kind: 'image' | 'video' | 'document';
        name: string;
    };
    /** Start now, or at this time. */
    scheduledAt?: Date;
};

export function audienceOf(s: WizardState): Audience | undefined {
    if (s.audienceKind === 'all') return { all: true };
    if (!s.audienceId) return undefined;
    if (s.audienceKind === 'tag') return { tag_id: s.audienceId };
    if (s.audienceKind === 'group') return { group_id: s.audienceId };
    return { segment_id: s.audienceId };
}

/** The template's media header kind, or undefined for text / none. */
export function headerMediaKind(
    t: Schemas['Template'] | undefined,
): 'image' | 'video' | 'document' | undefined {
    if (!t || !slotsOf(t).mediaHeader) return undefined;
    const comps = Array.isArray(t.components) ? t.components : [];
    for (const c of comps as { type?: string; format?: string }[]) {
        if (String(c?.type).toUpperCase() !== 'HEADER') continue;
        const f = String(c.format ?? '').toUpperCase();
        if (f === 'IMAGE') return 'image';
        if (f === 'VIDEO') return 'video';
        if (f === 'DOCUMENT') return 'document';
    }
    return undefined;
}

export type WizardStep = 'basics' | 'audience' | 'template' | 'schedule';

export type WizardProblem = {
    /** What is missing (a key of `campaigns.wizard.missing`). */
    reason:
        | 'name'
        | 'number'
        | 'audience'
        | 'template'
        | 'header'
        | 'values'
        | 'schedule';
    /** The field: the reason, or one variable ("body.1"). */
    field: string;
    step: WizardStep;
};

/** Everything the person still has to fill in, in the wizard's order. */
export function wizardProblems(s: WizardState): WizardProblem[] {
    const out: WizardProblem[] = [];
    const add = (
        step: WizardStep,
        reason: WizardProblem['reason'],
        field: string = reason,
    ) => out.push({ step, reason, field });
    if (!s.name.trim()) add('basics', 'name');
    if (!s.phoneNumberId) add('basics', 'number');
    if (!audienceOf(s)) add('audience', 'audience');
    if (!s.template) add('template', 'template');
    else {
        if (headerMediaKind(s.template) && !s.headerAsset)
            add('template', 'header');
        const slots = slotsOf(s.template);
        for (const k of slots.header)
            if (!s.values.header[k]?.trim())
                add('template', 'values', `header.${k}`);
        for (const k of slots.body)
            if (!s.values.body[k]?.trim())
                add('template', 'values', `body.${k}`);
        for (const i of slots.urlButtons)
            if (!s.values.buttons[i]?.trim())
                add('template', 'values', `button.${i}`);
    }
    if (s.scheduledAt && s.scheduledAt.getTime() < Date.now() - 60_000)
        add('schedule', 'schedule');
    return out;
}

/** POST /campaigns. */
export function createBody(s: WizardState): Schemas['CreateCampaignRequest'] {
    const audience = audienceOf(s);
    if (!audience || !s.template) throw new Error('incomplete wizard');
    const params: Schemas['CampaignParams'] = {
        ...(templateParams(s.template, s.values) ?? {}),
    };
    if (s.headerAsset)
        params.header_media = {
            type: s.headerAsset.kind,
            asset_id: s.headerAsset.id,
            ...(s.headerAsset.kind === 'document'
                ? { filename: s.headerAsset.name.slice(0, 240) }
                : {}),
        };
    return {
        name: s.name.trim().slice(0, 120),
        phone_number_id: s.phoneNumberId,
        audience,
        template_name: s.template.name,
        template_language: s.template.language,
        ...(Object.keys(params).length ? { template_params: params } : {}),
    };
}

/** POST /campaigns/{id}/start. */
export function startBody(s: Pick<WizardState, 'scheduledAt'>): {
    scheduled_at?: string;
} {
    return s.scheduledAt ? { scheduled_at: s.scheduledAt.toISOString() } : {};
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
    'offer_expired',
    'spam_protection',
    'quiet_hours',
    'subscription_read_only',
    'message_balance',
] as const;

/** Why a campaign is paused, in the app's language. */
export function pausedReason(t: Translate, reason: string): string {
    const known = PAUSE_REASONS.find((x) => x === reason);
    return known
        ? t(`campaigns.pausedReason.${known}`)
        : t('campaigns.pausedReason.other', { reason });
}
