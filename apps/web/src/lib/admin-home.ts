import type { Translate } from '../i18n/translate.ts';
import type { AttentionItem } from './home.ts';
import type { Schemas } from './types.ts';

// The platform admin's "Today", fed by GET /platform/overview/*.

type Attention = Schemas['PlatformAttention'];
export type AdminKind = Attention['kind'];

/** The list in the panel that shows what is counted, filtered. */
export const ADMIN_LISTS: Record<AdminKind, string> = {
    failed_cards: '/card-payments',
    overdue_tickets: '/tickets?status=open',
    errors: '/errors?status=open',
    failed_data_requests: '/data-requests?status=failed',
    workspace_deletions: '/workspace-deletions',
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
    feedback_answers: '/feedback/answers?status=new',
    feedback_to_remove: '/feedback/publications?state=to_remove',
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
    workspace_deletions: 'review',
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
    feedback_answers: 'review',
    feedback_to_remove: 'review',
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
    attention: Attention[],
    t: Translate,
    f: AdminFormat,
): AdminRow[] {
    return attention.map((a) => {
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

/** The "{n} things wait for you" number: every row the card lists. */
export function adminWaitingCount(attention: Attention[]): number {
    return attention.length;
}

/**
 * The money received, per currency and never added up: dollars, and lira
 * beside them when any came in; lira alone until the first dollar.
 */
export function moneyMetrics(
    m: Pick<
        Schemas['PlatformOverviewMetrics'],
        'revenue' | 'previous_revenue' | 'revenue_try' | 'previous_revenue_try'
    >,
): { currency: 'USD' | 'TRY'; value: number; previous: number }[] {
    const usd = {
        currency: 'USD' as const,
        value: Number(m.revenue),
        previous: Number(m.previous_revenue),
    };
    const lira = {
        currency: 'TRY' as const,
        value: Number(m.revenue_try),
        previous: Number(m.previous_revenue_try),
    };
    if (!lira.value && !lira.previous) return [usd];
    return usd.value || usd.previous ? [usd, lira] : [lira];
}

type SetupKind = Schemas['PlatformSetupItem']['kind'];

/** Where each part of the installation that is missing is set up. */
export const SETUP_LINKS: Record<SetupKind, string> = {
    ai_key: '/settings/ai',
    alert_recipients: '/settings/alerts',
    backup_check: '/system',
    backup_overdue: '/system',
    company_details: '/settings/billing',
};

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
