'use client';

import { TenantStatusBadge } from '../../badges';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
    Building2,
    Coins,
    Handshake,
    Receipt,
    Send,
    Users,
} from 'lucide-react';
import { ClientDataTable } from '@/components/client-data-table';
import { useFormatDateTime } from '@/components/display-preferences';
import { usePlanName } from '@/components/plan-usage';
import { CostValue, Kpi, SendsChart } from '@/components/partner-usage';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DatePicker } from '@/components/ui/date-picker';
import {
    Empty,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from '@/components/ui/empty';
import { Label } from '@/components/ui/label';
import { Segmented } from '@/components/ui/segmented';
import { Spinner } from '@/components/ui/spinner';
import { useNumbers, useT } from '@/i18n/client';
import { GROUP_BYS, type UsageGroupBy } from '@/lib/partner-panel';
import type { Schemas } from '@/lib/types';

type Report = Schemas['PlatformPartnerReport'];
type Provider = Schemas['PlatformPartnerProvider'];

/** The range and period controls of both report pages. */
export function RangeControls({
    base,
    from,
    to,
    groupBy,
}: {
    base: string;
    from: string;
    to: string;
    groupBy: UsageGroupBy;
}) {
    const t = useT();
    const router = useRouter();
    const [f, setF] = useState(from);
    const [tt, setTt] = useState(to);
    const [pending, startTransition] = useTransition();
    const go = (p: { from: string; to: string; group_by: string }) =>
        startTransition(() => router.push(`${base}?${new URLSearchParams(p)}`));
    const invalid = !!f && !!tt && f > tt;
    return (
        <form
            className="mb-6 flex flex-wrap items-end gap-3"
            onSubmit={(e) => {
                e.preventDefault();
                if (!invalid) go({ from: f, to: tt, group_by: groupBy });
            }}
        >
            <div className="grid gap-1.5">
                <Label htmlFor="report-from">{t('provider.usage.from')}</Label>
                <DatePicker
                    id="report-from"
                    value={f}
                    max={tt}
                    onValueChange={setF}
                    className="w-40"
                />
            </div>
            <div className="grid gap-1.5">
                <Label htmlFor="report-to">{t('provider.usage.to')}</Label>
                <DatePicker
                    id="report-to"
                    value={tt}
                    min={f}
                    onValueChange={setTt}
                    className="w-40"
                />
            </div>
            <Button
                type="submit"
                variant="outline"
                disabled={invalid || pending}
            >
                {pending && <Spinner />}
                {t('common.apply')}
            </Button>
            <div className="grid gap-1.5">
                <Label>{t('provider.usage.groupBy')}</Label>
                <Segmented
                    aria-label={t('provider.usage.groupBy')}
                    value={groupBy}
                    options={GROUP_BYS.map((g) => ({
                        value: g,
                        label: t(`provider.usage.groups.${g}`),
                    }))}
                    onValueChange={(g) => go({ from, to, group_by: g })}
                />
            </div>
        </form>
    );
}

export function ProviderReport({
    report,
    plans,
}: {
    report: Report;
    /** The plans, for their names (the report has the keys). */
    plans: Schemas['PlatformPlan'][];
}) {
    const t = useT();
    const { number: fmtNumber } = useNumbers();
    const planName = usePlanName();
    const planLabel = (key?: string | null) => {
        if (!key) return '—';
        const plan = plans.find((x) => x.key === key);
        return plan ? planName(plan) : key;
    };
    const router = useRouter();
    const formatDateTime = useFormatDateTime();
    const tot = report.totals;
    const range = `from=${report.from}&to=${report.to}&group_by=${report.group_by}`;
    return (
        <div className="space-y-6" data-testid="provider-report">
            <RangeControls
                base="/providers/report"
                from={report.from}
                to={report.to}
                groupBy={report.group_by}
            />
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
                <Kpi
                    icon={Handshake}
                    label={t('provider.admin.totals.providers')}
                    value={fmtNumber(report.providers_total)}
                />
                <Kpi
                    icon={Users}
                    label={t('provider.admin.totals.customers')}
                    value={fmtNumber(tot.customers_total)}
                    hint={t('provider.admin.totals.customersHint', {
                        active: fmtNumber(tot.customers_active),
                    })}
                />
                <Kpi
                    icon={Send}
                    label={t('provider.admin.totals.messages')}
                    value={fmtNumber(tot.messages.total)}
                    hint={t('provider.admin.totals.messagesHint', {
                        failed: fmtNumber(tot.messages.failed),
                    })}
                    testId="provider-report-messages"
                />
                <Kpi
                    icon={Coins}
                    label={t('provider.admin.totals.credits')}
                    value={fmtNumber(tot.credits.consumed)}
                    hint={t('provider.admin.totals.creditsHint', {
                        granted: fmtNumber(tot.credits.granted),
                    })}
                />
                <Kpi
                    icon={Receipt}
                    label={t('provider.admin.totals.cost')}
                    value={
                        <CostValue cost={tot.meta_cost} className="text-2xl" />
                    }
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
                    />
                </CardContent>
            </Card>
            <ClientDataTable<Provider>
                rows={report.providers}
                rowId={(p) => p.tenant_id}
                storageKey="admin-provider-report"
                initialSort="-messages"
                pageSize={25}
                rowTestId="provider-report-row"
                searchText={(p) => `${p.name} ${p.slug} ${p.plan_key ?? ''}`}
                searchPlaceholder={t('table.search')}
                onRowClick={(p) =>
                    router.push(`/providers/report/${p.tenant_id}?${range}`)
                }
                empty={
                    <Empty className="py-12">
                        <EmptyHeader>
                            <EmptyMedia variant="icon">
                                <Building2 />
                            </EmptyMedia>
                            <EmptyTitle>{t('provider.admin.empty')}</EmptyTitle>
                            <EmptyDescription>
                                {t('provider.admin.emptyHint')}
                            </EmptyDescription>
                        </EmptyHeader>
                    </Empty>
                }
                columns={[
                    {
                        id: 'provider',
                        header: t('provider.admin.columns.provider'),
                        hideable: false,
                        sortValue: (p) => p.name,
                        cell: (p) => (
                            <div className="min-w-0">
                                <div className="flex items-center gap-2 truncate font-medium">
                                    {p.name}
                                    {p.status !== 'active' && (
                                        <TenantStatusBadge
                                            status={
                                                p.status as Schemas['TenantStatus']
                                            }
                                        />
                                    )}
                                </div>
                                <div className="truncate font-mono text-xs text-muted-foreground">
                                    {p.slug}
                                </div>
                            </div>
                        ),
                    },
                    {
                        id: 'plan',
                        header: t('provider.admin.columns.plan'),
                        sortValue: (p) => planLabel(p.plan_key),
                        cell: (p) => (
                            <span className="text-sm text-muted-foreground">
                                {planLabel(p.plan_key)}
                            </span>
                        ),
                    },
                    {
                        id: 'customers',
                        header: t('provider.admin.columns.customers'),
                        sortValue: (p) => p.customers_total,
                        cell: (p) => (
                            <span className="text-sm tabular-nums">
                                {fmtNumber(p.customers_total)}
                                <span className="ml-1 text-xs text-muted-foreground">
                                    ({fmtNumber(p.customers_active)})
                                </span>
                            </span>
                        ),
                    },
                    {
                        id: 'messages',
                        header: t('provider.admin.columns.messages'),
                        sortValue: (p) => p.messages.total,
                        cell: (p) => (
                            <span className="font-medium tabular-nums">
                                {fmtNumber(p.messages.total)}
                            </span>
                        ),
                    },
                    {
                        id: 'failed',
                        header: t('provider.admin.columns.failed'),
                        sortValue: (p) => p.messages.failed,
                        cell: (p) => (
                            <span
                                className={
                                    p.messages.failed > 0
                                        ? 'text-destructive tabular-nums'
                                        : 'tabular-nums'
                                }
                            >
                                {fmtNumber(p.messages.failed)}
                            </span>
                        ),
                    },
                    {
                        id: 'granted',
                        header: t('provider.admin.columns.granted'),
                        sortValue: (p) => p.credits.granted,
                        cell: (p) => (
                            <span className="tabular-nums">
                                {fmtNumber(p.credits.granted)}
                            </span>
                        ),
                    },
                    {
                        id: 'consumed',
                        header: t('provider.admin.columns.consumed'),
                        sortValue: (p) => p.credits.consumed,
                        cell: (p) => (
                            <span className="tabular-nums">
                                {fmtNumber(p.credits.consumed)}
                            </span>
                        ),
                    },
                    {
                        id: 'cost',
                        header: t('provider.admin.columns.cost'),
                        sortValue: (p) =>
                            Number(p.meta_cost.amounts[0]?.amount ?? 0),
                        cell: (p) => (
                            <CostValue cost={p.meta_cost} className="text-sm" />
                        ),
                    },
                    {
                        id: 'last',
                        header: t('provider.admin.columns.lastSent'),
                        sortValue: (p) => p.last_sent_at ?? '',
                        defaultHidden: true,
                        cell: (p) => (
                            <span className="text-sm whitespace-nowrap text-muted-foreground">
                                {p.last_sent_at
                                    ? formatDateTime(p.last_sent_at)
                                    : '—'}
                            </span>
                        ),
                    },
                ]}
            />
        </div>
    );
}
