import type { Metadata } from 'next';
import { LifeBuoy } from 'lucide-react';
import { getT } from '@/i18n/server';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { AdminListPage } from '../list-page';
import { apiQuery } from '../table-params';
import { SupportList } from './support-list';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('platform.support.title') };
}

export default async function SupportPage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | undefined>>;
}) {
    const q = apiQuery(await searchParams, [
        'status',
        'tenant_id',
        'from',
        'to',
    ]);
    const [t, grants] = await Promise.all([
        getT(),
        papi<Schemas['SupportGrant'][]>(`/platform/support-sessions?${q}`).then(
            (r) => r.data,
        ),
    ]);
    return (
        <AdminListPage
            icon={<LifeBuoy />}
            title={t('platform.support.title')}
            description={t('platform.support.description')}
            filters={{
                chips: {
                    allLabel: t('admin.table.all'),
                    chips: [
                        {
                            value: 'active',
                            label: t('platform.support.active'),
                            tone: 'good',
                        },
                        {
                            value: 'ended',
                            label: t('admin.support.ended'),
                            tone: 'muted',
                        },
                    ],
                },
                dateRange: true,
                selectParams: ['tenant_id'],
            }}
        >
            <SupportList key={q.toString()} rows={grants} />
        </AdminListPage>
    );
}
