'use client';

import { Info, type LucideIcon } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import { useFormatDate } from '@/components/display-preferences';
import { Card, CardContent } from '@/components/ui/card';
import {
    ChartContainer,
    ChartLegend,
    ChartLegendContent,
    ChartTooltip,
    ChartTooltipContent,
    type ChartConfig,
} from '@/components/ui/chart';
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from '@/components/ui/tooltip';
import { useLocale, useT } from '@/i18n/client';
import { intlLocale } from '@/i18n/config';
import { NUMBER_LOCALE } from '@/lib/format';
import { chartRows, formatCost, type MetaCost } from '@/lib/partner-panel';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';

/** Figures of the Partner API's usage reports, shared by the provider panel
 * and the platform admin's provider report. */

export const fmtNumber = (v: number) => v.toLocaleString(NUMBER_LOCALE);

export function Kpi({
    icon: Icon,
    label,
    value,
    hint,
    tone,
    testId,
    info,
}: {
    icon: LucideIcon;
    label: string;
    value: React.ReactNode;
    hint?: React.ReactNode;
    tone?: 'warn' | 'bad' | 'good';
    testId?: string;
    /** A tooltip beside the label. */
    info?: string;
}) {
    return (
        <Card className="gap-2 py-4" data-testid={testId}>
            <CardContent className="space-y-2 px-4">
                <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
                        {label}
                        {info && (
                            <Tooltip>
                                <TooltipTrigger
                                    type="button"
                                    aria-label={info}
                                    className="rounded-sm text-muted-foreground/80 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                                >
                                    <Info className="size-3.5" />
                                </TooltipTrigger>
                                <TooltipContent className="max-w-xs">
                                    {info}
                                </TooltipContent>
                            </Tooltip>
                        )}
                    </span>
                    <span className="flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <Icon className="size-3.5" />
                    </span>
                </div>
                <p
                    className={cn(
                        'text-2xl font-semibold tabular-nums',
                        tone === 'warn' && 'text-amber-600 dark:text-amber-400',
                        tone === 'bad' && 'text-destructive',
                        tone === 'good' && 'text-success',
                    )}
                >
                    {value}
                </p>
                {hint && (
                    <p className="text-xs text-muted-foreground">{hint}</p>
                )}
            </CardContent>
        </Card>
    );
}

/** Meta's estimated cost, per currency, marked as an estimate. */
export function CostValue({
    cost,
    className,
}: {
    cost: MetaCost;
    className?: string;
}) {
    const t = useT();
    const locale = intlLocale(useLocale());
    return (
        <span className={cn('tabular-nums', className)}>
            {formatCost(cost, locale)}
            {cost.unpriced > 0 && (
                <span className="ml-1 text-xs text-muted-foreground">
                    (
                    {t('provider.common.unpriced', {
                        count: fmtNumber(cost.unpriced),
                    })}
                    )
                </span>
            )}
        </span>
    );
}

/** Sends by period: delivered or read, in flight and failed, stacked. */
export function SendsChart({
    periods,
    groupBy,
    testId,
}: {
    periods: Schemas['PartnerUsagePeriod'][];
    groupBy: Schemas['PartnerUsageGroupBy'];
    testId?: string;
}) {
    const t = useT();
    const formatDate = useFormatDate();
    const label = (d: string) =>
        groupBy === 'month'
            ? new Date(`${d}T12:00:00Z`).toLocaleDateString(undefined, {
                  month: 'short',
                  year: 'numeric',
              })
            : formatDate(`${d}T12:00:00Z`).replace(
                  /\.\d{4}$|\/\d{4}$|, \d{4}$/,
                  '',
              );
    const rows = chartRows(periods).map((r) => ({
        ...r,
        label: label(r.period),
    }));
    const config: ChartConfig = {
        delivered: {
            label: t('provider.usage.chart.delivered'),
            color: 'var(--chart-2)',
        },
        sent: {
            label: t('provider.usage.chart.sent'),
            color: 'var(--chart-1)',
        },
        failed: {
            label: t('provider.usage.chart.failed'),
            color: 'var(--destructive)',
        },
    };
    return (
        <ChartContainer
            config={config}
            className="aspect-auto h-64 w-full"
            data-testid={testId}
        >
            <BarChart
                data={rows}
                margin={{ left: -8, right: 8 }}
                accessibilityLayer
            >
                <CartesianGrid vertical={false} />
                <XAxis
                    dataKey="label"
                    tickLine={false}
                    axisLine={false}
                    minTickGap={24}
                />
                <YAxis
                    tickLine={false}
                    axisLine={false}
                    width={48}
                    allowDecimals={false}
                />
                <ChartTooltip content={<ChartTooltipContent />} />
                <ChartLegend content={<ChartLegendContent />} />
                <Bar
                    dataKey="delivered"
                    stackId="s"
                    fill="var(--color-delivered)"
                />
                <Bar dataKey="sent" stackId="s" fill="var(--color-sent)" />
                <Bar
                    dataKey="failed"
                    stackId="s"
                    fill="var(--color-failed)"
                    radius={[4, 4, 0, 0]}
                />
            </BarChart>
        </ChartContainer>
    );
}
