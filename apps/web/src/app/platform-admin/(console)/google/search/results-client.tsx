'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ExternalLink, SearchCheck } from 'lucide-react';
import { useFormatDate } from '@/components/display-preferences';
import {
    Empty,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from '@/components/ui/empty';
import { useT } from '@/i18n/client';
import { shortUrl } from '@/lib/google';
import type { Schemas } from '@/lib/types';
import {
    Freshness,
    Metrics,
    useNum,
    RangeBar,
    RankCard,
    TrendChart,
    usePercent,
    usePosition,
    type Metric,
    type RankColumn,
} from '../google-ui';

type Data = Schemas['PlatformGoogleSearch'];
type Row = Schemas['PlatformGoogleSearchRow'];

export const CHARTED = ['clicks', 'impressions', 'ctr', 'position'] as const;
export type Charted = (typeof CHARTED)[number];

/** The formats, headline figures and list columns of search figures. */
export function useSearchFigures(
    totals: Row,
    previous: Row,
): {
    format: Record<Charted, (v: number) => string>;
    metrics: Metric<Charted>[];
    columns: RankColumn<Row>[];
} {
    const t = useT();
    const num = useNum();
    const pct = usePercent();
    const position = usePosition();
    const format: Record<Charted, (v: number) => string> = {
        clicks: num,
        impressions: num,
        ctr: pct,
        position,
    };
    const metrics: Metric<Charted>[] = CHARTED.map((id) => ({
        id,
        label: t(`google.search.${id}`),
        value: format[id](totals[id]),
        now: totals[id],
        before: previous[id],
        beforeText: format[id](previous[id]),
        lowerIsBetter: id === 'position',
        info: id === 'position' ? t('google.search.positionInfo') : undefined,
    }));
    const columns: RankColumn<Row>[] = [
        {
            id: 'clicks',
            header: t('google.search.clicks'),
            value: (r) => num(r.clicks),
        },
        {
            id: 'impressions',
            header: t('google.search.impressions'),
            value: (r) => num(r.impressions),
        },
        {
            id: 'ctr',
            header: t('google.search.ctr'),
            value: (r) => pct(r.ctr),
            wide: true,
        },
        {
            id: 'position',
            header: t('google.search.position'),
            value: (r) => position(r.position),
            wide: true,
        },
    ];
    return { format, metrics, columns };
}

/** The address of a query's or a page's history, in the same period. */
export function detailHref(
    kind: 'query' | 'page',
    key: string,
    range: { from: string; to: string },
): string {
    const q = new URLSearchParams({
        [kind === 'query' ? 'q' : 'u']: key,
        from: range.from,
        to: range.to,
    });
    return `/google/search/${kind === 'query' ? 'query' : 'url'}?${q}`;
}

/** A query, linked to its history. */
export function QueryLink({
    query,
    range,
}: {
    query: string;
    range: { from: string; to: string };
}) {
    return (
        <Link
            href={detailHref('query', query, range)}
            className="hover:underline"
            data-testid="google-query-link"
        >
            {query}
        </Link>
    );
}

/** A page, linked to its history, with a link to the page itself. */
export function PageLink({
    url,
    site,
    range,
}: {
    url: string;
    site: string;
    range: { from: string; to: string };
}) {
    const t = useT();
    return (
        <span className="flex min-w-0 items-center gap-1.5">
            <Link
                href={detailHref('page', url, range)}
                className="truncate hover:underline"
                data-testid="google-page-link"
            >
                {shortUrl(url, site)}
            </Link>
            <a
                href={url}
                target="_blank"
                rel="noreferrer"
                aria-label={t('google.search.openPage')}
                title={t('google.search.openPage')}
                className="shrink-0 text-muted-foreground hover:text-foreground"
            >
                <ExternalLink className="size-3.5" />
            </a>
        </span>
    );
}

/** Countries and devices of a set of search figures. */
export function CountriesDevices({
    countries,
    devices,
    columns,
}: {
    countries: Row[];
    devices: Row[];
    columns: RankColumn<Row>[];
}) {
    const t = useT();
    const device = (k: string) => {
        const key = k.toLowerCase();
        return key === 'desktop' || key === 'mobile' || key === 'tablet'
            ? t(`google.search.deviceNames.${key}`)
            : k;
    };
    return (
        <>
            <RankCard
                title={t('google.search.countries')}
                nameHeader={t('google.search.country')}
                rows={countries}
                name={(r) => r.key.toUpperCase()}
                columns={columns}
                testId="google-countries"
            />
            <RankCard
                title={t('google.search.devices')}
                nameHeader={t('google.search.device')}
                rows={devices}
                name={(r) => r.key}
                label={(r) => device(r.key)}
                columns={columns}
                testId="google-devices"
            />
        </>
    );
}

export function ResultsClient({ data, last }: { data: Data; last: string }) {
    const t = useT();
    const formatDate = useFormatDate();
    const [metric, setMetric] = useState<Charted>('clicks');
    const { format, metrics, columns } = useSearchFigures(
        data.totals,
        data.previous,
    );
    const label = t(`google.search.${metric}`);
    const range = { from: data.from, to: data.to };
    return (
        <>
            <RangeBar
                path="/google/search"
                from={data.from}
                to={data.to}
                last={last}
                first={data.history_from}
            >
                <Freshness data={data} page="search" />
            </RangeBar>
            {data.empty ? (
                <Empty className="border" data-testid="google-empty">
                    <EmptyHeader>
                        <EmptyMedia variant="icon">
                            <SearchCheck />
                        </EmptyMedia>
                        <EmptyTitle>
                            {t('google.search.empty.title')}
                        </EmptyTitle>
                        <EmptyDescription>
                            {t('google.search.empty.description')}
                        </EmptyDescription>
                    </EmptyHeader>
                </Empty>
            ) : (
                <>
                    <Metrics
                        items={metrics}
                        days={data.days.length}
                        selected={metric}
                        selectable={CHARTED}
                        onSelect={setMetric}
                    />
                    <TrendChart
                        title={
                            metric === 'position'
                                ? t('google.search.positionPerDay')
                                : t('google.search.perDay', { metric: label })
                        }
                        label={label}
                        points={data.days.map((d) => ({
                            date: d.key,
                            // Without an impression there is no rate and no
                            // position.
                            value:
                                d.impressions === 0 &&
                                (metric === 'ctr' || metric === 'position')
                                    ? null
                                    : d[metric],
                        }))}
                        format={format[metric]}
                        reversed={metric === 'position'}
                        note={
                            data.incomplete_from
                                ? t('google.search.incomplete', {
                                      date: formatDate(
                                          `${data.incomplete_from}T12:00:00Z`,
                                      ),
                                  })
                                : undefined
                        }
                    />
                    <div className="grid gap-6 xl:grid-cols-2">
                        <RankCard
                            title={t('google.search.queries')}
                            nameHeader={t('google.search.query')}
                            rows={data.queries}
                            name={(r) => r.key}
                            label={(r) => (
                                <QueryLink query={r.key} range={range} />
                            )}
                            columns={columns}
                            note={t('google.search.hidden')}
                            testId="google-queries"
                        />
                        <RankCard
                            title={t('google.search.pages')}
                            nameHeader={t('google.search.page')}
                            rows={data.pages}
                            name={(r) => r.key}
                            label={(r) => (
                                <PageLink
                                    url={r.key}
                                    site={data.site}
                                    range={range}
                                />
                            )}
                            columns={columns}
                            testId="google-pages"
                        />
                        {data.countries && data.devices && (
                            <CountriesDevices
                                countries={data.countries}
                                devices={data.devices}
                                columns={columns}
                            />
                        )}
                    </div>
                </>
            )}
        </>
    );
}
