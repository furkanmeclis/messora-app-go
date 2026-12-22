import type { Metadata } from 'next';
import { Building2 } from 'lucide-react';
import { getT } from '@/i18n/server';
import { configuredBaseDomain } from '@/lib/platform-host';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { AdminListPage } from '../list-page';
import { apiQuery, pageParams, withRegion } from '../table-params';
import { TenantList, TenantSelects } from './tenant-list';
import { CreateTenant } from './tenants-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('platform.tenants.title') };
}

const SORTS = [
    'newest',
    'oldest',
    'name_asc',
    'name_desc',
    'members_desc',
    'trial_ends',
] as const;

export default async function TenantsPage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | undefined>>;
}) {
    const sp = await searchParams;
    const { page, limit, sort } = pageParams(sp, SORTS);
    const q = withRegion(
        apiQuery(
            sp,
            ['q', 'status', 'plan', 'subscription_status', 'from', 'to'],
            { page, limit, sort: sort ?? 'newest' },
        ),
        sp,
    );
    const [t, list, plans] = await Promise.all([
        getT(),
        papi<Schemas['PlatformTenant'][]>(`/platform/tenants?${q}`),
        papi<Schemas['PlatformPlan'][]>('/platform/plans').then((r) => r.data),
    ]);
    return (
        <AdminListPage
            icon={<Building2 />}
            title={t('platform.tenants.title')}
            description={t('platform.tenants.description')}
            actions={<CreateTenant baseDomain={configuredBaseDomain()} />}
            filters={{
                search: { placeholder: t('platform.tenants.search') },
                chips: {
                    allLabel: t('platform.tenants.allStatuses'),
                    chips: [
                        {
                            value: 'active',
                            label: t('platform.tenants.status.active'),
                            tone: 'good',
                        },
                        {
                            value: 'suspended',
                            label: t('platform.tenants.status.suspended'),
                            tone: 'bad',
                        },
                        {
                            value: 'deleted',
                            label: t('platform.tenants.status.deleted'),
                            tone: 'muted',
                        },
                    ],
                },
                selects: <TenantSelects plans={plans} />,
                selectParams: [
                    'subscription_status',
                    'plan',
                    'country',
                    'country_source',
                ],
                dateRange: true,
            }}
        >
            <TenantList
                rows={list.data}
                total={list.total ?? list.data.length}
                page={page}
                pageSize={limit}
                sort={sort}
                plans={plans}
            />
        </AdminListPage>
    );
}
