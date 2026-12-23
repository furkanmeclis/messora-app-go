'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { BarChart3, Building2, Handshake, Inbox } from 'lucide-react';
import { ClientDataTable } from '@/components/client-data-table';
import {
    useFormatDate,
    useFormatDateTime,
} from '@/components/display-preferences';
import { usePlanName } from '@/components/plan-usage';
import { Button } from '@/components/ui/button';
import { useNumbers, useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { CsvButton, EmptyState, type AdminClientColumn } from '../admin-table';
import { TenantStatusBadge } from '../badges';

type Provider = Schemas['PlatformPartnerProvider'];

/** The providers, active ones first; a row opens the provider's usage. */
export function ActiveProviders({
    report,
    pending,
    plans,
}: {
    report: Schemas['PlatformPartnerReport'];
    /** Applications waiting for a decision. */
    pending: number;
    /** The plans, for their names (the report has the keys). */
    plans: Schemas['PlatformPlan'][];
}) {
    const t = useT();
    const router = useRouter();
    const { number } = useNumbers();
    const planName = usePlanName();
    const fmtDate = useFormatDate();
    const fmt = useFormatDateTime();
    // Noon: a UTC day stays the same day in the admin's time zone.
    const day = (d: string) => fmtDate(`${d}T12:00:00Z`);
    const planLabel = (key?: string | null) => {
        if (!key) return '—';
        const plan = plans.find((x) => x.key === key);
        return plan ? planName(plan) : key;
    };
    const usage = (p: Provider) => `/providers/report/${p.tenant_id}`;
    const columns: AdminClientColumn<Provider>[] = [
        {
            id: 'provider',
            header: t('provider.admin.columns.provider'),
            hideable: false,
            sortValue: (p) => p.name,
            csv: (p) => p.name,
            cell: (p) => (
                <div className="min-w-0">
                    <Link
                        href={usage(p)}
                        className="font-medium hover:underline"
                    >
                        {p.name}
                    </Link>
                    <div className="truncate font-mono text-xs text-muted-foreground">
                        {p.slug}
                    </div>
                </div>
            ),
        },
        {
            id: 'status',
            header: t('provider.admin.active.status'),
            // The API's order (most sends first) stays within each group.
            sortValue: (p) => (p.status === 'active' ? 0 : 1),
            csv: (p) => p.status,
            cell: (p) => (
                <TenantStatusBadge
                    status={p.status as Schemas['TenantStatus']}
                />
            ),
        },
        {
            id: 'plan',
            header: t('provider.admin.columns.plan'),
            sortValue: (p) => planLabel(p.plan_key),
            csv: (p) => p.plan_key,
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
            csv: (p) => p.customers_total,
            cell: (p) => (
                <span className="tabular-nums">
                    {number(p.customers_total)}
                </span>
            ),
        },
        {
            id: 'messages',
            header: t('provider.admin.columns.messages'),
            sortValue: (p) => p.messages.total,
            csv: (p) => p.messages.total,
            cell: (p) => (
                <span className="font-medium tabular-nums">
                    {number(p.messages.total)}
                </span>
            ),
        },
        {
            id: 'last',
            header: t('provider.admin.columns.lastSent'),
            sortValue: (p) => p.last_sent_at ?? '',
            csv: (p) => p.last_sent_at,
            cell: (p) => (
                <span className="text-sm whitespace-nowrap text-muted-foreground">
                    {p.last_sent_at ? fmt(p.last_sent_at) : '—'}
                </span>
            ),
        },
    ];
    return (
        <div className="grid gap-4" data-testid="active-providers">
            {pending > 0 && (
                <div
                    className="flex flex-wrap items-center gap-3 rounded-xl border border-warning/40 bg-warning/10 px-4 py-3 text-sm"
                    data-testid="providers-pending"
                >
                    <Inbox className="size-4 shrink-0 text-warning" />
                    <span className="min-w-0 flex-1 font-medium">
                        {t('provider.admin.active.waiting', {
                            count: number(pending),
                        })}
                    </span>
                    <Button size="sm" variant="outline" asChild>
                        <Link href="/providers/applications">
                            {t('provider.admin.active.review')}
                        </Link>
                    </Button>
                </div>
            )}
            <ClientDataTable
                rows={report.providers}
                columns={columns}
                rowId={(p) => p.tenant_id}
                storageKey="admin:providers"
                initialSort="status"
                rowTestId="provider-row"
                searchText={(p) =>
                    `${p.name} ${p.slug} ${planLabel(p.plan_key)}`
                }
                searchPlaceholder={t('provider.admin.active.search')}
                onRowClick={(p) => router.push(usage(p))}
                rowMenu={(p) => [
                    [
                        {
                            id: 'usage',
                            label: t('provider.admin.active.usage'),
                            icon: BarChart3,
                            run: () => router.push(usage(p)),
                        },
                        {
                            id: 'company',
                            label: t('provider.admin.detail.company'),
                            icon: Building2,
                            run: () => router.push(`/tenants/${p.tenant_id}`),
                        },
                    ],
                ]}
                toolbar={
                    <>
                        <span className="text-sm text-muted-foreground">
                            {day(report.from)} – {day(report.to)}
                        </span>
                        <CsvButton
                            rows={report.providers}
                            columns={columns}
                            name="providers"
                        />
                    </>
                }
                empty={
                    <EmptyState
                        icon={<Handshake />}
                        title={t('provider.admin.empty')}
                        hint={t('provider.admin.emptyHint')}
                        action={
                            <Button size="sm" variant="outline" asChild>
                                <Link href="/providers/applications?status=all">
                                    {t('provider.admin.active.emptyAction')}
                                </Link>
                            </Button>
                        }
                    />
                }
                noMatch={<EmptyState title={t('table.noMatch')} />}
            />
        </div>
    );
}
