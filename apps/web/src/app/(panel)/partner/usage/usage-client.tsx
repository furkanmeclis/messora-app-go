'use client';

import { useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CheckCheck, Coins, Download, Receipt, Send } from 'lucide-react';
import { ClientDataTable } from '@/components/client-data-table';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { DatePicker } from '@/components/ui/date-picker';
import { Label } from '@/components/ui/label';
import { Segmented } from '@/components/ui/segmented';
import { Spinner } from '@/components/ui/spinner';
import { useNumbers, useT } from '@/i18n/client';
import {
    deliveryRate,
    GROUP_BYS,
    USAGE_PRESETS,
    type UsageGroupBy,
    type UsagePreset,
} from '@/lib/partner-panel';
import type { Schemas } from '@/lib/types';
import { PageHeading } from '../../panel-header';
import { CostValue, Kpi, NAME_CELL } from '../partner-ui';
import {
    CreditsChart,
    SendsChart,
    useFormatRate,
} from '@/components/partner-usage';

type Usage = Schemas['PartnerUsage'];
type Row = Schemas['PartnerUsageCustomer'];

export function UsageClient({
    usage,
    preset,
}: {
    usage: Usage;
    preset: UsagePreset | null;
}) {
    const t = useT();
    const { number: fmtNumber } = useNumbers();
    const router = useRouter();
    const formatRate = useFormatRate();
    const [pending, startTransition] = useTransition();
    const tot = usage.totals;
    const rate = deliveryRate(tot.messages);
    const go = (p: Record<string, string>) =>
        startTransition(() =>
            router.push(`/partner/usage?${new URLSearchParams(p)}`),
        );
    const custom = (from: string, to: string) =>
        go({ from, to, group_by: usage.group_by });
    const csv = `/bff/partner/usage?${new URLSearchParams({
        from: usage.from,
        to: usage.to,
        group_by: usage.group_by,
    })}`;
    return (
        <div className="space-y-6" data-testid="partner-usage">
            <PageHeading
                title={t('provider.usage.title')}
                description={t('provider.usage.description')}
                actions={
                    <Button variant="outline" asChild>
                        <a href={csv} download data-testid="partner-usage-csv">
                            <Download />
                            {t('provider.usage.csv')}
                        </a>
                    </Button>
                }
            />
            <div className="flex flex-wrap items-end gap-4">
                <div className="grid gap-1.5">
                    <Label>{t('provider.usage.range')}</Label>
                    <Segmented
                        aria-label={t('provider.usage.range')}
                        value={preset ?? undefined}
                        options={USAGE_PRESETS.map((r) => ({
                            value: r,
                            label: t(`provider.usage.ranges.${r}`),
                        }))}
                        onValueChange={(r) => go({ range: r })}
                    />
                </div>
                <div className="grid gap-1.5">
                    <Label htmlFor="partner-usage-from">
                        {t('provider.usage.from')}
                    </Label>
                    <DatePicker
                        id="partner-usage-from"
                        value={usage.from}
                        max={usage.to}
                        onValueChange={(v) => v && custom(v, usage.to)}
                        className="w-40"
                    />
                </div>
                <div className="grid gap-1.5">
                    <Label htmlFor="partner-usage-to">
                        {t('provider.usage.to')}
                    </Label>
                    <DatePicker
                        id="partner-usage-to"
                        value={usage.to}
                        min={usage.from}
                        onValueChange={(v) => v && custom(usage.from, v)}
                        className="w-40"
                    />
                </div>
                <div className="grid gap-1.5">
                    <Label>{t('provider.usage.groupBy')}</Label>
                    <Segmented
                        aria-label={t('provider.usage.groupBy')}
                        value={usage.group_by}
                        options={GROUP_BYS.map((g) => ({
                            value: g,
                            label: t(`provider.usage.groups.${g}`),
                        }))}
                        onValueChange={(g: UsageGroupBy) =>
                            go({ from: usage.from, to: usage.to, group_by: g })
                        }
                    />
                </div>
                {pending && <Spinner className="mb-2 text-muted-foreground" />}
            </div>

            <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                <Kpi
                    icon={Send}
                    label={t('provider.usage.kpi.messages')}
                    value={fmtNumber(tot.messages.total)}
                    hint={t('provider.usage.kpi.messagesHint', {
                        customers: fmtNumber(usage.customers_active),
                        total: fmtNumber(usage.customers_total),
                    })}
                    testId="partner-usage-messages"
                />
                <Kpi
                    icon={CheckCheck}
                    label={t('provider.usage.kpi.delivery')}
                    value={formatRate(rate)}
                    hint={t('provider.usage.kpi.deliveryHint', {
                        failed: fmtNumber(tot.messages.failed),
                    })}
                    tone={rate != null && rate < 0.9 ? 'warn' : undefined}
                />
                <Kpi
                    icon={Coins}
                    label={t('provider.usage.kpi.consumed')}
                    value={fmtNumber(tot.credits.consumed)}
                    hint={[
                        t('provider.usage.kpi.consumedHint', {
                            released: fmtNumber(tot.credits.released),
                            granted: fmtNumber(tot.credits.granted),
                        }),
                        ...(tot.credits.unlimited > 0
                            ? [
                                  t('provider.usage.kpi.unlimitedHint', {
                                      count: fmtNumber(tot.credits.unlimited),
                                  }),
                              ]
                            : []),
                    ].join(' · ')}
                    testId="partner-usage-consumed"
                />
                <Kpi
                    icon={Receipt}
                    label={t('provider.usage.kpi.cost')}
                    value={<CostValue cost={tot.meta_cost} kpi />}
                    info={t('provider.common.estimatedHint')}
                />
            </div>

            <div className="grid gap-6 xl:grid-cols-2">
                <Card>
                    <CardHeader>
                        <CardTitle>{t('provider.usage.chart.title')}</CardTitle>
                        <CardDescription>
                            {t('provider.usage.chart.description')}
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <SendsChart
                            periods={usage.periods}
                            groupBy={usage.group_by}
                            testId="partner-usage-chart"
                        />
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader>
                        <CardTitle>
                            {t('provider.usage.creditsChart.title')}
                        </CardTitle>
                        <CardDescription>
                            {t('provider.usage.creditsChart.description')}
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <CreditsChart
                            periods={usage.periods}
                            groupBy={usage.group_by}
                        />
                    </CardContent>
                </Card>
            </div>

            <section
                className="space-y-3"
                data-testid="partner-usage-breakdown"
            >
                <h2 className="text-base font-semibold">
                    {t('provider.usage.breakdown.title')}
                </h2>
                <ClientDataTable<Row>
                    rows={usage.customers}
                    rowId={(r) => r.customer.id}
                    storageKey="partner-usage-customers"
                    initialSort="-messages"
                    pageSize={25}
                    rowTestId="partner-usage-row"
                    searchText={(r) =>
                        `${r.customer.external_id} ${r.customer.display_name} ${r.name}`
                    }
                    searchPlaceholder={t('provider.customers.search')}
                    onRowClick={(r) =>
                        router.push(`/partner/customers/${r.customer.id}`)
                    }
                    empty={
                        <p className="py-8 text-center text-sm text-muted-foreground">
                            {t('provider.usage.breakdown.empty')}
                        </p>
                    }
                    columns={[
                        {
                            id: 'customer',
                            header: t(
                                'provider.usage.breakdown.columns.customer',
                            ),
                            hideable: false,
                            sortValue: (r) => r.customer.display_name,
                            cell: (r) => (
                                <div className={NAME_CELL}>
                                    <Link
                                        href={`/partner/customers/${r.customer.id}`}
                                        title={r.customer.display_name}
                                        className="block truncate font-medium hover:underline"
                                    >
                                        {r.customer.display_name}
                                    </Link>
                                    <div className="truncate font-mono text-xs text-muted-foreground">
                                        {r.customer.external_id}
                                    </div>
                                </div>
                            ),
                        },
                        {
                            id: 'messages',
                            header: t(
                                'provider.usage.breakdown.columns.messages',
                            ),
                            sortValue: (r) => r.messages.total,
                            cell: (r) => (
                                <span className="tabular-nums">
                                    {fmtNumber(r.messages.total)}
                                </span>
                            ),
                        },
                        {
                            id: 'delivered',
                            header: t(
                                'provider.usage.breakdown.columns.delivered',
                            ),
                            sortValue: (r) =>
                                r.messages.delivered + r.messages.read,
                            cell: (r) => (
                                <span className="tabular-nums">
                                    {fmtNumber(
                                        r.messages.delivered + r.messages.read,
                                    )}
                                </span>
                            ),
                        },
                        {
                            id: 'failed',
                            header: t(
                                'provider.usage.breakdown.columns.failed',
                            ),
                            sortValue: (r) => r.messages.failed,
                            cell: (r) => (
                                <span
                                    className={
                                        r.messages.failed > 0
                                            ? 'text-destructive tabular-nums'
                                            : 'tabular-nums'
                                    }
                                >
                                    {fmtNumber(r.messages.failed)}
                                </span>
                            ),
                        },
                        {
                            id: 'consumed',
                            header: t(
                                'provider.usage.breakdown.columns.consumed',
                            ),
                            sortValue: (r) => r.credits.consumed,
                            cell: (r) => (
                                <span className="tabular-nums">
                                    {fmtNumber(r.credits.consumed)}
                                </span>
                            ),
                        },
                        {
                            id: 'unlimited',
                            header: t(
                                'provider.usage.breakdown.columns.unlimited',
                            ),
                            sortValue: (r) => r.credits.unlimited,
                            defaultHidden: tot.credits.unlimited === 0,
                            cell: (r) => (
                                <span className="tabular-nums">
                                    {fmtNumber(r.credits.unlimited)}
                                </span>
                            ),
                        },
                        {
                            id: 'released',
                            header: t(
                                'provider.usage.breakdown.columns.released',
                            ),
                            sortValue: (r) => r.credits.released,
                            defaultHidden: true,
                            cell: (r) => (
                                <span className="tabular-nums">
                                    {fmtNumber(r.credits.released)}
                                </span>
                            ),
                        },
                        {
                            id: 'cost',
                            header: t('provider.usage.breakdown.columns.cost'),
                            sortValue: (r) =>
                                Number(r.meta_cost.amounts[0]?.amount ?? 0),
                            cell: (r) => (
                                <CostValue
                                    cost={r.meta_cost}
                                    className="text-sm"
                                />
                            ),
                        },
                        {
                            id: 'balance',
                            header: t(
                                'provider.usage.breakdown.columns.balance',
                            ),
                            sortValue: (r) =>
                                r.unlimited_credits
                                    ? Number.MAX_SAFE_INTEGER
                                    : r.balance.available,
                            cell: (r) => (
                                <span className="tabular-nums">
                                    {r.unlimited_credits
                                        ? t('provider.common.unlimited')
                                        : fmtNumber(r.balance.available)}
                                </span>
                            ),
                        },
                    ]}
                />
            </section>
            <p className="text-xs text-muted-foreground">
                {t('provider.usage.rangeHint', { timezone: usage.timezone })}{' '}
                {t('provider.common.estimatedHint')}
            </p>
        </div>
    );
}
