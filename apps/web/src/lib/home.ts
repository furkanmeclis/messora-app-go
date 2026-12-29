import {
    groupMetaEvents,
    metaEvent,
    metaProblem,
} from '../i18n/meta-texts.gen.ts';
import { intlLocale, isLocale } from '../i18n/config.ts';
import type { Numbers } from '../i18n/numbers.ts';
import type { Translate } from '../i18n/translate.ts';
import { summarize } from './campaign-counts.ts';
import { contactLabel } from './contact-label.ts';
import type { Schemas } from './types.ts';

// The mobile overview has a twin of this ranking in
// apps/mobile/src/features/dashboard/attention.ts: change both.

type OpsOverview = Schemas['OpsOverview'];

export type Tone = 'danger' | 'warning' | 'info';

/** One thing someone has to look at, as finished text. */
export type AttentionItem = {
    key: string;
    tone: Tone;
    title: string;
    detail?: string;
    /** Where the one action goes; absent when the user may not open it. */
    href?: string;
    action?: string;
    /** The same event this many times (only above 1). */
    count?: number;
};

export type HomeKind =
    | 'people'
    | 'waiting'
    | 'account'
    | 'quality'
    | 'template'
    | 'budget'
    | 'campaign'
    | 'runs'
    | 'jobs'
    | 'mfa'
    | 'setup'
    | 'sector';

export type HomeRow = AttentionItem & {
    kind: HomeKind;
    /** When it started waiting (oldest first within a tone). */
    at?: string;
};

export type HomeContext = {
    mfaEnabled: boolean;
    /** null when the user is not the one to finish the setup. */
    setupCompleted: boolean | null;
    /** The sector guide row (no templates yet, not dismissed). */
    showSector: boolean;
    now: number;
    /** Pages the rows link to. */
    can: {
        channels: boolean;
        aiUsage: boolean;
        automations: boolean;
        templates: boolean;
    };
};

const RANK: Record<Tone, number> = { danger: 0, warning: 1, info: 2 };

/** Campaign pauses the user can do something about. */
const ACTIONABLE_PAUSES = [
    'manual',
    'spam_protection',
    'offer_expired',
    'template_category_changed',
    'template_category_unverified',
] as const;

/** "5 minutes", "3 hours", "2 days" since `from`. */
export function ageText(t: Translate, from: string, now: number): string {
    const minutes = Math.max(1, Math.floor((now - Date.parse(from)) / 60_000));
    if (minutes < 60) return t('overview.home.age.minutes', { count: minutes });
    const hours = Math.floor(minutes / 60);
    if (hours < 48) return t('overview.home.age.hours', { count: hours });
    return t('overview.home.age.days', { count: Math.floor(hours / 24) });
}

/** "7 January 2027": day first in English too, clear in every country. */
export function longDate(iso: string, locale: string): string {
    return new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : locale, {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
    }).format(new Date(iso));
}

/**
 * A USD decimal string as money with two decimals ("$12.35"). The AI cost
 * can carry more decimals than billing's `formatMoney` accepts.
 */
export function usd(amount: string, locale: string): string {
    const n = Number(amount);
    if (!Number.isFinite(n)) return amount;
    return new Intl.NumberFormat(
        isLocale(locale) ? intlLocale(locale) : 'en-GB',
        {
            style: 'currency',
            currency: 'USD',
            currencyDisplay: 'narrowSymbol',
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        },
    ).format(n);
}

/**
 * What waits for the user on the home page: one row per thing to act on,
 * danger before warning before info, the oldest first within a tone. The
 * same Meta event twice is one row with a count; Meta's news (an approved
 * template, a raised limit) is not a row.
 */
