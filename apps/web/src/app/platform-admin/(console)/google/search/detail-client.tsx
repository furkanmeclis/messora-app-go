'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, DatabaseZap, SearchX } from 'lucide-react';
import { useFormatDate } from '@/components/display-preferences';
import { Button } from '@/components/ui/button';
import {
    Empty,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from '@/components/ui/empty';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { Metrics, RangeBar, SyncInfo, TrendChart } from '../google-ui';
import { Breakdowns } from '../breakdown';
import {
    CHARTED,
    useSearchFigures,
    useSearchTables,
    type Charted,
} from './results-client';

type Data = Schemas['PlatformGoogleSearchDetail'];

/**
 * One query's or one page's stored search figures: per day over any stored
 * period, against the period before, with the pages (or queries),
 * countries and devices.
 */
export function DetailClient({ data, last }: { data: Data; last: string }) {
    const t = useT();
    const formatDate = useFormatDate();
    const [metric, setMetric] = useState<Charted>('clicks');
    const { format, metrics, columns } = useSearchFigures(
        data.totals,
        data.previous,
    );
    const range = { from: data.from, to: data.to };
    const tables = useSearchTables({ site: data.site, range, columns });
    const label = t(`google.search.${metric}`);
    const isQuery = data.kind === 'query';
    const empty = (icon: React.ReactNode, title: string, text: string) => (
        <Empty className="border" data-testid="google-empty">
            <EmptyHeader>
                <EmptyMedia variant="icon">{icon}</EmptyMedia>
                <EmptyTitle>{title}</EmptyTitle>
                <EmptyDescription>{text}</EmptyDescription>
            </EmptyHeader>
        </Empty>
    );
    return (
        <>
            <div>
                <Button asChild variant="ghost" size="sm" className="-ml-2">
                    <Link href={`/google/search?${new URLSearchParams(range)}`}>
                        <ArrowLeft />
                        {t('google.search.detail.back')}
                    </Link>
                </Button>
            </div>
            <RangeBar
                path={`/google/search/${isQuery ? 'query' : 'url'}`}
                params={isQuery ? { q: data.key } : { u: data.key }}
                from={data.from}
                to={data.to}
                last={last}
                first={data.history_from}
            >
                <SyncInfo syncedAt={data.synced_at} />
            </RangeBar>
            {!data.synced_at ? (
                empty(
                    <DatabaseZap />,
                    t('google.search.detail.notStored.title'),
                    t('google.search.detail.notStored.description'),
                )
            ) : data.empty ? (
                empty(
                    <SearchX />,
                    t('google.search.detail.empty.title'),
                    t('google.search.detail.empty.description'),
                )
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
                            isQuery
                                ? {
                                      ...tables.pages(data.pages),
                                      title: t(
                                          'google.search.detail.rankingPages',
                                      ),
                                  }
                                : {
                                      ...tables.queries(data.queries),
                                      title: t('google.search.detail.queries'),
                                  },
                            tables.countries(data.countries),
                            tables.devices(data.devices),
                        ]}
                    />
                </>
            )}
        </>
    );
}
