// The web home has the twin of this ranking in apps/web/src/lib/home.ts
// (homeRows, waitingCount, summaryClause): change both. The web's sector
// guide row has no mobile counterpart (no guide screen in the app).
import { pausedReason } from '@/features/campaigns/model';
import { contactLabel } from '@/features/contacts/label';
import type { Translate } from '@/i18n/translate';
import { groupMetaEvents, metaEvent, metaProblem } from '@/i18n/meta-texts.gen';
import type { ModuleKey } from '@/navigation/modules';

import { summarize, waitingFor, type OpsOverview } from './model';

export type AttentionTone = 'danger' | 'warning' | 'info';

export type AttentionItem = {
    key: string;
    kind:
        | 'people'
        | 'unassigned'
        | 'account'
        | 'quality'
        | 'template'
        | 'budget'
        | 'campaign'
        | 'runs'
        | 'jobs'
        | 'mfa'
        | 'setup';
    tone: AttentionTone;
    title: string;
    note?: string;
    /** The module that shows it; the row opens only when it is visible. */
    to?: ModuleKey;
    /** The app route it opens (default: the module's own). */
    path?: string;
    /** A web panel page it opens instead (no screen in the app). */
    web?: string;
    /** When it started waiting (oldest first within a tone). */
    at?: string;
};

export type NewsItem = {
    key: string;
    tone: 'info' | 'success';
    title: string;
    note: string;
};

export type AttentionContext = {
    mfaEnabled: boolean;
    /** null when the member is not the one to finish the setup. */
    setupCompleted: boolean | null;
    now: number;
};

const RANK: Record<AttentionTone, number> = { danger: 0, warning: 1, info: 2 };

/** Campaign pauses the member can do something about. */
const ACTIONABLE_PAUSES = [
    'manual',
    'spam_protection',
    'offer_expired',
    'template_category_changed',
    'template_category_unverified',
] as const;

function units(t: Translate) {
    return {
        m: t('dashboard.units.m'),
        h: t('dashboard.units.h'),
        d: t('dashboard.units.d'),
    };
}

/**
 * Everything the overview reports, as sentences: what someone has to act on
 * (danger, then warning, then the info rows for 2FA and the setup; the
 * oldest first within a tone) and, apart from it, news from Meta such as an
 * approved template or a raised limit. The same event twice is one entry
 * with a count.
 */