export function homeRows(
    o: OpsOverview,
    ctx: HomeContext,
    t: Translate,
    locale: string,
): HomeRow[] {
    const rows: HomeRow[] = [];
    const link = (allowed: boolean, href: string, action: string) =>
        allowed ? { href, action } : {};

    const c = o.conversations;
    if (c && c.awaiting_human_total > 0) {
        const oldest = c.awaiting_human[0]?.escalated_at;
        rows.push({
            key: 'people',
            kind: 'people',
            tone: 'danger',
            title: t('overview.home.rows.people', {
                count: c.awaiting_human_total,
            }),
            ...(oldest && {
                detail: t('overview.home.rows.longest', {
                    age: ageText(t, oldest, ctx.now),
                }),
                at: oldest,
            }),
            ...link(
                true,
                '/inbox?ai=waiting_human',
                t('overview.home.actions.inbox'),
            ),
        });
    }
    // Everyone whose last message has no answer, as the inbox's "waiting"
    // filter lists them (assigned or not), so the number is found there.
    if (c && c.waiting_reply_total > 0) {
        const oldest = c.waiting_reply[0]?.waiting_since;
        const detail = [
            c.unassigned_total > 0 &&
                t('overview.home.rows.unassignedOf', {
                    count: c.unassigned_total,
                }),
            oldest &&
                t('overview.home.rows.longest', {
                    age: ageText(t, oldest, ctx.now),
                }),
        ].filter(Boolean);
        rows.push({
            key: 'waiting',
            kind: 'waiting',
            tone: 'warning',
            title: t('overview.home.rows.waiting', {
                count: c.waiting_reply_total,
            }),
            ...(detail.length > 0 && { detail: detail.join(' · ') }),
            ...(oldest && { at: oldest }),
            ...link(true, '/inbox?waiting=1', t('overview.home.actions.inbox')),
        });
    }

    const a = o.alerts;
    if (a) {
        const channels = () =>
            link(
                ctx.can.channels,
                '/settings/phone-numbers',
                t('overview.home.actions.channels'),
            );
        for (const x of a.accounts) {
            const raw = x.status !== 'active' ? x.last_error : x.token_warning;
            const p =
                raw && x.status !== 'disconnected'
                    ? metaProblem(locale, raw)
                    : undefined;
            const tone: Tone = p
                ? p.tone === 'danger'
                    ? 'danger'
                    : 'warning'
                : x.status === 'disconnected'
                  ? 'danger'
                  : 'warning';
            const title =
                p?.title ??
                (x.status !== 'active'
                    ? t(`overview.home.rows.accountStatus.${x.status}`, {
                          name: x.name,
                      })
                    : x.token_expires_at
                      ? t('overview.home.rows.tokenExpires', {
                            name: x.name,
                            date: longDate(x.token_expires_at, locale),
                        })
                      : t('overview.home.rows.accountCheck', {
                            name: x.name,
                        }));
            rows.push({
                key: `account-${x.account_id}`,
                kind: 'account',
                tone,
                title,
                detail: p
                    ? [x.name, p.code].filter(Boolean).join(' · ')
                    : undefined,
                ...channels(),
            });
        }
        const low = new Set<string>();
        for (const n of a.numbers) {
            const q = metaEvent(locale, {
                kind: 'quality_rating_change',
                quality: n.quality_rating,
            });
            low.add(n.display_phone_number);
            rows.push({
                key: `number-${n.phone_number_id}`,
                kind: 'quality',
                tone: n.quality_rating === 'RED' ? 'danger' : 'warning',
                title: q.title,
                detail: n.display_phone_number || n.verified_name,
                ...channels(),
            });
        }
        for (const g of groupMetaEvents(locale, a.events)) {
            const { tone, title, code, kind } = g.text;
            if (tone === 'info' || tone === 'success') continue;
            // The number's own row above already says it.
            if (kind.startsWith('quality_') && low.has(g.source)) continue;
            const template = kind.startsWith('template_');
            rows.push({
                key: `event-${g.key}`,
                kind: template ? 'template' : 'account',
                tone,
                title,
                detail: [code, g.source].filter(Boolean).join(' · '),
                at: g.at,
                ...(g.count > 1 && { count: g.count }),
                ...(template
                    ? link(
                          ctx.can.templates,
                          '/templates',
                          t('overview.home.actions.templates'),
                      )
                    : channels()),
            });
        }
        if (a.ai_budget?.exceeded)
            rows.push({
                key: 'budget',
                kind: 'budget',
                tone: 'warning',
                title:
                    a.ai_budget.limit === null
                        ? t('overview.home.rows.budgetNoLimit', {
                              spent: usd(a.ai_budget.spent, locale),
                          })
                        : t('overview.home.rows.budget', {
                              spent: usd(a.ai_budget.spent, locale),
                              limit: usd(a.ai_budget.limit, locale),
                          }),
                ...link(
                    ctx.can.aiUsage,
                    '/settings/ai/usage',
                    t('overview.home.actions.aiUsage'),
                ),
            });
    }

    const camp = o.campaigns;
    if (camp) {
        for (const x of camp.active) {
            // paused_limit waits for Meta's daily limit: nothing to fix.
            if (x.status !== 'paused') continue;
            const reason = ACTIONABLE_PAUSES.find(
                (r) => r === (x.paused_reason ?? 'manual'),
            );
            if (!reason) continue;
            rows.push({
                key: `campaign-${x.id}`,
                kind: 'campaign',
                tone: 'warning',
                title: t('overview.home.rows.campaignPaused', {
                    name: x.name,
                }),
                detail: t(`campaigns.engine.pauseReasons.${reason}`),
                href: `/campaigns/${x.id}`,
                action: t('overview.home.actions.campaign'),
            });
        }
        if (camp.counts.failed_today > 0)
            rows.push({
                key: 'campaigns-failed',
                kind: 'campaign',
                tone: 'warning',
                title: t('overview.home.rows.campaignsFailed', {
                    count: camp.counts.failed_today,
                }),
                href: '/campaigns',
                action: t('overview.home.actions.campaigns'),
            });
    }

    const failedRuns = o.automations?.failed_total ?? 0;
    if (failedRuns > 0)
        rows.push({
            key: 'runs',
            kind: 'runs',
            tone: 'warning',
            title: t('overview.home.rows.runs', { count: failedRuns }),
            at: o.automations?.failed.at(-1)?.at,
            ...link(
                ctx.can.automations,
                '/automations',
                t('overview.home.actions.automations'),
            ),
        });
    if (a && a.failed_jobs > 0)
        rows.push({
            key: 'jobs',
            kind: 'jobs',
            tone: 'warning',
            title: t('overview.home.rows.jobs', { count: a.failed_jobs }),
            href: '/settings/failed-jobs',
            action: t('overview.home.actions.jobs'),
        });

    if (!ctx.mfaEnabled)
        rows.push({
            key: 'mfa',
            kind: 'mfa',
            tone: 'info',
            title: t('overview.home.rows.mfa'),
            detail: t('overview.home.rows.mfaDetail'),
            href: '/account/security',
            action: t('overview.home.actions.mfa'),
        });
    if (ctx.setupCompleted === false)
        rows.push({
            key: 'setup',
            kind: 'setup',
            tone: 'info',
            title: t('overview.home.rows.setup'),
            href: '/welcome',
            action: t('overview.home.actions.setup'),
        });
    if (ctx.showSector)
        rows.push({
            key: 'sector',
            kind: 'sector',
            tone: 'info',
            title: t('overview.home.rows.sector'),
            href: '/recommendations',
            action: t('overview.home.actions.sector'),
        });

    const time = (r: HomeRow) => (r.at ? Date.parse(r.at) : Infinity);
    return rows
        .map((r, i) => ({ r, i }))
        .sort(
            (x, y) =>
                RANK[x.r.tone] - RANK[y.r.tone] ||
                time(x.r) - time(y.r) ||
                x.i - y.i,
        )
        .map((x) => x.r);
}

