import type { Metadata } from 'next';
import { BarChart3 } from 'lucide-react';
import { getT } from '@/i18n/server';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { Heading } from '../../heading';
import { ProvidersTabs } from '../providers-tabs';
import { reportQuery } from './range';
import { ProviderReport } from './report-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('provider.admin.title') };
}

/** Every provider's usage in a range (UTC days). */
export default async function ProviderReportPage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | undefined>>;
}) {
    const q = reportQuery(await searchParams);
    const [t, report, plans] = await Promise.all([
        getT(),
        papi<Schemas['PlatformPartnerReport']>(
            `/platform/partners/report${q}`,
        ).then((r) => r.data),
        papi<Schemas['PlatformPlan'][]>('/platform/plans')
            .then((r) => r.data)
            .catch(() => [] as Schemas['PlatformPlan'][]),
    ]);
    return (
        <>
            <Heading
                icon={<BarChart3 />}
                title={t('provider.admin.title')}
                description={t('provider.admin.description')}
            />
            <ProvidersTabs />
            <ProviderReport report={report} plans={plans} />
        </>
    );
}
