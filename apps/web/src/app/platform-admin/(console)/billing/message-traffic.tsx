'use client';

import { TrendFigure } from '@/components/trend-figure';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useNumbers, useT } from '@/i18n/client';
import { figureView, type Figure } from '@/lib/home';
import type { Schemas } from '@/lib/types';
import { DailyChart } from '../daily-chart';

/** The id the admin home's messages figure links to. */
export const MESSAGE_TRAFFIC_ID = 'message-traffic';

/**
 * The platform's messages of the period: sent and received per day (the
 * undelivered ones in the tooltip and the table), with the period's total
 * and the undelivered ones against the period before.
 */
export function MessageTraffic({
    overview: o,
}: {
    overview: Schemas['PlatformOverview'];
}) {
    const t = useT();
    const numbers = useNumbers();
    const m = o.metrics;
    const figures: Figure<'messages' | 'failed'>[] = [
        { key: 'messages', ...m.messages, better: 'up' },
        { key: 'failed', ...m.failed_messages, better: 'down' },
    ];
    return (
        <Card id={MESSAGE_TRAFFIC_ID} data-testid="message-traffic">
            <CardHeader>
                <CardTitle className="text-base">
                    {t('adminHome.traffic.title')}
                </CardTitle>
                <p className="text-sm text-muted-foreground">
                    {t('adminHome.traffic.period', { count: o.days })}
                </p>
            </CardHeader>
            <CardContent className="grid gap-4">
                <div className="grid grid-cols-2 gap-3 sm:max-w-md">
                    {figures.map((f) => (
                        <TrendFigure
                            key={f.key}
                            id={f.key}
                            label={t(`adminHome.traffic.${f.key}`)}
                            {...figureView(f, t, numbers, String)}
                        />
                    ))}
                </div>
                <h3 className="text-sm font-medium">
                    {t('adminHome.traffic.perDay')}
                </h3>
                <DailyChart
                    testId="traffic-chart"
                    series={[
                        {
                            id: 'outbound',
                            label: t('adminHome.business.outbound'),
                        },
                        {
                            id: 'inbound',
                            label: t('adminHome.business.inbound'),
                        },
                    ]}
                    extra={{
                        id: 'failed',
                        label: t('adminHome.business.failed'),
                    }}
                    points={o.series}
                    format={(v) => numbers.number(v)}
                    empty={t('adminHome.traffic.empty')}
                    emptyHint={t('adminHome.traffic.emptyHint')}
                />
                <p className="text-xs text-muted-foreground">
                    {t('adminHome.traffic.counted')}
                </p>
            </CardContent>
        </Card>
    );
}