/** The "{n} things wait for you" number: info rows never count. */
export function waitingCount(rows: readonly AttentionItem[]): number {
    return rows.filter((r) => r.tone !== 'info').length;
}

export type HomeFigureKey =
    | 'inbound'
    | 'outbound'
    | 'firstResponse'
    | 'closed'
    | 'aiOnly'
    | 'campaignSent'
    | 'readRate';

/** A trend figure: this period against the one before. */
export type Figure<K extends string = HomeFigureKey> = {
    key: K;
    value: number;
    previous: number;
    /** Which way is good news. */
    better: 'up' | 'down';
    /** Nothing was measured in the period (before): not the same as zero. */
    noValue?: boolean;
    noPrevious?: boolean;
};

/** Figures worth a tile: present and not zero in both periods. */
export function visibleFigures<F extends { value: number; previous: number }>(
    list: readonly (F | null | undefined)[],
): F[] {
    return list.filter(
        (f): f is F => !!f && !(f.value === 0 && f.previous === 0),
    );
}

/** The home's figures in their order, at most six. */
export function homeFigures(
    p: Schemas['OpsDashboardFigures'] | undefined,
): Figure<HomeFigureKey>[] {
    if (!p) return [];
    const fig = (
        key: HomeFigureKey,
        m: Schemas['OpsDashboardMetric'] | undefined,
        // What the figure is measured on; none of it means no figure.
        base: Schemas['OpsDashboardMetric'] | null | undefined = null,
        better: 'up' | 'down' = 'up',
    ): Figure<HomeFigureKey> | undefined =>
        m && {
            key,
            value: m.value,
            previous: m.previous,
            better,
            ...(base && {
                noValue: base.value === 0,
                noPrevious: base.previous === 0,
            }),
        };
    const list = visibleFigures([
        fig('inbound', p.inbound),
        fig('outbound', p.outbound),
        fig(
            'firstResponse',
            p.first_response_seconds,
            p.first_response_seconds,
            'down',
        ),
        fig('closed', p.closed),
        fig('aiOnly', p.ai_only),
        fig('campaignSent', p.campaign_sent),
        fig('readRate', p.campaign_read_rate, p.campaign_sent),
    ]);
    // Seven do not fit in one row; the campaigns card counts these too.
    return list.length > 6
        ? list.filter((f) => f.key !== 'campaignSent')
        : list;
}

