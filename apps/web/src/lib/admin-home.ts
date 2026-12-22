import type { Translate } from '../i18n/translate.ts';
import { visibleFigures, type AttentionItem, type Figure } from './home.ts';
import type { Schemas } from './types.ts';

// The platform admin's "Today": the same parts as the workspace home
// (lib/home.ts), fed by GET /platform/overview.

type Overview = Schemas['PlatformOverview'];
type Attention = Schemas['PlatformAttention'];
export type AdminKind = Attention['kind'];

/** The list in the panel that shows what is counted, filtered. */
export const ADMIN_LISTS: Record<AdminKind, string> = {
    failed_cards: '/card-payments',
    overdue_tickets: '/tickets?status=open',
    errors: '/errors?status=open',
    failed_data_requests: '/data-requests?status=failed',
    read_only: '/subscriptions?status=read_only',
    past_due: '/subscriptions?status=past_due',
    overdue_proformas: '/proformas?status=open',
    data_requests: '/data-requests?status=pending_approval',
    unmatched_transfers: '/payments?status=unmatched',
    failed_onboardings: '/onboardings?status=failed',
    open_tickets: '/tickets?status=open',
    plan_requests: '/plan-requests?status=open',
    provider_applications: '/providers?status=pending',
    pending_invoices: '/invoices?status=pending',
    trials_ending: '/subscriptions?status=trial',
    feedback: '/feedback?status=new',
    my_tickets: '/tickets?assignee=me&status=open',
    mobile_errors: '/mobile/errors?status=open',
};

export type AdminAction =
    'tickets' | 'errors' | 'payments' | 'subscriptions' | 'review';

/** The one action of a row (adminHome.actions.*). */
export const ADMIN_ACTIONS: Record<AdminKind, AdminAction> = {
    failed_cards: 'payments',
    overdue_tickets: 'tickets',
    errors: 'errors',
    failed_data_requests: 'review',
    read_only: 'subscriptions',
    past_due: 'subscriptions',
    overdue_proformas: 'payments',
    data_requests: 'review',
    unmatched_transfers: 'payments',
    failed_onboardings: 'review',
    open_tickets: 'tickets',
    plan_requests: 'review',
    provider_applications: 'review',
    pending_invoices: 'review',
    trials_ending: 'subscriptions',
    feedback: 'review',
    my_tickets: 'tickets',
    mobile_errors: 'errors',
};

const TONE = {
    critical: 'danger',
    warning: 'warning',
    info: 'info',
} as const satisfies Record<Attention['level'], AttentionItem['tone']>;

/** Money and time as the reader's panel shows them. */
export type AdminFormat = {
    money: (amount: string, currency: 'USD' | 'TRY') => string;
    time: (iso: string) => string;
};

export type AdminRow = AttentionItem & { kind: AdminKind };

/**
 * One row per attention item, in the API's order (urgent first, my
 * tickets first within their level): the count in the title, the money it
 * is about or when the next one is due, and one action to its list.
 */
export function adminRows(
    o: Overview,
    t: Translate,
    f: AdminFormat,
): AdminRow[] {
    return o.attention.map((a) => {
        const money = [
            a.amount && f.money(a.amount, 'USD'),
            a.amount_try && f.money(a.amount_try, 'TRY'),
        ].filter(Boolean);
        const detail =
            money.length > 0
                ? money.join(' + ')
                : a.at
                  ? t(
                        a.kind === 'errors' || a.kind === 'mobile_errors'
                            ? 'adminHome.attention.lastSeen'
                            : 'adminHome.attention.nextDue',
                        { time: f.time(a.at) },
                    )
                  : undefined;
        return {
            key: a.kind,
            kind: a.kind,
            tone: TONE[a.level],
            title: t('adminHome.attention.row', {
                label: t(`adminHome.attention.kind.${a.kind}`),
                count: a.count,
            }),
            ...(detail && { detail }),
            href: ADMIN_LISTS[a.kind],
            action: t(`adminHome.actions.${ADMIN_ACTIONS[a.kind]}`),
        };
    });
}

/** The "{n} things wait for you" number: info rows never count. */
export function adminWaitingCount(o: Overview): number {
    return o.attention.filter((a) => a.level !== 'info').length;
}

export type AdminFigureKey = 'signups' | 'revenue' | 'messages' | 'companies';

export type AdminFigure = Figure<AdminFigureKey> & {
    /** Revenue: the decimal strings behind value and previous. */
    money?: { currency: 'USD' | 'TRY'; amount: string; previous: string };
    /** Revenue: what came in in the other currency, when anything did. */
    other?: { currency: 'TRY'; amount: string };
};

/**
 * The four figures of the period against the one before: new companies,
 * money received, messages, companies with messages. Revenue is in
 * dollars with the lira of older documents beside it; lira alone until the
 * first dollar. A figure zero in both periods is left out.
 */
export function adminFigures(o: Overview): AdminFigure[] {
    const m = o.metrics;
    const count = (
        key: AdminFigureKey,
        x: Schemas['PlatformMetric'],
    ): AdminFigure => ({
        key,
        value: x.value,
        previous: x.previous,
        better: 'up',
    });
    const usd = Number(m.revenue) !== 0 || Number(m.previous_revenue) !== 0;
    const [currency, amount, previous] = usd
        ? (['USD', m.revenue, m.previous_revenue] as const)
        : (['TRY', m.revenue_try, m.previous_revenue_try] as const);
    const revenue: AdminFigure = {
        key: 'revenue',
        value: Number(amount) || 0,
        previous: Number(previous) || 0,
        better: 'up',
        money: { currency, amount, previous },
        ...(usd &&
            Number(m.revenue_try) !== 0 && {
                other: { currency: 'TRY', amount: m.revenue_try },
            }),
    };
    return visibleFigures([
        count('signups', m.signups),
        revenue,
        count('messages', m.messages),
        count('companies', m.companies_with_messages),
    ]);
}

/**
 * The sentence under the heading, from templates: tickets past their
 * deadline, else failed card payments, else open errors; null when none
 * waits.
 */
export function adminSummary(o: Overview, t: Translate): string | null {
    const by = (k: AdminKind) => o.attention.find((a) => a.kind === k);
    const tickets = by('overdue_tickets');
    if (tickets)
        return t('adminHome.summary.overdueTickets', { count: tickets.count });
    const cards = by('failed_cards');
    if (cards)
        return t('adminHome.summary.failedCards', { count: cards.count });
    const errors = by('errors');
    if (errors) return t('adminHome.summary.errors', { count: errors.count });
    return null;
}

/**
 * The system line's state: red (down) only when a component fails; unknown
 * when the health could not be read.
 */
export function healthState(
    h: Pick<Schemas['PlatformSystemHealth'], 'components'> | null,
): { state: 'ok' | 'down' | 'unknown'; failing: string[] } {
    if (!h) return { state: 'unknown', failing: [] };
    const failing = Object.entries(h.components)
        .filter(([, c]) => c.status !== 'ok')
        .map(([k]) => k);
    return { state: failing.length > 0 ? 'down' : 'ok', failing };
}
