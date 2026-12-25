import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import {
    Building2,
    CheckCircle2,
    ChevronRight,
    CircleAlert,
    CircleHelp,
    CirclePlus,
    LayoutDashboard,
    MessageSquareText,
    MessageSquareX,
    Trophy,
    TrendingUp,
    Users,
    Wallet,
} from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { getT } from '@/i18n/server';
import type { MessageKey, Translate } from '@/i18n/translate';
import { healthState, moneyMetrics, SETUP_LINKS } from '@/lib/admin-home';
import { trendPoints } from '@/lib/admin-period';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import { KpiStrip, RankedCard } from './dashboard/cards';
import { TrendCard } from './dashboard/charts';
import {
    cardRead,
    DashboardHeading,
    readPeriod,
    Slot,
    type PeriodParams,
} from './dashboard/server';
import { StatusDonut, TopPayers } from './dashboard/shared';
import { AdminAttention, RecentCard } from './overview-client';

type Activity = Schemas['PlatformActivity'];

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('platform.nav.sections.today') };
}

/**
 * Today: the period's figures against the one before, what waits for the
 * team, who the customers are, the system in one line and what happened.
 */
export default async function OverviewPage({
    searchParams,
}: {
    searchParams: PeriodParams;
}) {
    const [t, p] = await Promise.all([getT(), readPeriod(searchParams)]);
    return (
        <div data-testid="admin-home">
            <DashboardHeading
                icon={<LayoutDashboard />}
                title={t('platform.nav.sections.today')}
                period={p}
                testId="admin-home-heading"
            />
            <div className="grid gap-4">
                <Slot<Activity>
                    path={`/platform/overview/activity${p.query}`}
                    kpi
                >
                    {({ metrics: m }) => (
                        <KpiStrip
                            testId="admin-kpis"
                            compare={p.compare}
                            items={[
                                ...moneyMetrics(m).map((x) => ({
                                    id: `revenue-${x.currency.toLowerCase()}`,
                                    label: t(
                                        `dashboard.revenueIn.${x.currency}`,
                                    ),
                                    icon: <Wallet />,
                                    value: x.value,
                                    previous: x.previous,
                                    unit: x.currency,
                                    href: `/billing?from=${p.from}&to=${p.to}`,
                                })),
                                {
                                    id: 'signups',
                                    label: t('adminHome.figures.signups'),
                                    icon: <CirclePlus />,
                                    value: m.signups.value,
                                    previous: m.signups.previous,
                                    unit: 'count',
                                },
                                {
                                    id: 'companies',
                                    label: t('adminHome.figures.companies'),
                                    icon: <Building2 />,
                                    value: m.companies_with_messages.value,
                                    previous:
                                        m.companies_with_messages.previous,
                                    unit: 'count',
                                },
                                {
                                    id: 'messages',
                                    label: t('adminHome.figures.messages'),
                                    icon: <MessageSquareText />,
                                    value: m.messages.value,
                                    previous: m.messages.previous,
                                    unit: 'count',
                                },
                                {
                                    id: 'failed',
                                    label: t('adminHome.daily.failed'),
                                    icon: <MessageSquareX />,
                                    value: m.failed_messages.value,
                                    previous: m.failed_messages.previous,
                                    unit: 'count',
                                    lowerIsBetter: true,
                                },
                            ]}
                        />
                    )}
                </Slot>
                <div className="grid gap-4 lg:grid-cols-3">
                    <Slot<Activity>
                        path={`/platform/overview/activity${p.query}`}
                        className="lg:col-span-2"
                    >
                        {(a) => {
                            const of = (
                                value: (
                                    d: Activity['series'][number],
                                ) => number,
                            ) =>
                                trendPoints(a.series, a.previous_series, value);
                            const messages = of((d) => d.inbound + d.outbound);
                            return (
                                <TrendCard
                                    testId="trend"
                                    icon={<TrendingUp />}
                                    title={t('dashboard.trend.title')}
                                    compare={p.compare}
                                    weekly={messages.weekly}
                                    views={[
                                        {
                                            id: 'messages',
                                            label: t(
                                                'adminHome.figures.messages',
                                            ),
                                            unit: 'count',
                                            points: messages.points,
                                            empty: t(
                                                'adminHome.daily.empty.messages',
                                            ),
                                            note: t('adminHome.daily.counted'),
                                        },
                                        ...moneyMetrics(a.metrics).map((x) => ({
                                            id: x.currency.toLowerCase(),
                                            label: t(
                                                `dashboard.revenueIn.${x.currency}`,
                                            ),
                                            unit: x.currency,
                                            points: of((d) =>
                                                Number(
                                                    x.currency === 'USD'
                                                        ? d.revenue
                                                        : d.revenue_try,
                                                ),
                                            ).points,
                                            empty: t(
                                                'adminHome.daily.empty.revenue',
                                            ),
                                        })),
                                        {
                                            id: 'signups',
                                            label: t(
                                                'adminHome.figures.signups',
                                            ),
                                            unit: 'count',
                                            points: of((d) => d.signups).points,
                                            empty: t(
                                                'adminHome.daily.empty.signups',
                                            ),
                                        },
                                    ]}
                                />
                            );
                        }}
                    </Slot>
                    <Slot<
                        Schemas['PlatformAttention'][]
                    > path="/platform/overview/attention">
                        {(attention) => (
                            <AdminAttention attention={attention} />
                        )}
                    </Slot>
                    <Slot<
                        Schemas['PlatformBillingOverview']
                    > path="/platform/billing/overview">
                        {(o) => (
                            <StatusDonut counts={o.counts} icon={<Users />} />
                        )}
                    </Slot>
                    <Slot<Schemas['PlatformTopCompany'][]>
                        path={`/platform/overview/top-companies${p.query}`}
                    >
                        {(list) => (
                            <RankedCard
                                testId="top-messages"
                                icon={<Trophy />}
                                title={t('dashboard.topMessages')}
                                compare={p.compare}
                                empty={t('adminHome.daily.empty.messages')}
                                views={[
                                    {
                                        id: 'messages',
                                        label: t('adminHome.figures.messages'),
                                        unit: 'count',
                                        rows: list.slice(0, 7).map((c) => ({
                                            id: c.tenant.id,
                                            label: c.tenant.name,
                                            value: c.messages.value,
                                            previous: c.messages.previous,
                                            href: `/tenants/${c.tenant.id}`,
                                        })),
                                    },
                                ]}
                            />
                        )}
                    </Slot>
                    <Slot<Schemas['PlatformRevenue']>
                        path={`/platform/billing/revenue${p.query}`}
                    >
                        {(r) => (
                            <TopPayers
                                revenue={r}
                                compare={p.compare}
                                icon={<Wallet />}
                            />
                        )}
                    </Slot>
                </div>
                <Suspense
                    fallback={<Skeleton className="h-11 w-full rounded-xl" />}
                >
                    <SystemLine />
                </Suspense>
                <Slot<
                    Schemas['PlatformRecentEvent'][]
                > path="/platform/overview/recent">
                    {(events) => <RecentCard events={events} />}
                </Slot>
            </div>
        </div>
    );
}