/** A figure as shown: value, change against the period before, tone. */
export type FigureView = {
    value: string;
    /** Absent when the period before had nothing to compare with. */
    change?: string;
    tone: 'good' | 'bad' | 'neutral';
    direction: 'up' | 'down' | 'flat';
};

/**
 * How a figure reads: counts with a signed percentage, the first response
 * as a duration that got faster or slower, the read rate as a percentage
 * with its change in points. Green when it moved the good way.
 */
export function figureView(
    f: Figure<string>,
    t: Translate,
    n: Numbers,
    duration: (seconds: number) => string,
): FigureView {
    const direction =
        f.value > f.previous ? 'up' : f.value < f.previous ? 'down' : 'flat';
    const tone =
        direction === 'flat'
            ? 'neutral'
            : (direction === 'up') === (f.better === 'up')
              ? 'good'
              : 'bad';
    if (f.key === 'readRate') {
        const points = Math.round((f.value - f.previous) / 100);
        const sign = points > 0 ? '+' : points < 0 ? '−' : '±';
        return {
            value: n.percent(f.value / 10_000, 0),
            change: t('overview.home.figures.points', {
                points: sign + n.number(Math.abs(points)),
            }),
            tone: points === 0 ? 'neutral' : tone,
            direction: points === 0 ? 'flat' : direction,
        };
    }
    const ratio =
        f.previous > 0 ? Math.abs(f.value - f.previous) / f.previous : null;
    const change = (moved: () => string) =>
        // A figure that grew tenfold and more has no useful percentage: the
        // value before stands next to it.
        ratio === null || ratio >= 10
            ? undefined
            : direction === 'flat'
              ? t('overview.home.figures.same')
              : moved();
    if (f.key === 'firstResponse')
        return {
            value: duration(f.value),
            change: change(() =>
                t(
                    direction === 'down'
                        ? 'overview.home.figures.faster'
                        : 'overview.home.figures.slower',
                    { percent: n.percent(ratio!, 0) },
                ),
            ),
            tone,
            direction,
        };
    return {
        value: n.number(f.value),
        change: change(
            () => (direction === 'up' ? '+' : '−') + n.percent(ratio!, 0),
        ),
        tone,
        direction,
    };
}

/**
 * The clause after the greeting, built from templates (AI is never
 * needed): a campaign that is sending, else what the AI answered alone in
 * the last 7 days, else the customer who waits longest; null when none
 * applies.
 */
export function summaryClause(
    o: OpsOverview,
    t: Translate,
    now: number,
): { text: string; href: string } | null {
    for (const x of o.campaigns?.active ?? []) {
        if (x.status !== 'running') continue;
        const { percent, resendsOnly } = summarize(
            x.counts,
            x.total_recipients,
        );
        if (percent > 0 && !resendsOnly)
            return {
                text: t('overview.home.summary.campaign', {
                    name: x.name,
                    percent,
                }),
                href: `/campaigns/${x.id}`,
            };
    }
    const ai = o.pulse?.ai_only?.value ?? 0;
    if (ai > 0)
        return {
            text: t('overview.home.summary.aiOnly', { count: ai }),
            href: '/inbox',
        };
    const c = o.conversations;
    if (c) {
        const waiting = [
            ...c.awaiting_human.map((x) => ({ ...x, since: x.escalated_at })),
            ...c.unassigned.map((x) => ({ ...x, since: x.waiting_since })),
            ...c.waiting_reply.map((x) => ({ ...x, since: x.waiting_since })),
        ].sort((x, y) => Date.parse(x.since) - Date.parse(y.since))[0];
        if (waiting)
            return {
                text: t('overview.home.summary.waiting', {
                    name: contactLabel(t, {
                        name: waiting.contact_name,
                        phone: waiting.phone_e164,
                        wa_username: waiting.wa_username,
                    }),
                    age: ageText(t, waiting.since, now),
                }),
                href: `/inbox?status=all&c=${waiting.conversation_id}`,
            };
    }
    return null;
}
