import type { Metadata } from 'next';
import { ShieldAlert } from 'lucide-react';
import { getT } from '@/i18n/server';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { AdminListPage } from '../list-page';
import { apiQuery, pageParams } from '../table-params';
import { JobsList } from './jobs-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('failedJobs.title') };
}

const QUEUES = [
    'critical',
    'campaigns',
    'ai',
    'default',
    'bulk',
    'extensions',
] as const;

/** Failed background jobs of every company (platform scope). */
export default async function FailedJobsPage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | undefined>>;
}) {
    const sp = await searchParams;
    const { page, limit } = pageParams(sp, []);
    const queue = QUEUES.find((q) => q === sp.queue);
    const q = apiQuery(sp, [], { page, limit, queue });
    const [t, list] = await Promise.all([
        getT(),
        papi<Schemas['PlatformFailedJob'][]>(`/platform/failed-jobs?${q}`),
    ]);
    // Company names of the jobs on this page.
    const ids = [
        ...new Set(list.data.map((j) => j.tenant_id).filter(Boolean)),
    ] as string[];
    const tenants: Record<string, string> = {};
    await Promise.all(
        ids.map((id) =>
            papi<Schemas['PlatformTenantDetail']>(`/platform/tenants/${id}`)
                .then((r) => {
                    tenants[id] = r.data.name;
                })
                .catch(() => undefined),
        ),
    );
    return (
        <AdminListPage
            icon={<ShieldAlert />}
            title={t('failedJobs.title')}
            description={t('failedJobs.description')}
            filters={{
                chips: {
                    param: 'queue',
                    allLabel: t('failedJobs.allQueues'),
                    chips: QUEUES.map((q) => ({
                        value: q,
                        label: t(`failedJobs.queues.${q}`),
                    })),
                },
            }}
        >
            <JobsList
                rows={list.data}
                total={list.total ?? list.data.length}
                page={page}
                pageSize={limit}
                tenants={tenants}
            />
        </AdminListPage>
    );
}
