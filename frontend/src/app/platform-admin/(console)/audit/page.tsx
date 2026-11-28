import type { Metadata } from 'next';
import { ScrollText } from 'lucide-react';
import { getT } from '@/i18n/server';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { Heading } from '../heading';
import { apiQuery, pageParams } from '../table-params';
import { AuditList } from './audit-list';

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
        <>
            <Heading
                icon={<ScrollText />}
                title={t('platform.audit.title')}
                description={t('platform.audit.description')}
            />
            <AuditList
                rows={list.data}
                total={list.total ?? list.data.length}
                page={page}
                pageSize={limit}
            />
        </>
    );
}
