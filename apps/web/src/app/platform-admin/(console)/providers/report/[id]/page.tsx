import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Handshake } from 'lucide-react';
import { getT } from '@/i18n/server';
import { ApiError } from '@/lib/server/api';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { Heading } from '../../../heading';
import { ProvidersTabs } from '../../providers-tabs';
import { reportQuery } from '../range';
import { ProviderDetailReport } from './provider-client';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('provider.admin.title') };
}

/** One provider: figures, series, top customers and failures. */
export default async function ProviderReportDetailPage({
    params,
    searchParams,
}: {
    params: Promise<{ id: string }>;
    searchParams: Promise<Record<string, string | undefined>>;
}) {
    const { id } = await params;
    if (!UUID.test(id)) notFound();
    const q = reportQuery(await searchParams);
    const t = await getT();
    let report: Schemas['PlatformPartnerProviderReport'];
    try {
        report = (
            await papi<Schemas['PlatformPartnerProviderReport']>(
                `/platform/partners/${encodeURIComponent(id)}/report${q}`,
            )
        ).data;
    } catch (err) {
        if (err instanceof ApiError && err.status === 404) notFound();
        throw err;
    }
    return (
        <>
            <Heading
                icon={<Handshake />}
                title={report.provider.name}
                description={t('provider.admin.detail.description')}
            />
            <ProvidersTabs />
            <ProviderDetailReport report={report} />
        </>
    );
}
