import type { Metadata } from 'next';
import {
    CalendarClock,
    CreditCard,
    FileClock,
    Landmark,
    Package,
    ReceiptText,
    Repeat,
    TrendingUp,
    Undo2,
    Users,
    Wallet,
} from 'lucide-react';
import { getLocale, getT } from '@/i18n/server';
import { trendPoints } from '@/lib/admin-period';
import { formatMoney } from '@/lib/billing';
import type { Schemas } from '@/lib/types';
import { KpiStrip, RankedCard } from '../dashboard/cards';
import { DonutCard, TrendCard } from '../dashboard/charts';
import {
    DashboardHeading,
    readPeriod,
    Slot,
    type PeriodParams,
} from '../dashboard/server';
import { StatusDonut, TopPayers } from '../dashboard/shared';

type Revenue = Schemas['PlatformRevenue'];
type Overview = Schemas['PlatformBillingOverview'];

const SOURCES = {
    card: 'var(--chart-1)',
    transfer: 'var(--chart-2)',
} as const;
const KINDS = [
    'subscription',
    'upgrade',
    'ai_credits',
    'message_balance',
    'extension',
] as const;

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('billing.admin.overview.title') };
}

/**
 * The money received in a period against the one before, what it was for
 * and who paid; then what recurs and what waits as of now. Dollars and
 * lira are shown apart, never added.
 */
