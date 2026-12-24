'use client';

import { useState } from 'react';
import { ChartNoAxesCombined, Info } from 'lucide-react';
import { useFormatDate } from '@/components/display-preferences';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import {
    Empty,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from '@/components/ui/empty';
import { useT } from '@/i18n/client';
import { countingSince, duration } from '@/lib/google';
import type { Schemas } from '@/lib/types';
import {
    Freshness,
    Metrics,
    useNum,
    RangeBar,
    TrendChart,
    usePercent,
    type Metric,
} from '../google-ui';
import { Breakdowns, BreakdownTable, type BreakdownColumn } from '../breakdown';

type Data = Schemas['PlatformGoogleAnalytics'];
type Channel = Schemas['PlatformGoogleAnalyticsChannel'];

const CHARTED = ['visitors', 'sessions', 'page_views', 'key_events'] as const;
type Charted = (typeof CHARTED)[number];

export function AnalyticsClient({
    data,
    last,
    live,
    visitorsNow,
}: {
    data: Data;
    last: string;
    live: React.ReactNode;
    /** Visitors of the last 30 minutes, when known. */
    visitorsNow: number;
}) {
    const t = useT();
    const num = useNum();
    const pct = usePercent();
    const [metric, setMetric] = useState<Charted>('visitors');
    const formatDate = useFormatDate();
    const { totals: now, previous: before } = data;
    const { since, counted, shown } = countingSince(data.days, before);

    const figure = (
        id: Charted,
        label: string,
        note?: string,
    ): Metric<Charted> => ({
        id,
        label,
        note,
        value: num(now[id]),
        now: now[id],
        before: before[id],
        beforeText: num(before[id]),
    });
    const metrics = [
        {
            ...figure(
                'visitors',
                t('google.analytics.visitors'),
                t('google.analytics.newVisitors', {
                    value: num(now.new_visitors),
                }),
            ),
            info: data.visitors_summed
                ? t('google.analytics.visitorsSummed')
                : undefined,
        },
        figure('sessions', t('google.analytics.sessions')),
        figure('page_views', t('google.analytics.pageViews')),
        figure('key_events', t('google.analytics.keyEvents')),
    ];
    const label = metrics.find((m) => m.id === metric)!.label;

    const columns: BreakdownColumn<Channel>[] = [
        {
            id: 'sessions',
            header: t('google.analytics.sessions'),
            sort: (r) => r.sessions,
            value: (r) => num(r.sessions),
        },
        {
            id: 'visitors',
            header: t('google.analytics.visitors'),
            sort: (r) => r.visitors,
            value: (r) => num(r.visitors),
        },
        {
            id: 'key',
            header: t('google.analytics.keyEvents'),
            sort: (r) => r.key_events,
            value: (r) => num(r.key_events),
        },
    ];
    // The API may leave some of these out.
    const byName = (
        [
            ['sources', 'source', data.sources],
            ['campaigns', 'campaign', data.campaigns],
            ['landingPages', 'landingPage', data.landing_pages],
            ['channels', 'channel', data.channels],
            ['countries', 'country', data.countries],
            ['devices', 'device', data.devices],
        ] as const
    ).flatMap(([id, header, rows]) =>
        rows
            ? [
                  {
                      id,
                      title: t(`google.analytics.${id}`),
                      table: (
                          <BreakdownTable
                              id={`analytics-${id}`}
                              nameHeader={t(`google.analytics.${header}`)}
                              rows={rows}
                              name={(r) => r.name}
                              columns={columns}
                              empty={
                                  id === 'campaigns'
                                      ? t('google.analytics.noCampaigns')
                                      : undefined
                              }
                              testId={`google-${id}`}
                          />
                      ),
                  },
              ]
            : [],
    );
    const pages = {
        id: 'pages',
        title: t('google.analytics.pages'),
        table: (
            <BreakdownTable
                id="analytics-pages"
                nameHeader={t('google.analytics.page')}
                rows={data.pages}
                name={(r) => r.path}
                columns={[
                    {
                        id: 'views',
                        header: t('google.analytics.pageViews'),
                        sort: (r) => r.page_views,
                        value: (r) => num(r.page_views),
                    },
                    {
                        id: 'visitors',
                        header: t('google.analytics.visitors'),
                        sort: (r) => r.visitors,
                        value: (r) => num(r.visitors),
                    },
                    {
                        id: 'key',
                        header: t('google.analytics.keyEvents'),
                        sort: (r) => r.key_events,
                        value: (r) => num(r.key_events),
                    },
                ]}
                testId="google-pages"
            />
        ),
    };
    const events = {
        id: 'events',
        title: t('google.analytics.events'),
        table: <Events data={data} />,
    };

    return (
        <>
            <RangeBar
                path="/google/analytics"
                from={data.from}
                to={data.to}
                last={last}
                first={data.history_from}
            >
                <Freshness data={data} page="analytics" />
            </RangeBar>
            {live}
            {data.empty ? (
                <Empty className="border" data-testid="google-empty">
                    <EmptyHeader>
                        <EmptyMedia variant="icon">
                            <ChartNoAxesCombined />
                        </EmptyMedia>
                        <EmptyTitle>
                            {t('google.analytics.empty.title')}
                        </EmptyTitle>
                        <EmptyDescription>
                            {visitorsNow > 0
                                ? t('google.analytics.empty.live')
                                : t('google.analytics.empty.description')}
                        </EmptyDescription>
                    </EmptyHeader>
                </Empty>
            ) : (
                <>
                    {since && (
                        <Alert data-testid="google-since">
                            <Info />
                            <AlertTitle>
                                {t('google.analytics.since.title', {
                                    date: formatDate(`${since}T12:00:00Z`),
                                })}
                            </AlertTitle>
                            <AlertDescription>
                                {t('google.analytics.since.description', {
                                    count: counted,
                                })}
                            </AlertDescription>
                        </Alert>
                    )}
                    <Metrics
                        items={metrics}
                        days={data.days.length}
                        selected={metric}
                        selectable={CHARTED}
                        onSelect={setMetric}
                    />
                    <p className="-mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted-foreground">
                        <span title={t('google.analytics.engagementInfo')}>
                            {t('google.analytics.engagement')}:{' '}
                            <span className="font-medium text-foreground tabular-nums">
                                {pct(now.engagement_rate)}
                            </span>
                        </span>
                        <span>
                            {t('google.analytics.duration')}:{' '}
                            <span className="font-medium text-foreground tabular-nums">
                                {duration(now.average_session_seconds)}
                            </span>
                        </span>
                    </p>
                    <TrendChart
                        title={t('google.analytics.perDay', { metric: label })}
                        label={label}
                        points={shown.map((d) => ({
                            date: d.date,
                            value: d[metric],
                        }))}
                        format={num}
                        note={[
                            t('google.analytics.zone', {
                                zone: data.time_zone || 'Europe/Istanbul',
                            }),
                            data.to >= last && t('google.analytics.today'),
                            data.thresholded &&
                                t('google.analytics.thresholded'),
                        ]
                            .filter(Boolean)
                            .join(' ')}
                    />
                    <Breakdowns
                        items={[
                            ...byName.slice(0, 2),
                            pages,
                            events,
                            ...byName.slice(2),
                        ]}
                    />
                </>
            )}
            {data.empty && data.events.length > 0 && (
                <Breakdowns items={[events]} />
            )}
        </>
    );
}

/** Key events first, those nobody triggered yet included. */
function Events({ data }: { data: Data }) {
    const num = useNum();
    const t = useT();
    return (
        <BreakdownTable
            id="analytics-events"
            nameHeader={t('google.analytics.event')}
            rows={data.events}
            name={(r) => r.name}
            label={(r) => (
                <span className="flex items-center gap-2">
                    <span className="truncate">{r.name}</span>
                    {r.key_event && (
                        <Badge variant="secondary">
                            {t('google.analytics.keyEvent')}
                        </Badge>
                    )}
                </span>
            )}
            columns={[
                {
                    id: 'count',
                    header: t('google.analytics.count'),
                    sort: (r) => r.count,
                    value: (r) => num(r.count),
                },
                {
                    id: 'visitors',
                    header: t('google.analytics.visitors'),
                    sort: (r) => r.visitors,
                    value: (r) => num(r.visitors),
                },
            ]}
            testId="google-events"
        />
    );
}
