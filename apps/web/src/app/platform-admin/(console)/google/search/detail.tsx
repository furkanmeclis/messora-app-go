import { FileSearch, SearchCheck } from 'lucide-react';
import { getT } from '@/i18n/server';
import { addDays, dayIn, rangeQuery, shortUrl } from '@/lib/google';
import { googleRead } from '@/lib/server/google';
import type { Schemas } from '@/lib/types';
import { Heading } from '../../heading';
import { Problem } from '../google-ui';
import { DetailClient } from './detail-client';

/**
 * The page of one query's or one page's stored search figures (the query
 * and url routes).
 */
export async function SearchDetail({
    kind,
    keyValue,
    sp,
}: {
    kind: 'query' | 'page';
    keyValue: string;
    sp: { from?: string; to?: string };
}) {
    const t = await getT();
    const range = new URLSearchParams(rangeQuery(sp).slice(1));
    range.set(kind === 'query' ? 'query' : 'url', keyValue);
    const r = await googleRead<Schemas['PlatformGoogleSearchDetail']>(
        `/search/${kind}?${range}`,
    );
    const shown =
        kind === 'query'
            ? keyValue
            : shortUrl(keyValue, r.ok ? r.data.site : keyValue);
    return (
        <>
            <Heading
                icon={kind === 'query' ? <SearchCheck /> : <FileSearch />}
                title={shown}
                description={
                    kind === 'query'
                        ? t('google.search.detail.queryDescription', {
                              query: keyValue,
                          })
                        : t('google.search.detail.pageDescription', {
                              page: shown,
                          })
                }
            />
            <div className="grid gap-6">
                {r.ok ? (
                    <DetailClient
                        key={`${r.data.from}/${r.data.to}`}
                        data={r.data}
                        last={addDays(
                            dayIn('America/Los_Angeles', new Date()),
                            -1,
                        )}
                    />
                ) : (
                    <Problem result={r} service="search_console" />
                )}
            </div>
        </>
    );
}