export function attentionOf(
    t: Translate,
    locale: string,
    data: OpsOverview,
    when: (iso: string) => string,
    ctx: AttentionContext,
): { items: AttentionItem[]; news: NewsItem[] } {
    const items: AttentionItem[] = [];
    const news: NewsItem[] = [];
    const longest = (at: string) =>
        t('dashboard.attention.longest', {
            age: waitingFor(at, ctx.now, units(t)),
        });
    const c = data.conversations;
    if (c && c.awaiting_human_total > 0) {
        const oldest = c.awaiting_human[0]?.escalated_at;
        items.push({
            key: 'awaiting',
            kind: 'people',
            tone: 'danger',
            title: t('dashboard.attention.awaiting', {
                count: c.awaiting_human_total,
            }),
            ...(oldest && { note: longest(oldest), at: oldest }),
            to: 'inbox',
            path: '/inbox?filter=waitingHuman',
        });
    }
    if (c && c.unassigned_total > 0) {
        const oldest = c.unassigned.reduce<string | undefined>(
            (min, x) =>
                !min || Date.parse(x.waiting_since) < Date.parse(min)
                    ? x.waiting_since
                    : min,
            undefined,
        );
        items.push({
            key: 'unassigned',
            kind: 'unassigned',
            tone: 'warning',
            title: t('dashboard.attention.unassigned', {
                count: c.unassigned_total,
            }),
            ...(oldest && { note: longest(oldest), at: oldest }),
            to: 'inbox',
            path: '/inbox?filter=unassigned',
        });
    }
    const a = data.alerts;
    if (a) {
        for (const x of a.accounts) {
            const raw = x.status !== 'active' ? x.last_error : x.token_warning;
            const p =
                raw && x.status !== 'disconnected'
                    ? metaProblem(locale, raw)
                    : undefined;
            items.push({
                key: `account-${x.account_id}`,
                kind: 'account',
                tone: p
                    ? p.tone === 'danger'
                        ? 'danger'
                        : 'warning'
                    : x.status === 'disconnected'
                      ? 'danger'
                      : 'warning',
                title:
                    p?.title ??
                    (x.status !== 'active'
                        ? t(`dashboard.alerts.accountStatus.${x.status}`)
                        : x.token_expires_at
                          ? t('dashboard.alerts.tokenExpires', {
                                date: when(x.token_expires_at),
                            })
                          : t('dashboard.alerts.accountCheck')),
                note: [x.name, p?.code].filter(Boolean).join(' · '),
                to: 'channels',
            });
        }
        const low = new Set<string>();
        for (const n of a.numbers) {
            const q = metaEvent(locale, {
                kind: 'quality_rating_change',
                quality: n.quality_rating,
            });
            low.add(n.display_phone_number);
            items.push({
                key: `number-${n.phone_number_id}`,
                kind: 'quality',
                tone: n.quality_rating === 'RED' ? 'danger' : 'warning',
                title: q.title,
                note: n.display_phone_number || n.verified_name,
                to: 'channels',
            });
        }
        for (const g of groupMetaEvents(locale, a.events)) {
            const { tone, title, code, kind } = g.text;
            const note = [
                code,
                g.source,
                g.count > 1 && t('dashboard.times', { count: g.count }),
                when(g.at),
            ]
                .filter(Boolean)
                .join(' · ');
            if (tone === 'info' || tone === 'success') {
                news.push({ key: g.key, tone, title, note });
                continue;
            }
            // The number's own row above already says it.
            if (kind.startsWith('quality_') && low.has(g.source)) continue;
            const template = kind.startsWith('template_');
            items.push({
                key: g.key,
                kind: template ? 'template' : 'account',
                tone,
                title,
                note,
                to: template ? 'templates' : 'channels',
                at: g.at,
            });
        }
        if (a.ai_budget?.exceeded)
            items.push({
                key: 'budget',
                kind: 'budget',
                tone: 'warning',
                title: t('dashboard.alerts.budget'),
            });
    }
    const camp = data.campaigns;
    if (camp) {
        for (const x of camp.active) {
            // paused_limit waits for Meta's daily limit: nothing to fix.
            if (x.status !== 'paused') continue;
            const reason = ACTIONABLE_PAUSES.find(
                (r) => r === (x.paused_reason ?? 'manual'),
            );
            if (!reason) continue;
            items.push({
                key: `campaign-${x.id}`,
                kind: 'campaign',
                tone: 'warning',
                title: t('dashboard.attention.campaignPaused', {
                    name: x.name,
                }),
                note: pausedReason(t, reason),
                to: 'campaigns',
                path: `/campaigns/${x.id}`,
            });
        }
        if (camp.counts.failed_today > 0)
            items.push({
                key: 'campaigns-failed',
                kind: 'campaign',
                tone: 'warning',
                title: t('dashboard.attention.campaignsFailed', {
                    count: camp.counts.failed_today,
                }),
                to: 'campaigns',
                path: '/campaigns',
            });
    }
    const failed = data.automations?.failed_total ?? 0;
    if (failed > 0)
        items.push({
            key: 'runs',
            kind: 'runs',
            tone: 'warning',
            title: t('dashboard.attention.failedRuns', { count: failed }),
            to: 'automations',
            at: data.automations?.failed.at(-1)?.at,
        });
    if (a && a.failed_jobs > 0)
        items.push({
            key: 'jobs',
            kind: 'jobs',
            tone: 'warning',
            title: t('dashboard.alerts.failedJobs', { count: a.failed_jobs }),
            note: t('dashboard.alerts.failedJobsWhere'),
            web: '/system/failed-jobs',
        });
    if (!ctx.mfaEnabled)
        items.push({
            key: 'mfa',
            kind: 'mfa',
            tone: 'info',
            title: t('dashboard.protect.title'),
            note: t('dashboard.protect.body'),
            path: '/settings/security',
        });
    if (ctx.setupCompleted === false)
        items.push({
            key: 'setup',
            kind: 'setup',
            tone: 'info',
            title: t('dashboard.attention.setup'),
            note: t('dashboard.attention.setupWhere'),
            web: '/welcome',
        });
    const time = (x: AttentionItem) => (x.at ? Date.parse(x.at) : Infinity);
    return {
        items: items
            .map((x, i) => ({ x, i }))
            .sort(
                (p, q) =>
                    RANK[p.x.tone] - RANK[q.x.tone] ||
                    time(p.x) - time(q.x) ||
                    p.i - q.i,
            )
            .map((p) => p.x),
        news,
    };
}

/** The "{n} things wait for you" number: info rows never count. */
export function waitingCount(items: readonly AttentionItem[]): number {
    return items.filter((x) => x.tone !== 'info').length;
}

/** Morning 5–11, afternoon 12–17, evening otherwise, on the member's clock. */
export function dayPart(
    now: number,
    timeZone: string,
): 'morning' | 'afternoon' | 'evening' {
    let hour = 12;
    try {
        hour =
            Number(
                new Intl.DateTimeFormat('en-GB', {
                    hour: 'numeric',
                    hourCycle: 'h23',
                    timeZone,
                }).format(new Date(now)),
            ) % 24;
    } catch {
        // An unknown zone: the afternoon greeting fits any hour best.
    }
    if (hour >= 5 && hour < 12) return 'morning';
    if (hour >= 12 && hour < 18) return 'afternoon';
    return 'evening';
}

/**
 * The sentence under the heading, from templates: a campaign that is
 * sending, else what the AI answered alone in the last 7 days, else the
 * customer who waits longest; null when none applies.
 */
export function summaryClause(
    data: OpsOverview,
    t: Translate,
    now: number,
): string | null {
    for (const x of data.campaigns?.active ?? []) {
        if (x.status !== 'running') continue;
        const { percent, resendsOnly } = summarize(
            x.counts,
            x.total_recipients,
        );
        if (percent > 0 && !resendsOnly)
            return t('dashboard.summary.campaign', { name: x.name, percent });
    }
    const ai = data.pulse?.ai_only?.value ?? 0;
    if (ai > 0) return t('dashboard.summary.aiOnly', { count: ai });
    const c = data.conversations;
    if (!c) return null;
    const waiting = [
        ...c.awaiting_human.map((x) => ({ ...x, since: x.escalated_at })),
        ...c.unassigned.map((x) => ({ ...x, since: x.waiting_since })),
        ...c.waiting_reply.map((x) => ({ ...x, since: x.waiting_since })),
    ].sort((x, y) => Date.parse(x.since) - Date.parse(y.since))[0];
    if (!waiting) return null;
    return t('dashboard.summary.waiting', {
        name: contactLabel(t, {
            name: waiting.contact_name,
            phone: waiting.phone_e164,
            wa_username: waiting.wa_username,
        }),
        age: waitingFor(waiting.since, now, units(t)),
    });
}
