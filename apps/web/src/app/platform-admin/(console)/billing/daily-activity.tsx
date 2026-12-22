'use client';

import { useState } from 'react';
import { useMoney } from '@/components/billing';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { DailyChart } from '../daily-chart';
import { Metrics, useNum, type Metric } from '../google/google-ui';

/** The id the admin home's messages figure links to. */
export const DAILY_ACTIVITY_ID = 'daily-activity';

type View = 'revenue' | 'messages' | 'signups';
const VIEWS = ['revenue', 'messages', 'signups'] as const;

/**
 * The platform's period by day (moved here from the admin home): money
 * received, messages and new companies against the period before, each
 * switching the chart to its days, and the messages not delivered.
 */
export function DailyActivity({
    overview: o,
}: {
    overview: Schemas['PlatformOverview'];
}) {
    const t = useT();
    const num = useNum();
    const money = useMoney();
    const m = o.metrics;
    // Dollars, and beside them what still came in for lira documents. Only
    // lira while no dollar came in, in this period or the one before.
    const lira =
        Number(m.revenue) === 0 &&
        Number(m.previous_revenue) === 0 &&
        (Number(m.revenue_try) > 0 || Number(m.previous_revenue_try) > 0);
    const [main, other] = lira
        ? (['TRY', 'USD'] as const)
        : (['USD', 'TRY'] as const);
    const [now, before] = lira
        ? [m.revenue_try, m.previous_revenue_try]
        : [m.revenue, m.previous_revenue];
    // The view that has something to show first.
    const [shown, setShown] = useState<View>(() =>
        Number(now) > 0
            ? 'revenue'
            : m.messages.value > 0
              ? 'messages'
              : m.signups.value > 0
                ? 'signups'
                : 'messages',
    );
    const items: Metric<View | 'failed'>[] = [
        {
            id: 'revenue',
            label: t('adminHome.daily.revenue'),
            value: money(now, main),
            now: Number(now),
            before: Number(before),
            beforeText: money(before, main),
            note:
                !lira && Number(m.revenue_try) > 0
                    ? `+ ${money(m.revenue_try, 'TRY')}`
                    : undefined,
        },
        {
            id: 'messages',
            label: t('adminHome.daily.messages'),
            value: num(m.messages.value),
            now: m.messages.value,
            before: m.messages.previous,
            beforeText: num(m.messages.previous),
        },
        {
            id: 'signups',
            label: t('adminHome.daily.signups'),
            value: num(m.signups.value),
            now: m.signups.value,
            before: m.signups.previous,
            beforeText: num(m.signups.previous),
        },
        {
            id: 'failed',
            label: t('adminHome.daily.failed'),
            value: num(m.failed_messages.value),
            now: m.failed_messages.value,
            before: m.failed_messages.previous,
            beforeText: num(m.failed_messages.previous),
            lowerIsBetter: true,
        },
    ];
    return (
        <Card id={DAILY_ACTIVITY_ID} data-testid="daily-activity">
            <CardHeader>
                <CardTitle className="text-base">
                    {t('adminHome.daily.title')}
                </CardTitle>
                <p className="text-sm text-muted-foreground">
                    {t('adminHome.daily.period', { count: o.days })}
                </p>
            </CardHeader>
            <CardContent className="grid gap-4">
                <Metrics
                    items={items}
                    days={o.days}
                    selected={shown}
                    selectable={VIEWS}
                    onSelect={(id) => id !== 'failed' && setShown(id)}
                />
                <h3 className="text-sm font-medium">
                    {t(`adminHome.daily.perDay.${shown}`)}
                </h3>
                <DailyChart
                    testId="daily-chart"
                    series={
                        shown === 'messages'
                            ? [
                                  {
                                      id: 'outbound',
                                      label: t('adminHome.business.outbound'),
                                  },
                                  {
                                      id: 'inbound',
                                      label: t('adminHome.business.inbound'),
                                  },
                              ]
                            : [
                                  {
                                      id: shown,
                                      label: t(`adminHome.daily.${shown}`),
                                  },
                              ]
                    }
                    extra={
                        shown === 'messages'
                            ? {
                                  id: 'failed',
                                  label: t('adminHome.business.failed'),
                              }
                            : shown === 'revenue' &&
                                !lira &&
                                Number(m.revenue_try) > 0
                              ? {
                                    id: 'revenue_other',
                                    label: `${t('adminHome.daily.revenue')} (${other})`,
                                    format: (v) => money(v.toFixed(2), other),
                                }
                              : undefined
                    }
                    points={o.series.map((d) => ({
                        ...d,
                        revenue: Number(lira ? d.revenue_try : d.revenue),
                        revenue_other: Number(lira ? d.revenue : d.revenue_try),
                    }))}
                    format={
                        // useMoney reads a number as minor units.
                        shown === 'revenue'
                            ? (v) => money(v.toFixed(2), main)
                            : num
                    }
                    empty={t(`adminHome.daily.empty.${shown}`)}
                    emptyHint={t('adminHome.daily.emptyHint')}
                />
                {shown === 'messages' && (
                    <p className="text-xs text-muted-foreground">
                        {t('adminHome.daily.counted')}
                    </p>
                )}
            </CardContent>
        </Card>
    );
}
