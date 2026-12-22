import type { Metadata } from 'next';
import { Repeat } from 'lucide-react';
import { getT } from '@/i18n/server';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { AdminListPage } from '../list-page';
import { apiQuery } from '../table-params';
import { PlanSelect, SubscriptionsList } from './subscriptions-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('billing.admin.subs.title') };
}

const STATUSES = [
    'trial',
    'active',
    'past_due',
    'read_only',
    'canceled',
] as const;

/** Every company's subscription. */
export default async function SubscriptionsPage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | undefined>>;
}) {
    const sp = await searchParams;
    const status = STATUSES.find((s) => s === sp.status);
    const q = apiQuery(sp, ['q', 'plan'], { status });
    const [t, rows, plans] = await Promise.all([
        getT(),
        papi<Schemas['PlatformSubscription'][]>(
            `/platform/billing/subscriptions?${q}`,
        ).then((r) => r.data),
        papi<Schemas['PlatformPlan'][]>('/platform/plans').then((r) => r.data),
    ]);
    return (
        <AdminListPage
            icon={<Repeat />}
            title={t('billing.admin.subs.title')}
            description={t('billing.admin.subs.description')}
            filters={{
                search: { placeholder: t('platform.tenants.search') },
                chips: {
                    allLabel: t('billing.admin.subs.all'),
                    chips: STATUSES.map((s) => ({
                        value: s,
                        label: t(`billing.status.${s}`),
                        tone:
                            s === 'active'
                                ? 'good'
                                : s === 'trial'
                                  ? 'default'
                                  : s === 'canceled'
                                    ? 'muted'
                                    : 'bad',
                    })),
                },
                selects: <PlanSelect plans={plans} />,
                selectParams: ['plan'],
            }}
        >
            <SubscriptionsList key={q.toString()} rows={rows} />
        </AdminListPage>
    );
}
