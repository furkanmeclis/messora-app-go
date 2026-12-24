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
    TrendChart,
    usePercent,
    usePosition,
    type Metric,
} from '../google-ui';
import { Breakdowns, BreakdownTable, type BreakdownColumn } from '../breakdown';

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
    columns: BreakdownColumn<Row>[];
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
    const columns: BreakdownColumn<Row>[] = [
        {
            id: 'clicks',
            header: t('google.search.clicks'),
            sort: (r) => r.clicks,
            value: (r) => num(r.clicks),
        },
        {
            id: 'impressions',
            header: t('google.search.impressions'),
            sort: (r) => r.impressions,
            value: (r) => num(r.impressions),
        },
        {
            id: 'ctr',
            header: t('google.search.ctr'),
            sort: (r) => r.ctr,
            value: (r) => pct(r.ctr),
        },
        {
            id: 'position',
            header: t('google.search.position'),
            sort: (r) => r.position,
            value: (r) => position(r.position),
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

/** The breakdowns of search figures, one table each. */
export function useSearchTables({
    site,
    range,
    columns,
}: {
    site: string;
    range: { from: string; to: string };
    columns: BreakdownColumn<Row>[];
}) {
    const t = useT();
    const device = (k: string) => {
        const key = k.toLowerCase();
        return key === 'desktop' || key === 'mobile' || key === 'tablet'
            ? t(`google.search.deviceNames.${key}`)
            : k;
    };
    const table = (
        id: 'queries' | 'pages' | 'countries' | 'devices',
        header: 'query' | 'page' | 'country' | 'device',
        rows: Row[],
        more: {
            name?: (r: Row) => string;
            label?: (r: Row) => React.ReactNode;
            note?: string;
        } = {},
    ) => ({
        id,
        title: t(`google.search.${id}`),
        table: (
            <BreakdownTable
                id={`search-${id}`}
                nameHeader={t(`google.search.${header}`)}
                rows={rows}
                name={(r) => r.key}
                columns={columns}
                testId={`google-${id}`}
                {...more}
            />
        ),
    });
    return {
        queries: (rows: Row[]) =>
            table('queries', 'query', rows, {
                label: (r) => <QueryLink query={r.key} range={range} />,
                note: t('google.search.hidden'),
            }),
        pages: (rows: Row[]) =>
            table('pages', 'page', rows, {
                label: (r) => (
                    <PageLink url={r.key} site={site} range={range} />
                ),
            }),
        countries: (rows: Row[]) =>
            table('countries', 'country', rows, {
                name: (r) => r.key.toUpperCase(),
            }),
        devices: (rows: Row[]) =>
            table('devices', 'device', rows, { name: (r) => device(r.key) }),
    };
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
    const tables = useSearchTables({ site: data.site, range, columns });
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
                    <Breakdowns
                        items={[
                            tables.queries(data.queries),
                            tables.pages(data.pages),
                            ...(data.countries
                                ? [tables.countries(data.countries)]
                                : []),
                            ...(data.devices
                                ? [tables.devices(data.devices)]
                                : []),
                        ]}
                    />
                </>
            )}
        </>
    );
}
