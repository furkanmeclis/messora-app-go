import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { CheckCircle2, ChevronRight, CircleAlert, Gauge } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { getLocale, getT } from '@/i18n/server';
import type { MessageKey } from '@/i18n/translate';
import { formatMoney, PRICE_CURRENCY } from '@/lib/billing';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { Heading } from './heading';
import { AttentionCard, BusinessSection, RecentCard } from './overview-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('platform.overview.title') };
}

/** What waits, how the business moves and what happened last. */
export default async function OverviewPage() {
    const [t, o, billing] = await Promise.all([
        getT(),
        papi<Schemas['PlatformOverview']>('/platform/overview').then(
            (r) => r.data,
        ),
        papi<Schemas['PlatformBillingOverview']>('/platform/billing/overview')
            .then((r) => r.data)
            .catch(() => null),
    ]);
    return (
        <>
            <Heading
                icon={<Gauge />}
                title={t('platform.overview.title')}
                description={t('adminHome.description')}
            />
            <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
                <div className="grid min-w-0 gap-6">
                    <AttentionCard items={o.attention} />
                    <BusinessSection overview={o} />
                </div>
                <div className="grid min-w-0 gap-6 lg:grid-cols-2 xl:grid-cols-1">
                    <div className="grid min-w-0 content-start gap-6">
                        <Suspense
                            fallback={
                                <Skeleton className="h-28 w-full rounded-xl" />
                            }
                        >
                            <SystemCard />
                        </Suspense>
                        <CompaniesCard overview={o} billing={billing} />
                    </div>
                    <RecentCard events={o.recent} />
                </div>
            </div>
        </>
    );
}

/** The components' state and the failed jobs; its probes may take a moment. */
async function SystemCard() {
    const [t, h] = await Promise.all([
        getT(),
        papi<Schemas['PlatformSystemHealth']>('/platform/system/health')
            .then((r) => r.data)
            .catch(() => null),
    ]);
    const failing = h
        ? Object.entries(h.components)
              .filter(([, c]) => c.status !== 'ok')
              .map(([k]) => t(`ops.health.componentNames.${k}` as MessageKey))
        : [];
    const ok = h?.healthy ?? false;
    return (
        <Link
            href="/system"
            className="rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            data-testid="overview-system"
            data-healthy={ok}
        >
            <Card className="transition-shadow hover:ring-primary/40">
                <CardHeader className="flex items-center justify-between">
                    <CardTitle className="text-base">
                        {t('adminHome.system.title')}
                    </CardTitle>
                    <ChevronRight
                        className="size-4 text-muted-foreground"
                        aria-hidden
                    />
                </CardHeader>
                <CardContent className="grid gap-1 text-sm">
                    <p className="flex items-center gap-2 font-medium">
                        {ok ? (
                            <CheckCircle2
                                className="size-4 shrink-0 text-success"
                                aria-hidden
                            />
                        ) : (
                            <CircleAlert
                                className="size-4 shrink-0 text-destructive"
                                aria-hidden
                            />
                        )}
                        {!h
                            ? t('adminHome.system.unknown')
                            : ok
                              ? t('adminHome.system.ok')
                              : t('adminHome.system.problem', {
                                    names: failing.join(', '),
                                })}
                    </p>
                    {h && (
                        <p className="pl-6 text-muted-foreground">
                            {[
                                t('adminHome.system.failedJobs', {
                                    count: h.failed_jobs.total,
                                }),
                                t('adminHome.system.version', {
                                    version: h.version,
                                }),
                            ].join(' · ')}
                        </p>
                    )}
                </CardContent>
            </Card>
        </Link>
    );
}

/** The companies by state, with the recurring revenue they bring. */
async function CompaniesCard({
    overview: o,
    billing: b,
}: {
    overview: Schemas['PlatformOverview'];
    billing: Schemas['PlatformBillingOverview'] | null;
}) {
    const [t, locale] = await Promise.all([getT(), getLocale()]);
    const rows = [
        ...(b
            ? (
                  [
                      'active',
                      'trial',
                      'past_due',
                      'read_only',
                      'canceled',
                  ] as const
              )
                  // A state nobody is in is left out, but never all of them.
                  .filter((s) => b.counts[s] > 0 || s === 'active')
                  .map((s) => ({
                      label: t(`platform.tenants.subscription.${s}`),
                      value: b.counts[s],
                      href: `/subscriptions?status=${s}`,
                  }))
            : []),
        {
            label: t('adminHome.companies.suspended'),
            value: o.suspended_tenants,
            href: '/tenants?status=suspended',
            hide: o.suspended_tenants === 0,
        },
        {
            label: t('adminHome.companies.users'),
            value: o.users,
            href: '/users',
        },
        {
            label: t('adminHome.companies.sessions'),
            value: o.active_support_sessions,
            href: '/support-access?status=active',
            hide: o.active_support_sessions === 0,
        },
    ].filter((r) => !('hide' in r && r.hide));
    return (
        <Card data-testid="overview-companies">
            <CardHeader className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-base">
                    <Link href="/tenants" className="hover:underline">
                        {t('adminHome.companies.title')}
                    </Link>
                </CardTitle>
                <Button asChild variant="outline" size="sm">
                    <Link href="/tenants">{t('platform.tenant.back')}</Link>
                </Button>
            </CardHeader>
            <CardContent className="grid gap-4">
                <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
                    <p>
                        <span
                            className="block font-display text-3xl font-bold tabular-nums"
                            data-testid="overview-tile"
                        >
                            {o.tenants}
                        </span>
                        <span className="text-xs text-muted-foreground">
                            {t('adminHome.companies.total')}
                        </span>
                    </p>
                    {b && (
                        <Link href="/billing" className="group text-right">
                            <span className="block text-lg font-semibold tabular-nums group-hover:underline">
                                {formatMoney(b.mrr, PRICE_CURRENCY, locale)}
                            </span>
                            <span className="text-xs text-muted-foreground">
                                {t('adminHome.companies.mrr')}
                            </span>
                        </Link>
                    )}
                </div>
                <ul className="grid divide-y border-t text-sm">
                    {rows.map((r) => (
                        <li key={r.href}>
                            <Link
                                href={r.href}
                                className="flex items-center justify-between gap-3 py-2 hover:underline"
                            >
                                <span className="text-muted-foreground">
                                    {r.label}
                                </span>
                                <span className="font-medium tabular-nums">
                                    {r.value}
                                </span>
                            </Link>
                        </li>
                    ))}
                </ul>
            </CardContent>
        </Card>
    );
}
