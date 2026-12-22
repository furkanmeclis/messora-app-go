import type { Metadata } from 'next';
import { ScrollText } from 'lucide-react';
import { getT } from '@/i18n/server';
import type { MessageKey } from '@/i18n/translate';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { FilterSelect } from '../admin-table';
import { AdminListPage } from '../list-page';
import { apiQuery, pageParams } from '../table-params';
import { AuditList } from './audit-list';

/** The action prefixes the list filters by (URL parameter action). */
const AUDIT_AREAS = [
    'tenant.',
    'domain.',
    'support.',
    'user.',
    'plan.',
    'billing.',
    'platform.',
    'tech_provider.',
] as const;

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('platform.audit.title') };
}

export default async function PlatformAuditPage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | undefined>>;
}) {
    const sp = await searchParams;
    const { page, limit } = pageParams(sp, []);
    const q = apiQuery(sp, ['q', 'action', 'tenant_id', 'from', 'to'], {
        page,
        limit,
    });
    const [t, list] = await Promise.all([
        getT(),
        papi<Schemas['PlatformAuditLog'][]>(`/platform/audit-logs?${q}`),
    ]);
    return (
        <AdminListPage
            icon={<ScrollText />}
            title={t('platform.audit.title')}
            description={t('platform.audit.description')}
            filters={{
                search: { placeholder: t('admin.audit.search') },
                selects: (
                    <FilterSelect
                        param="action"
                        label={t('admin.audit.allAreas')}
                        options={AUDIT_AREAS.map((a) => ({
                            value: a,
                            label: t(
                                `admin.audit.areas.${a.slice(0, -1)}` as MessageKey,
                            ),
                        }))}
                    />
                ),
                selectParams: ['action', 'tenant_id'],
                dateRange: true,
            }}
        >
            <AuditList
                rows={list.data}
                total={list.total ?? list.data.length}
                page={page}
                pageSize={limit}
            />
        </AdminListPage>
    );
}