/**
 * The system in one sentence: red only when a component is down. While a
 * part of the installation is not set up, a list says which, with the way
 * there, instead of "Everything works".
 */
async function SystemLine() {
    const [t, h, setup] = await Promise.all([
        getT(),
        cardRead('/platform/system/health') as Promise<
            Schemas['PlatformSystemHealth'] | null
        >,
        cardRead('/platform/overview/setup') as Promise<
            Schemas['PlatformSetupItem'][] | null
        >,
    ]);
    const { state: health, failing } = healthState(h);
    // What could not be read is not called fine.
    const state = health === 'ok' && !setup ? 'unknown' : health;
    const missing = setup && setup.length > 0 && (
        <SetupCard items={setup} t={t} />
    );
    if (missing && state !== 'down') return missing;
    const Icon =
        state === 'ok'
            ? CheckCircle2
            : state === 'down'
              ? CircleAlert
              : CircleHelp;
    const text =
        state === 'ok'
            ? t('adminHome.system.ok')
            : state === 'down'
              ? t('adminHome.system.problem', {
                    names: failing
                        .map((k) =>
                            t(`ops.health.componentNames.${k}` as MessageKey),
                        )
                        .join(', '),
                })
              : t('adminHome.system.unknown');
    const line = (
        <Link
            href="/system"
            className={cn(
                'group flex items-center gap-2.5 rounded-xl bg-card px-4 py-3 text-sm ring-1 ring-foreground/10 transition-colors outline-none hover:bg-muted/40 focus-visible:ring-3 focus-visible:ring-ring/50',
                state === 'down' &&
                    'bg-destructive/5 text-destructive ring-destructive/30',
            )}
            data-testid="overview-system"
            data-healthy={state === 'ok'}
            data-state={state}
        >
            <Icon
                className={cn(
                    'size-4 shrink-0',
                    state === 'ok' && 'text-success',
                    state === 'unknown' && 'text-muted-foreground',
                )}
                aria-hidden
            />
            <span className="min-w-0 flex-1 font-medium">{text}</span>
            {h && (
                <span className="hidden shrink-0 text-xs text-muted-foreground sm:inline">
                    {[
                        t('adminHome.system.failedJobs', {
                            count: h.failed_jobs.total,
                        }),
                        t('adminHome.system.version', { version: h.version }),
                    ].join(' · ')}
                </span>
            )}
            <ChevronRight
                className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                aria-hidden
            />
        </Link>
    );
    return missing ? (
        <div className="grid gap-4">
            {line}
            {missing}
        </div>
    ) : (
        line
    );
}

/** What is still to be set up, one link each. */
function SetupCard({
    items,
    t,
}: {
    items: Schemas['PlatformSetupItem'][];
    t: Translate;
}) {
    return (
        <section
            aria-labelledby="setup-missing"
            className="rounded-xl bg-warning/5 px-4 py-3 text-sm ring-1 ring-warning/40"
            data-testid="overview-setup"
        >
            <h2
                id="setup-missing"
                className="flex items-center gap-2.5 font-medium"
            >
                <CircleAlert
                    className="size-4 shrink-0 text-warning"
                    aria-hidden
                />
                {t('adminHome.setup.title')}
            </h2>
            <ul className="mt-1 grid gap-0.5">
                {items.map(({ kind }) => (
                    <li key={kind}>
                        <Link
                            href={SETUP_LINKS[kind]}
                            className="group -mx-2 flex items-center gap-2.5 rounded-lg px-2 py-2 transition-colors outline-none hover:bg-muted/40 focus-visible:ring-3 focus-visible:ring-ring/50"
                            data-testid={`setup-${kind}`}
                        >
                            <span className="min-w-0 flex-1 pl-6.5">
                                <span className="block">
                                    {t(`adminHome.setup.${kind}.title`)}
                                </span>
                                <span className="block text-xs text-muted-foreground">
                                    {t(`adminHome.setup.${kind}.hint`)}
                                </span>
                            </span>
                            <ChevronRight
                                className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                                aria-hidden
                            />
                        </Link>
                    </li>
                ))}
            </ul>
        </section>
    );
}
