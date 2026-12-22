import type { Metadata } from 'next';
import { Inbox } from 'lucide-react';
import { getT } from '@/i18n/server';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { AdminListPage } from '../list-page';
import { apiQuery } from '../table-params';
import { RequestsClient } from './requests-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('plans.admin.requests.title') };
}

const STATUSES = ['open', 'done', 'declined'] as const;

/** Plan change requests of every company. */
export default async function PlanRequestsPage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | undefined>>;
}) {
    const sp = await searchParams;
    const raw = sp.status;
    const status = (STATUSES as readonly string[]).includes(raw ?? '')
        ? raw
        : raw === 'all'
          ? undefined
          : 'open';
    const [t, requests, plans] = await Promise.all([
        getT(),
        papi<Schemas['PlatformPlanRequest'][]>(
            `/platform/plan-requests?${apiQuery(sp, ['q', 'from', 'to'], { status })}`,
        ).then((r) => r.data),
        papi<Schemas['PlatformPlan'][]>('/platform/plans')
            .then((r) => r.data)
            .catch(() => [] as Schemas['PlatformPlan'][]),
    ]);
    return (
        <AdminListPage
            icon={<Inbox />}
            title={t('plans.admin.requests.title')}
            description={t('plans.admin.requests.description')}
            filters={{
                search: { placeholder: t('admin.requests.search') },
                chips: {
                    allLabel: t('plans.admin.requests.all'),
                    allValue: 'all',
                    fallback: 'open',
                    chips: [
                        {
                            value: 'open',
                            label: t('plans.admin.requests.status.open'),
                            tone: 'warn',
                        },
                        {
                            value: 'done',
                            label: t('plans.admin.requests.status.done'),
                            tone: 'good',
                        },
                        {
                            value: 'declined',
                            label: t('plans.admin.requests.status.declined'),
                            tone: 'muted',
                        },
                    ],
                },
                dateRange: true,
            }}
        >
            <RequestsClient requests={requests} plans={plans} />
        </AdminListPage>
    );
}
