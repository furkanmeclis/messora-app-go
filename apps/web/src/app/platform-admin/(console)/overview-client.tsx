'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
    AlertTriangle,
    Building2,
    CheckCircle2,
    ChevronRight,
    CircleAlert,
    Clock,
    CreditCard,
    Gem,
    Handshake,
    Inbox,
    LifeBuoy,
    Phone,
    ShieldCheck,
    Wallet,
} from 'lucide-react';
import { useMoney } from '@/components/billing';
import { useFormatDateTime } from '@/components/display-preferences';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import { DailyChart } from './daily-chart';
import { Metrics, useNum, type Metric } from './google/google-ui';

type Overview = Schemas['PlatformOverview'];
type Attention = Schemas['PlatformAttention'];
type Event = Schemas['PlatformRecentEvent'];

/** The list in the panel that shows what is counted. */
const LISTS: Record<Attention['kind'], string> = {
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

const LEVELS = {
    critical: {
        icon: CircleAlert,
        text: 'text-destructive',
        bg: 'bg-destructive/10',
    },
    warning: { icon: AlertTriangle, text: 'text-warning', bg: 'bg-warning/10' },
    info: { icon: Clock, text: 'text-muted-foreground', bg: 'bg-muted' },
} as const;

/** What waits for the team, by urgency; each row opens its list. */
export function AttentionCard({ items }: { items: Attention[] }) {
    const t = useT();
    const money = useMoney();
    const when = useFormatDateTime();
    return (
        <Card data-testid="attention">
            <CardHeader>
                <CardTitle className="text-base">
                    {t('adminHome.attention.title')}
                </CardTitle>
            </CardHeader>
            <CardContent>
                {items.length === 0 ? (
                    <div className="flex items-center gap-4 rounded-lg bg-success/5 p-4 ring-1 ring-success/20">
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-success/10 text-success">
                            <CheckCircle2 className="size-5" aria-hidden />
                        </span>
                        <div>
                            <p className="font-medium">
                                {t('adminHome.attention.empty')}
                            </p>
                            <p className="text-sm text-muted-foreground">
                                {t('adminHome.attention.emptyHint')}
                            </p>
                        </div>
                    </div>
                ) : (
                    <div className="grid gap-5">
                        {(['critical', 'warning', 'info'] as const).map(
                            (level) => {
                                const rows = items.filter(
                                    (i) => i.level === level,
                                );
                                if (rows.length === 0) return null;
                                const l = LEVELS[level];
                                return (
                                    <section key={level} data-level={level}>
                                        <h3
                                            className={cn(
                                                'mb-1.5 flex items-center gap-1.5 text-xs font-semibold',
                                                l.text,
                                            )}
                                        >
                                            <l.icon
                                                className="size-3.5"
                                                aria-hidden
                                            />
                                            {t(
                                                `adminHome.attention.level.${level}`,
                                            )}
                                        </h3>
                                        <ul className="grid gap-x-6 md:grid-cols-2">
                                            {rows.map((i) => (
                                                <li
                                                    key={i.kind}
                                                    className="min-w-0"
                                                >
                                                    <Link
                                                        href={LISTS[i.kind]}
                                                        className="group -mx-2 flex items-center gap-3 rounded-lg p-2 transition-colors outline-none hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50"
                                                        data-testid={`attention-${i.kind}`}
                                                    >
                                                        <span
                                                            className={cn(
                                                                'flex h-8 min-w-8 items-center justify-center rounded-lg px-2 text-sm font-semibold text-foreground tabular-nums',
                                                                l.bg,
                                                            )}
                                                        >
                                                            {i.count}
                                                        </span>
                                                        <span className="min-w-0 flex-1 text-sm">
                                                            <span className="block font-medium">
                                                                {t(
                                                                    `adminHome.attention.kind.${i.kind}`,
                                                                )}
                                                            </span>
                                                            {(i.amount ||
                                                                i.amount_try ||
                                                                i.at) && (
                                                                <span
                                                                    className="block text-xs text-muted-foreground"
                                                                    suppressHydrationWarning
                                                                >
                                                                    {i.amount ||
                                                                    i.amount_try
                                                                        ? [
                                                                              i.amount &&
                                                                                  money(
                                                                                      i.amount,
                                                                                      'USD',
                                                                                  ),
                                                                              i.amount_try &&
                                                                                  money(
                                                                                      i.amount_try,
                                                                                      'TRY',
                                                                                  ),
                                                                          ]
                                                                              .filter(
                                                                                  Boolean,
                                                                              )
                                                                              .join(
                                                                                  ' + ',
                                                                              )
                                                                        : t(
                                                                              i.kind ===
                                                                                  'errors' ||
                                                                                  i.kind ===
                                                                                      'mobile_errors'
                                                                                  ? 'adminHome.attention.lastSeen'
                                                                                  : 'adminHome.attention.nextDue',
                                                                              {
                                                                                  time: when(
                                                                                      i.at!,
                                                                                  ),
                                                                              },
                                                                          )}
                                                                </span>
                                                            )}
                                                        </span>
                                                        <ChevronRight
                                                            className="size-4 shrink-0 text-muted-foreground/60 transition-transform group-hover:translate-x-0.5"
                                                            aria-hidden
                                                        />
                                                    </Link>
                                                </li>
                                            ))}
                                        </ul>
                                    </section>
                                );
                            },
                        )}
                    </div>
                )}
            </CardContent>
        </Card>
    );
}

type Series = 'revenue' | 'messages' | 'signups';
const CHARTS = ['revenue', 'messages', 'signups'] as const;

/** The period's figures against the one before, and one of them by day. */
export function BusinessSection({ overview: o }: { overview: Overview }) {
    const t = useT();
    const num = useNum();
    const money = useMoney();
    const m = o.metrics;
    // Dollars, and beside them what still came in for lira documents. Only
    // lira until the first dollar payment.
    const lira = Number(m.revenue) === 0 && Number(m.revenue_try) > 0;
    const [main, other] = lira
        ? (['TRY', 'USD'] as const)
        : (['USD', 'TRY'] as const);
    const [now, before] = lira
        ? [m.revenue_try, m.previous_revenue_try]
        : [m.revenue, m.previous_revenue];
    // The figure that has something to show first.
    const [shown, setShown] = useState<Series>(() =>
        Number(now) > 0
            ? 'revenue'
            : m.messages.value > 0
              ? 'messages'
              : m.signups.value > 0
                ? 'signups'
                : 'revenue',
    );
    const items: Metric<Series | 'companies'>[] = [
        {
            id: 'revenue',
            label: t('adminHome.business.revenue'),
            value: money(now, main),
            now: Number(now),
            before: Number(before),
            beforeText: money(before, main),
            note:
                !lira && Number(m.revenue_try) > 0
                    ? `+ ${money(m.revenue_try, 'TRY')}`
                    : undefined,
        },
        {
            id: 'messages',
            label: t('adminHome.business.messages'),
            value: num(m.messages.value),
            now: m.messages.value,
            before: m.messages.previous,
            beforeText: num(m.messages.previous),
            note:
                m.failed_messages.value > 0
                    ? t('adminHome.business.failedNote', {
                          count: num(m.failed_messages.value),
                      })
                    : undefined,
        },
        {
            id: 'signups',
            label: t('adminHome.business.signups'),
            value: num(m.signups.value),
            now: m.signups.value,
            before: m.signups.previous,
            beforeText: num(m.signups.previous),
        },
        {
            id: 'companies',
            label: t('adminHome.business.companies'),
            value: num(m.companies_with_messages.value),
            now: m.companies_with_messages.value,
            before: m.companies_with_messages.previous,
            beforeText: num(m.companies_with_messages.previous),
            note: t('adminHome.business.of', { count: num(o.tenants) }),
        },
    ];
    return (
        <section className="grid gap-3" data-testid="business">
            <h2 className="text-base font-semibold">
                {t('adminHome.business.title', { count: o.days })}
            </h2>
            <Metrics
                items={items}
                days={o.days}
                selected={shown}
                selectable={CHARTS}
                onSelect={(id) => id !== 'companies' && setShown(id)}
            />
            <Card>
                <CardHeader>
                    <CardTitle className="text-sm">
                        {t(`adminHome.business.perDay.${shown}`)}
                    </CardTitle>
                </CardHeader>
                <CardContent className="grid gap-3">
                    <DailyChart
                        testId="overview-chart"
                        series={
                            shown === 'messages'
                                ? [
                                      {
                                          id: 'outbound',
                                          label: t(
                                              'adminHome.business.outbound',
                                          ),
                                      },
                                      {
                                          id: 'inbound',
                                          label: t(
                                              'adminHome.business.inbound',
                                          ),
                                      },
                                  ]
                                : [
                                      {
                                          id: shown,
                                          label: t(
                                              `adminHome.business.${shown}`,
                                          ),
                                      },
                                  ]
                        }
                        extra={
                            shown === 'messages'
                                ? {
                                      id: 'failed',
                                      label: t('adminHome.business.failed'),
                                  }
                                : shown === 'revenue' &&
                                    !lira &&
                                    Number(m.revenue_try) > 0
                                  ? {
                                        id: 'revenue_other',
                                        label: `${t('adminHome.business.revenue')} (${other})`,
                                        format: (v) =>
                                            money(v.toFixed(2), other),
                                    }
                                  : undefined
                        }
                        points={o.series.map((d) => ({
                            ...d,
                            revenue: Number(lira ? d.revenue_try : d.revenue),
                            revenue_other: Number(
                                lira ? d.revenue : d.revenue_try,
                            ),
                        }))}
                        format={
                            // useMoney reads a number as minor units.
                            shown === 'revenue'
                                ? (v) => money(v.toFixed(2), main)
                                : num
                        }
                        empty={t(`adminHome.business.empty.${shown}`)}
                        emptyHint={t('adminHome.business.emptyHint')}
                    />
                    {shown === 'messages' && (
                        <p className="text-xs text-muted-foreground">
                            {t('adminHome.business.counted')}
                        </p>
                    )}
                </CardContent>
            </Card>
        </section>
    );
}

const EVENTS: Record<
    Event['kind'],
    { icon: React.ElementType; href: (e: Event) => string }
> = {
    company_created: {
        icon: Building2,
        href: (e) => `/tenants/${e.ref_id}`,
    },
    payment: {
        icon: Wallet,
        href: (e) => `/tenants/${e.tenant?.id}?tab=billing`,
    },
    card_failed: {
        icon: CreditCard,
        href: (e) => `/tenants/${e.tenant?.id}?tab=billing`,
    },
    ticket: { icon: LifeBuoy, href: (e) => `/tickets/${e.ref_id}` },
    plan_request: { icon: Gem, href: () => '/plan-requests' },
    data_request: { icon: ShieldCheck, href: () => '/data-requests' },
    provider_application: {
        icon: Handshake,
        href: (e) => `/providers?id=${e.ref_id}`,
    },
    number_connected: { icon: Phone, href: (e) => `/onboardings/${e.ref_id}` },
};

/** The latest events, each with a link to its record. */
export function RecentCard({ events }: { events: Event[] }) {
    const t = useT();
    const money = useMoney();
    const when = useFormatDateTime();
    return (
        <Card data-testid="recent">
            <CardHeader>
                <CardTitle className="text-base">
                    {t('adminHome.recent.title')}
                </CardTitle>
            </CardHeader>
            <CardContent>
                {events.length === 0 ? (
                    <p className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
                        <Inbox className="size-4" aria-hidden />
                        {t('adminHome.recent.empty')}
                    </p>
                ) : (
                    <ol className="grid">
                        {events.map((e) => {
                            const { icon: Icon, href } = EVENTS[e.kind];
                            // Free text only where it says more than the kind.
                            const what =
                                e.kind === 'ticket' ||
                                e.kind === 'provider_application'
                                    ? e.title
                                    : e.amount
                                      ? money(e.amount, e.currency ?? 'USD')
                                      : '';
                            return (
                                <li
                                    key={`${e.kind}-${e.ref_id}-${e.at}`}
                                    className="min-w-0"
                                >
                                    <Link
                                        href={href(e)}
                                        className="-mx-2 flex gap-3 rounded-lg p-2 transition-colors outline-none hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50"
                                    >
                                        <span
                                            className={cn(
                                                'mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground',
                                                e.kind === 'card_failed' &&
                                                    'bg-destructive/10 text-destructive',
                                            )}
                                        >
                                            <Icon
                                                className="size-3.5"
                                                aria-hidden
                                            />
                                        </span>
                                        <span className="min-w-0 flex-1 text-sm">
                                            <span className="flex items-baseline justify-between gap-3">
                                                <span className="truncate font-medium">
                                                    {t(
                                                        `adminHome.recent.kind.${e.kind}`,
                                                    )}
                                                </span>
                                                <time
                                                    dateTime={e.at}
                                                    className="shrink-0 text-xs text-muted-foreground tabular-nums"
                                                    suppressHydrationWarning
                                                >
                                                    {when(e.at)}
                                                </time>
                                            </span>
                                            <span className="block truncate text-muted-foreground">
                                                {[e.tenant?.name, what]
                                                    .filter(Boolean)
                                                    .join(' · ')}
                                            </span>
                                        </span>
                                    </Link>
                                </li>
                            );
                        })}
                    </ol>
                )}
            </CardContent>
        </Card>
    );
}
