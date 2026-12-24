import { getT } from '@/i18n/server';
import type { Schemas } from '@/lib/types';
import { RankedCard } from './cards';
import { DonutCard } from './charts';

/** Cards that the home and the revenue summary both show. */

/** A status keeps its colour, whatever its share. */
const STATUSES = [
    ['active', 'var(--chart-1)'],
    ['trial', 'var(--chart-2)'],
    ['past_due', 'var(--chart-4)'],
    ['read_only', 'var(--chart-3)'],
    ['canceled', 'var(--muted-foreground)'],
] as const;

/** The companies by subscription status, as of now. */
export async function StatusDonut({
    counts,
    icon,
}: {
    counts: Schemas['PlatformBillingOverview']['counts'];
    icon: React.ReactNode;
}) {
    const t = await getT();
    return (
        <DonutCard
            testId="companies-by-status"
            icon={icon}
            title={t('billing.admin.overview.counts')}
            total={t('dashboard.companies')}
            empty={t('dashboard.noCompanies')}
            views={[
                {
                    id: 'status',
                    label: '',
                    unit: 'count',
                    parts: STATUSES.map(([id, color]) => ({
                        id,
                        color,
                        label: t(`billing.status.${id}`),
                        value: counts[id],
                        href: `/subscriptions?status=${id}`,
                    })),
                },
            ]}
        />
    );
}

/** The companies that paid the most in the period, per currency. */
export async function TopPayers({
    revenue,
    compare,
    icon,
}: {
    revenue: Schemas['PlatformRevenue'];
    compare: boolean;
    icon: React.ReactNode;
}) {
    const t = await getT();
    return (
        <RankedCard
            testId="top-payers"
            icon={icon}
            title={t('dashboard.topPayers')}
            compare={compare}
            empty={t('adminHome.daily.empty.revenue')}
            views={revenue.currencies.map((c) => ({
                id: c.currency.toLowerCase(),
                label: t(`dashboard.currency.${c.currency}`),
                unit: c.currency,
                rows: c.top_companies.slice(0, 7).map((x) => ({
                    id: x.tenant.id,
                    label: x.tenant.name,
                    value: Number(x.amount),
                    previous: Number(x.previous_amount),
                    href: `/tenants/${x.tenant.id}?tab=billing`,
                })),
            }))}
        />
    );
}
