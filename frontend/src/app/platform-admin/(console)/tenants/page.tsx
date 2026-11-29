import type { Metadata } from 'next';
import { Building2 } from 'lucide-react';
import { getT } from '@/i18n/server';
import { configuredBaseDomain } from '@/lib/platform-host';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { Heading } from '../heading';
import { apiQuery, pageParams } from '../table-params';
import { TenantList } from './tenant-list';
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
    const q = apiQuery(
        sp,
        ['q', 'status', 'plan', 'subscription_status', 'from', 'to'],
        { page, limit, sort: sort ?? 'newest' },
    );
    const [t, list, plans] = await Promise.all([
        getT(),
        papi<Schemas['PlatformTenant'][]>(`/platform/tenants?${q}`),
        papi<Schemas['PlatformPlan'][]>('/platform/plans').then((r) => r.data),
    ]);
    return (
        <>
            <Heading
                icon={<Building2 />}
                title={t('platform.tenants.title')}
                description={t('platform.tenants.description')}
                actions={<CreateTenant baseDomain={configuredBaseDomain()} />}
            />
            <TenantList
                rows={list.data}
                total={list.total ?? list.data.length}
                page={page}
                pageSize={limit}
                sort={sort}
                plans={plans}
            />
        </>
    );
}
