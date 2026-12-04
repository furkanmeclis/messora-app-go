import type { Metadata } from 'next';
import { ChartNoAxesCombined } from 'lucide-react';
import { getT } from '@/i18n/server';
import { dayIn, rangeQuery } from '@/lib/google';
import { googleRead } from '@/lib/server/google';
import type { Schemas } from '@/lib/types';
import { Heading } from '../../heading';
import { Problem } from '../google-ui';
import { AnalyticsClient } from './analytics-client';
import { Live } from './live';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('google.analytics.title') };
}

/** The public website's visitors (GA4 Data API). */
export default async function GoogleAnalyticsPage({
    searchParams,
}: {
    searchParams: Promise<{ from?: string; to?: string }>;
}) {
    const sp = await searchParams;
    const [t, report, live] = await Promise.all([
        getT(),
        googleRead<Schemas['PlatformGoogleAnalytics']>(
            `/analytics${rangeQuery(sp)}`,
        ),
        googleRead<Schemas['PlatformGoogleRealtime']>('/analytics/realtime'),
    ]);
    return (
        <>
            <Heading
                icon={<ChartNoAxesCombined />}
                title={t('google.analytics.title')}
                description={t('google.analytics.description')}
            />
            {report.ok ? (
                <div className="grid gap-6">
                    <AnalyticsClient
                        key={`${report.data.from}/${report.data.to}`}
                        data={report.data}
                        last={dayIn('Europe/Istanbul', new Date())}
                        live={<Live initial={live} />}
                        visitorsNow={live.ok ? live.data.visitors : 0}
                    />
                </div>
            ) : (
                <Problem result={report} service="analytics" />
            )}
        </>
    );
}
