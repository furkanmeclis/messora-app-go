import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Building2, Handshake } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getT } from '@/i18n/server';
import { ApiError } from '@/lib/server/api';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { AdminDetailPage } from '../../../detail-page';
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
    const range = `from=${report.from}&to=${report.to}&group_by=${report.group_by}`;
    return (
        <AdminDetailPage
            back={{
                href: `/providers/report?${range}`,
                label: t('provider.admin.back'),
            }}
            icon={<Handshake />}
            title={report.provider.name}
            description={t('provider.admin.detail.description')}
            actions={
                <Button variant="outline" size="sm" asChild>
                    <Link href={`/tenants/${report.provider.tenant_id}`}>
                        <Building2 />
                        {t('provider.admin.detail.company')}
                    </Link>
                </Button>
            }
        >
            <ProviderDetailReport report={report} />
        </AdminDetailPage>
    );
}
