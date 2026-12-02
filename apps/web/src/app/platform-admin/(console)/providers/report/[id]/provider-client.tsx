'use client';

import Link from 'next/link';
import {
    AlertTriangle,
    ArrowLeft,
    Building2,
    Coins,
    Receipt,
    Send,
    Users,
} from 'lucide-react';
import { ClientDataTable } from '@/components/client-data-table';
import { CostValue, Kpi, SendsChart } from '@/components/partner-usage';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useNumbers, useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { RangeControls } from '../report-client';

type Report = Schemas['PlatformPartnerProviderReport'];
type Failure = Report['failures'][number];
type Row = Schemas['PartnerUsageCustomer'];

export function ProviderDetailReport({ report }: { report: Report }) {
    const t = useT();
    const { number: fmtNumber } = useNumbers();
    const p = report.provider;
    const range = `from=${report.from}&to=${report.to}&group_by=${report.group_by}`;
    return (
        <div className="space-y-6" data-testid="provider-report-detail">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <Link
                    href={`/providers/report?${range}`}
                    className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
                >
                    <ArrowLeft className="size-4" />
                    {t('provider.admin.back')}
                </Link>
                <Button variant="outline" size="sm" asChild>
                    <Link href={`/tenants/${p.tenant_id}`}>
                        <Building2 />
                        {t('provider.admin.detail.company')}
                    </Link>
                </Button>
            </div>
            <RangeControls
                base={`/providers/report/${p.tenant_id}`}
                from={report.from}
                to={report.to}
                groupBy={report.group_by}
            />
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <Kpi
                    icon={Users}
                    label={t('provider.admin.totals.customers')}
                    value={fmtNumber(p.customers_total)}
                    hint={t('provider.admin.totals.customersHint', {
                        active: fmtNumber(p.customers_active),
                    })}
                />
                <Kpi
                    icon={Send}
                    label={t('provider.admin.totals.messages')}
                    value={fmtNumber(p.messages.total)}
                    hint={t('provider.admin.totals.messagesHint', {
                        failed: fmtNumber(p.messages.failed),
                    })}
                    testId="provider-detail-messages"
                />
                <Kpi
                    icon={Coins}
                    label={t('provider.admin.totals.credits')}
                    value={fmtNumber(p.credits.consumed)}
                    hint={t('provider.admin.totals.creditsHint', {
                        granted: fmtNumber(p.credits.granted),
                    })}
                />
                <Kpi
                    icon={Receipt}
                    label={t('provider.admin.totals.cost')}
                    value={<CostValue cost={p.meta_cost} kpi />}
                    info={t('provider.common.estimatedHint')}
                />
            </div>
            <Card>
                <CardHeader>
                    <CardTitle>{t('provider.admin.chart')}</CardTitle>
                </CardHeader>
                <CardContent>
                    <SendsChart
                        periods={report.periods}
                        groupBy={report.group_by}
                        testId="provider-detail-chart"
                    />
                </CardContent>
            </Card>
            <div className="grid gap-6 xl:grid-cols-2">
                <section
                    className="space-y-3"
                    data-testid="provider-detail-top"
                >
                    <h2 className="text-base font-semibold">
                        {t('provider.admin.detail.topCustomers')}
                    </h2>
                    <ClientDataTable<Row>
                        rows={report.top_customers}
                        rowId={(r) => r.customer.id}
                        storageKey="admin-provider-top"
                        initialSort="-messages"
                        pageSize={10}
                        rowTestId="provider-top-row"
                        empty={
                            <p className="py-8 text-center text-sm text-muted-foreground">
                                {t('provider.admin.detail.topEmpty')}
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
                                    <div className="max-w-40 min-w-0 sm:max-w-56">
                                        <div
                                            className="truncate font-medium"
                                            title={r.customer.display_name}
                                        >
                                            {r.customer.display_name}
                                        </div>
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
                                id: 'failed',
                                header: t(
                                    'provider.usage.breakdown.columns.failed',
                                ),
                                sortValue: (r) => r.messages.failed,
                                cell: (r) => (
                                    <span className="tabular-nums">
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
                                id: 'cost',
                                header: t(
                                    'provider.usage.breakdown.columns.cost',
                                ),
                                cell: (r) => (
                                    <CostValue
                                        cost={r.meta_cost}
                                        className="text-sm"
                                    />
                                ),
                            },
                        ]}
                    />
                </section>
                <section className="space-y-3">
                    <h2 className="flex items-center gap-2 text-base font-semibold">
                        <AlertTriangle className="size-4 text-destructive" />
                        {t('provider.admin.detail.failures')}
                    </h2>
                    <ClientDataTable<Failure>
                        rows={report.failures}
                        rowId={(f) => f.code || '-'}
                        storageKey="admin-provider-failures"
                        initialSort="-count"
                        pageSize={10}
                        rowTestId="provider-failure-row"
                        empty={
                            <p className="py-8 text-center text-sm text-muted-foreground">
                                {t('provider.admin.detail.failuresEmpty')}
                            </p>
                        }
                        columns={[
                            {
                                id: 'code',
                                header: t('provider.admin.detail.code'),
                                hideable: false,
                                sortValue: (f) => f.code,
                                cell: (f) => (
                                    <span className="font-mono text-sm">
                                        {f.code ||
                                            t('provider.admin.detail.noCode')}
                                    </span>
                                ),
                            },
                            {
                                id: 'reason',
                                header: t('provider.admin.detail.reason'),
                                cell: (f) => (
                                    <span className="line-clamp-2 max-w-sm text-sm text-muted-foreground">
                                        {f.title}
                                    </span>
                                ),
                            },
                            {
                                id: 'count',
                                header: t('provider.admin.detail.count'),
                                sortValue: (f) => f.messages,
                                cell: (f) => (
                                    <span className="tabular-nums">
                                        {fmtNumber(f.messages)}
                                    </span>
                                ),
                            },
                        ]}
                    />
                </section>
            </div>
        </div>
    );
}
