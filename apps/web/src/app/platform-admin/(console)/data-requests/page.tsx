import type { Metadata } from 'next';
import { DatabaseZap } from 'lucide-react';
import { getT } from '@/i18n/server';
import { DATA_REQUEST_KINDS, DATA_REQUEST_STATUSES } from '@/lib/data-requests';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { Heading } from '../heading';
import { DataRequestsAdmin } from './data-requests-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('privacy.admin.title') };
}

/** Data requests of every company: approval queue, history, settings. */
export default async function DataRequestsPage({
    searchParams,
}: {
    searchParams: Promise<{ status?: string; kind?: string }>;
}) {
    const sp = await searchParams;
    const q = new URLSearchParams();
    if (
        sp.status &&
        (DATA_REQUEST_STATUSES as readonly string[]).includes(sp.status)
    )
        q.set('status', sp.status);
    if (sp.kind && (DATA_REQUEST_KINDS as string[]).includes(sp.kind))
        q.set('kind', sp.kind);
    const [t, requests, settings] = await Promise.all([
        getT(),
        papi<Schemas['DataRequest'][]>(`/platform/data-requests?${q}`).then(
            (r) => r.data,
        ),
        papi<Schemas['DataRequestSettings']>(
            '/platform/data-request-settings',
        ).then((r) => r.data),
    ]);
    return (
        <>
            <Heading
                icon={<DatabaseZap />}
                title={t('privacy.admin.title')}
                description={t('privacy.admin.description')}
            />
            <DataRequestsAdmin
                requests={requests}
                settings={settings}
                status={q.get('status') ?? 'all'}
                kind={q.get('kind') ?? 'all'}
            />
        </>
    );
}
