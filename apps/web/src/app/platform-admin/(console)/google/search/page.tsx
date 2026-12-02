import type { Metadata } from 'next';
import { SearchCheck } from 'lucide-react';
import { getT } from '@/i18n/server';
import { addDays, dayIn, rangeQuery } from '@/lib/google';
import { googleRead } from '@/lib/server/google';
import type { Schemas } from '@/lib/types';
import { Heading } from '../../heading';
import { Problem } from '../google-ui';
import { IndexStatus } from './index-status';
import { ResultsClient } from './results-client';
import { SearchTabs } from './search-tabs';
import { Sitemaps } from './sitemaps';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('google.search.title') };
}

/**
 * The public website in Google Search. The index status is what the worker
 * stored: opening the page never uses up inspections.
 */
export default async function GoogleSearchPage({
    searchParams,
}: {
    searchParams: Promise<{ from?: string; to?: string; tab?: string }>;
}) {
    const sp = await searchParams;
    const t = await getT();
    const tab = sp.tab === 'index' ? 'index' : 'results';
    let body: React.ReactNode;
    let site = '';
    if (tab === 'results') {
        const r = await googleRead<Schemas['PlatformGoogleSearch']>(
            `/search${rangeQuery(sp)}`,
        );
        if (r.ok) site = r.data.site;
        body = r.ok ? (
            <ResultsClient
                key={`${r.data.from}/${r.data.to}`}
                data={r.data}
                last={addDays(dayIn('America/Los_Angeles', new Date()), -1)}
            />
        ) : (
            <Problem result={r} service="search_console" />
        );
    } else {
        const [maps, index] = await Promise.all([
            googleRead<Schemas['PlatformGoogleSitemaps']>('/sitemaps'),
            googleRead<Schemas['PlatformGoogleIndex']>('/index'),
        ]);
        if (index.ok) site = index.data.site;
        body = (
            <>
                {maps.ok ? (
                    <Sitemaps data={maps.data} />
                ) : (
                    <Problem result={maps} service="search_console" />
                )}
                {index.ok && <IndexStatus data={index.data} />}
            </>
        );
    }
    return (
        <>
            <Heading
                icon={<SearchCheck />}
                title={t('google.search.title')}
                description={
                    site
                        ? t('google.search.description', {
                              site: site.replace(/^sc-domain:/, ''),
                          })
                        : t('google.search.descriptionShort')
                }
            />
            <div className="grid gap-6">
                <SearchTabs tab={tab} />
                {body}
            </div>
        </>
    );
}
