import type { Schemas } from './types';

/**
 * A company's page in the platform admin panel: its tabs and what stands out
 * about the company. Pure functions: unit-tested.
 */

export const COMPANY_TABS = [
    'overview',
    'whatsapp',
    'people',
    'billing',
    'support',
    'settings',
    'audit',
] as const;
export type CompanyTab = (typeof COMPANY_TABS)[number];

export function companyTab(v: string | undefined): CompanyTab {
    return COMPANY_TABS.find((t) => t === v) ?? 'overview';
}

export type CompanySignal = {
    kind:
        | 'past_due'
        | 'read_only'
        | 'account_error'
        | 'number_restricted'
        | 'quality_red'
        | 'webhooks_failing'
        | 'overdue_proforma'
        | 'no_owner'
        | 'trial_ended'
        | 'trial_ending'
        | 'quality_yellow'
        | 'token_warning'
        | 'over_limit'
        | 'credits_low'
        | 'no_number'
        | 'quiet'
        | 'open_tickets';
    level: 'critical' | 'warning' | 'info';
    tab: CompanyTab;
    count?: number;
    at?: string;
};

type Input = {
    tenant: Pick<
        Schemas['PlatformTenantDetail'],
        'subscription_status' | 'trial_ends_at' | 'owners' | 'created_at'
    >;
    insight: Pick<
        Schemas['PlatformTenantInsight'],
        'accounts' | 'webhooks' | 'last_message_on'
    > | null;
    plan: Pick<Schemas['PlanOverview'], 'usage' | 'ai_credits'> | null;
    proformas: Pick<Schemas['Proforma'], 'status' | 'due_at'>[];
    openTickets: number;
};

const DAY = 24 * 3600 * 1000;
const QUIET_DAYS = 14;

/** What stands out about a company, the most urgent first. */
export function companySignals(i: Input, now = Date.now()): CompanySignal[] {
    const out: CompanySignal[] = [];
    const add = (
        kind: CompanySignal['kind'],
        level: CompanySignal['level'],
        tab: CompanyTab,
        more: { count?: number; at?: string } = {},
    ) => {
        if (more.count !== 0) out.push({ kind, level, tab, ...more });
    };
    const { tenant: t, insight } = i;
    if (t.subscription_status === 'read_only')
        add('read_only', 'critical', 'billing');
    if (t.subscription_status === 'past_due')
        add('past_due', 'critical', 'billing');
    add('overdue_proforma', 'critical', 'billing', {
        count: i.proformas.filter(
            (p) =>
                (p.status === 'open' || p.status === 'partially_paid') &&
                new Date(p.due_at).getTime() < now,
        ).length,
    });
    const accounts = insight?.accounts ?? [];
    const numbers = accounts.flatMap((a) => a.numbers);
    const quality = (v: string) =>
        numbers.filter((n) => n.quality.toUpperCase() === v).length;
    add('account_error', 'critical', 'whatsapp', {
        count: accounts.filter((a) => a.status === 'error').length,
    });
    add('number_restricted', 'critical', 'whatsapp', {
        count: numbers.filter((n) =>
            ['RESTRICTED', 'BANNED', 'FLAGGED'].includes(
                n.meta_status.toUpperCase(),
            ),
        ).length,
    });
    add('quality_red', 'critical', 'whatsapp', { count: quality('RED') });
    if (t.owners.length === 0) add('no_owner', 'warning', 'people');
    if (t.subscription_status === 'trial' && t.trial_ends_at) {
        const left = new Date(t.trial_ends_at).getTime() - now;
        if (left < 0)
            add('trial_ended', 'warning', 'billing', { at: t.trial_ends_at });
        else if (left < 7 * DAY)
            add('trial_ending', 'warning', 'billing', { at: t.trial_ends_at });
    }
    add('quality_yellow', 'warning', 'whatsapp', { count: quality('YELLOW') });
    add('token_warning', 'warning', 'whatsapp', {
        count: accounts.filter((a) => a.token_warning).length,
    });
    add('webhooks_failing', 'warning', 'overview', {
        count: (insight?.webhooks ?? []).filter(
            (w) => w.failing_since || w.disabled_reason,
        ).length,
    });
    add('over_limit', 'warning', 'billing', {
        count: (i.plan?.usage ?? []).filter((u) => u.over).length,
    });
    const c = i.plan?.ai_credits;
    if (c && !c.unlimited && c.granted > 0 && c.remaining < c.granted * 0.1)
        add('credits_low', 'warning', 'billing');
    if (insight) {
        const created = new Date(t.created_at).getTime();
        if (numbers.length === 0) add('no_number', 'info', 'whatsapp');
        else if (
            insight.last_message_on &&
            now - new Date(insight.last_message_on).getTime() > QUIET_DAYS * DAY
        )
            add('quiet', 'info', 'overview', { at: insight.last_message_on });
        else if (!insight.last_message_on && now - created > QUIET_DAYS * DAY)
            add('quiet', 'info', 'overview');
    }
    add('open_tickets', 'info', 'support', { count: i.openTickets });
    return out;
}
