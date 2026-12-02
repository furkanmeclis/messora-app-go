'use client';

import { useState } from 'react';
import { SearchCheck } from 'lucide-react';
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
    Metrics,
    useNum,
    RangeBar,
    RankCard,
    Refresh,
    TrendChart,
    usePercent,
    type Metric,
    type RankColumn,
} from '../google-ui';

type Data = Schemas['PlatformGoogleSearch'];
type Row = Schemas['PlatformGoogleSearchRow'];

const CHARTED = ['clicks', 'impressions', 'ctr', 'position'] as const;
type Charted = (typeof CHARTED)[number];

export function ResultsClient({ data, last }: { data: Data; last: string }) {
    const t = useT();
    const num = useNum();
    const pct = usePercent();
    const formatDate = useFormatDate();
    const [metric, setMetric] = useState<Charted>('clicks');
    const position = (v: number) => (v > 0 ? v.toFixed(1) : '—');
    const format: Record<Charted, (v: number) => string> = {
        clicks: num,
        impressions: num,
        ctr: pct,
        position,
    };
    const metrics: Metric<Charted>[] = CHARTED.map((id) => ({
        id,
        label: t(`google.search.${id}`),
        value: format[id](data.totals[id]),
        now: data.totals[id],
        before: data.previous[id],
        beforeText: format[id](data.previous[id]),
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
    const label = t(`google.search.${metric}`);
    return (
        <>
            <RangeBar
                path="/google/search"
                from={data.from}
                to={data.to}
                last={last}
            >
                <Refresh
                    page="search"
                    params={{ from: data.from, to: data.to }}
                    fetchedAt={data.fetched_at}
                />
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
                                <a
                                    href={r.key}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="hover:underline"
                                >
                                    {shortUrl(r.key, data.site)}
                                </a>
                            )}
                            columns={columns}
                            testId="google-pages"
                        />
                    </div>
                </>
            )}
        </>
    );
}