export default async function BillingOverviewPage({
    searchParams,
}: {
    searchParams: PeriodParams;
}) {
    const [t, locale, p] = await Promise.all([
        getT(),
        getLocale(),
        readPeriod(searchParams),
    ]);
    const revenue = `/platform/billing/revenue${p.query}`;
    const lira = (v: string) =>
        Number(v) > 0 ? `+ ${formatMoney(v, 'TRY', locale)}` : undefined;
    return (
        <>
            <DashboardHeading
                icon={<TrendingUp />}
                title={t('billing.admin.overview.title')}
                period={p}
            />
            <div className="grid gap-4" data-testid="revenue-summary">
                <Slot<Revenue> path={revenue} kpi>
                    {({ currencies }) => (
                        <KpiStrip
                            testId="revenue-kpis"
                            compare={p.compare}
                            items={[
                                ...currencies.map((c) => ({
                                    id: `collected-${c.currency.toLowerCase()}`,
                                    label: t(
                                        `dashboard.revenueIn.${c.currency}`,
                                    ),
                                    icon: <Wallet />,
                                    value: Number(c.collected),
                                    previous: Number(c.previous_collected),
                                    unit: c.currency,
                                    note: t('dashboard.fromCompanies', {
                                        count: c.companies.value,
                                    }),
                                })),
                                {
                                    id: 'payments',
                                    label: t('dashboard.payments'),
                                    icon: <ReceiptText />,
                                    value: currencies.reduce(
                                        (n, c) => n + c.payments.value,
                                        0,
                                    ),
                                    previous: currencies.reduce(
                                        (n, c) => n + c.payments.previous,
                                        0,
                                    ),
                                    unit: 'count',
                                },
                                ...currencies
                                    .filter(
                                        (c) =>
                                            c.currency === 'USD' ||
                                            Number(c.refunded) > 0 ||
                                            Number(c.previous_refunded) > 0,
                                    )
                                    .map((c) => ({
                                        id: `refunded-${c.currency.toLowerCase()}`,
                                        label: t(
                                            `dashboard.refundedIn.${c.currency}`,
                                        ),
                                        icon: <Undo2 />,
                                        value: Number(c.refunded),
                                        previous: Number(c.previous_refunded),
                                        unit: c.currency,
                                        lowerIsBetter: true,
                                    })),
                            ]}
                        />
                    )}
                </Slot>
                <div className="grid gap-4 lg:grid-cols-3">
                    <Slot<Schemas['PlatformActivity']>
                        path={`/platform/overview/activity${p.query}`}
                        className="lg:col-span-2"
                    >
                        {(a) => {
                            const usd = trendPoints(
                                a.series,
                                a.previous_series,
                                (d) => Number(d.revenue),
                            );
                            const hasLira =
                                Number(a.metrics.revenue_try) > 0 ||
                                Number(a.metrics.previous_revenue_try) > 0;
                            const empty = t('adminHome.daily.empty.revenue');
                            return (
                                <TrendCard
                                    testId="revenue-trend"
                                    icon={<TrendingUp />}
                                    title={t('dashboard.revenueTrend')}
                                    compare={p.compare}
                                    weekly={usd.weekly}
                                    views={[
                                        {
                                            id: 'usd',
                                            label: t('dashboard.currency.USD'),
                                            unit: 'USD',
                                            points: usd.points,
                                            empty,
                                        },
                                        ...(hasLira
                                            ? [
                                                  {
                                                      id: 'try',
                                                      label: t(
                                                          'dashboard.currency.TRY',
                                                      ),
                                                      unit: 'TRY' as const,
                                                      points: trendPoints(
                                                          a.series,
                                                          a.previous_series,
                                                          (d) =>
                                                              Number(
                                                                  d.revenue_try,
                                                              ),
                                                      ).points,
                                                      empty,
                                                  },
                                              ]
                                            : []),
                                    ]}
                                />
                            );
                        }}
                    </Slot>
                    <Slot<Revenue> path={revenue}>
                        {({ currencies }) => (
                            <DonutCard
                                testId="revenue-sources"
                                icon={<CreditCard />}
                                title={t('dashboard.sources.title')}
                                total={t('dashboard.total')}
                                empty={t('adminHome.daily.empty.revenue')}
                                views={currencies.map((c) => ({
                                    id: c.currency.toLowerCase(),
                                    label: t(
                                        `dashboard.currency.${c.currency}`,
                                    ),
                                    unit: c.currency,
                                    parts: (['card', 'transfer'] as const).map(
                                        (s) => ({
                                            id: s,
                                            label: t(`dashboard.sources.${s}`),
                                            color: SOURCES[s],
                                            value: Number(
                                                c.sources.find(
                                                    (x) => x.key === s,
                                                )?.amount ?? 0,
                                            ),
                                        }),
                                    ),
                                }))}
                            />
                        )}
                    </Slot>
                    <Slot<Revenue> path={revenue}>
                        {({ currencies }) => (
                            <RankedCard
                                testId="revenue-kinds"
                                icon={<Package />}
                                title={t('dashboard.kinds')}
                                compare={p.compare}
                                empty={t('adminHome.daily.empty.revenue')}
                                views={currencies.map((c) => ({
                                    id: c.currency.toLowerCase(),
                                    label: t(
                                        `dashboard.currency.${c.currency}`,
                                    ),
                                    unit: c.currency,
                                    rows: c.kinds.map((x) => {
                                        const kind = KINDS.find(
                                            (k) => k === x.key,
                                        );
                                        return {
                                            id: x.key,
                                            label: kind
                                                ? t(
                                                      `billing.proforma.kind.${kind}`,
                                                  )
                                                : x.key,
                                            value: Number(x.amount),
                                            previous: Number(x.previous_amount),
                                            note: t('dashboard.paymentCount', {
                                                count: x.payments,
                                            }),
                                        };
                                    }),
                                }))}
                            />
                        )}
                    </Slot>
                    <Slot<Revenue> path={revenue}>
                        {(r) => (
                            <TopPayers
                                revenue={r}
                                compare={p.compare}
                                icon={<Wallet />}
                            />
                        )}
                    </Slot>
                    <Slot<Overview> path="/platform/billing/overview">
                        {(o) => (
                            <StatusDonut counts={o.counts} icon={<Users />} />
                        )}
                    </Slot>
                </div>
                <div className="mt-2">
                    <h2 className="font-medium">{t('dashboard.now.title')}</h2>
                    <p className="text-sm text-muted-foreground">
                        {t('dashboard.now.hint')}
                    </p>
                </div>
                <Slot<Overview> path="/platform/billing/overview" kpi>
                    {(o) => (
                        <KpiStrip
                            testId="revenue-now"
                            stripe={false}
                            items={[
                                {
                                    id: 'mrr',
                                    label: t('billing.admin.overview.mrr'),
                                    icon: <Repeat />,
                                    value: Number(o.mrr),
                                    unit: 'USD',
                                    note: lira(o.mrr_try),
                                },
                                {
                                    id: 'arr',
                                    label: t('billing.admin.overview.arr'),
                                    icon: <CalendarClock />,
                                    value: Number(o.arr),
                                    unit: 'USD',
                                    note: lira(o.arr_try),
                                },
                                {
                                    id: 'open',
                                    label: t('billing.admin.overview.open'),
                                    icon: <FileClock />,
                                    value: Number(o.open_amount),
                                    unit: 'USD',
                                    note: lira(o.open_amount_try),
                                    href: '/proformas?status=open',
                                },
                                {
                                    id: 'unmatched',
                                    label: t(
                                        'billing.admin.overview.unmatched',
                                    ),
                                    icon: <Landmark />,
                                    value: o.unmatched_transfers,
                                    unit: 'count',
                                    href: '/payments?status=unmatched',
                                    tone:
                                        o.unmatched_transfers > 0
                                            ? 'warning'
                                            : undefined,
                                },
                                {
                                    id: 'pending-invoices',
                                    label: t(
                                        'billing.admin.overview.pendingInvoices',
                                    ),
                                    icon: <ReceiptText />,
                                    value: o.pending_invoices,
                                    unit: 'count',
                                    href: '/invoices?status=pending',
                                    tone:
                                        o.pending_invoices > 0
                                            ? 'warning'
                                            : undefined,
                                },
                            ]}
                        />
                    )}
                </Slot>
            </div>
        </>
    );
}
