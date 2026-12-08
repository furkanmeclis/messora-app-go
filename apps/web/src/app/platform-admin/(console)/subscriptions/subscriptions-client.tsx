'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Eye, Repeat } from 'lucide-react';
import { ClientDataTable } from '@/components/client-data-table';
import { useMoney } from '@/components/billing';
import { useFormatDate } from '@/components/display-preferences';
import { useLocale, useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import {
    ClearFilters,
    CsvButton,
    EmptyState,
    FilterSelect,
    SearchBox,
    StatusChips,
    type AdminClientColumn,
} from '../admin-table';
import { SubscriptionBadge } from '../badges';

type Sub = Schemas['PlatformSubscription'];

const STATUSES = [
    'trial',
    'active',
    'past_due',
    'read_only',
    'canceled',
] as const;

/** Every company's subscription. */
export function SubscriptionsList({
    rows,
    plans,
}: {
    rows: Sub[];
    plans: Pick<Schemas['PlatformPlan'], 'key' | 'name_tr' | 'name_en'>[];
}) {
    const t = useT();
    const locale = useLocale();
    const money = useMoney();
    const fmtDate = useFormatDate();
    const router = useRouter();
    const planName = (r: Sub) =>
        (locale === 'tr' ? r.plan_name_tr : r.plan_name_en) ||
        r.plan_key ||
        '—';
    const columns: AdminClientColumn<Sub>[] = [
        {
            id: 'company',
            header: t('billing.admin.subs.company'),
            hideable: false,
            sortValue: (r) => r.tenant.name,
            csv: (r) => r.tenant.name,
            cell: (r) => (
                <div>
                    <Link
                        href={`/tenants/${r.tenant.id}`}
                        className="font-medium hover:underline"
                    >
                        {r.tenant.name}
                    </Link>
                    <div className="text-xs text-muted-foreground">
                        {r.tenant.slug}
                    </div>
                </div>
            ),
        },
        {
            id: 'plan',
            header: t('billing.admin.subs.plan'),
            sortValue: (r) => planName(r),
            csv: (r) => r.plan_key,
            cell: (r) => (
                <span className="text-sm">
                    {planName(r)}
                    {r.billing_cycle && (
                        <span className="text-muted-foreground">
                            {' · '}
                            {t(`billing.cycle.${r.billing_cycle}`)}
                        </span>
                    )}
                </span>
            ),
        },
        {
            id: 'status',
            header: t('billing.admin.subs.status'),
            sortValue: (r) => r.status,
            csv: (r) => r.status,
            cell: (r) => <SubscriptionBadge status={r.status} />,
        },
        {
            id: 'periodEnd',
            header: t('billing.admin.subs.periodEnd'),
            sortValue: (r) => r.period_end ?? r.trial_ends_at ?? '',
            csv: (r) => r.period_end ?? r.trial_ends_at,
            cell: (r) => (
                <span className="text-sm whitespace-nowrap">
                    {r.period_end || r.trial_ends_at
                        ? fmtDate((r.period_end ?? r.trial_ends_at)!)
                        : '—'}
                </span>
            ),
        },
        {
            id: 'monthly',
            header: t('billing.admin.subs.monthly'),
            className: 'text-right',
            sortValue: (r) => Number(r.monthly_value),
            csv: (r) => r.monthly_value,
            cell: (r) => (
                <span className="tabular-nums">
                    {money(r.monthly_value, r.currency)}
                </span>
            ),
        },
        {
            id: 'open',
            header: t('billing.admin.subs.open'),
            className: 'text-right',
            sortValue: (r) => Number(r.open_amount),
            csv: (r) => r.open_amount,
            cell: (r) => (
                <span
                    className={
                        Number(r.open_amount) > 0
                            ? 'font-medium text-warning tabular-nums'
                            : 'tabular-nums'
                    }
                >
                    {money(r.open_amount, 'USD')}
                    {Number(r.open_amount_try) > 0 && (
                        <span className="block text-xs text-muted-foreground">
                            + {money(r.open_amount_try, 'TRY')}
                        </span>
                    )}
                </span>
            ),
        },
    ];
    return (
        <div data-testid="subscriptions">
            <ClientDataTable
                rows={rows}
                columns={columns}
                rowId={(r) => r.tenant.id}
                storageKey="admin:subscriptions"
                initialSort="company"
                rowTestId="subscription-row"
                onRowClick={(r) => router.push(`/tenants/${r.tenant.id}`)}
                rowMenu={(r) => [
                    [
                        {
                            id: 'open',
                            label: t('admin.onboardings.openCompany'),
                            icon: Eye,
                            run: () => router.push(`/tenants/${r.tenant.id}`),
                        },
                    ],
                ]}
                toolbar={
                    <>
                        <SearchBox placeholder={t('platform.tenants.search')} />
                        <StatusChips
                            allLabel={t('billing.admin.subs.all')}
                            chips={STATUSES.map((s) => ({
                                value: s,
                                label: t(`billing.status.${s}`),
                                tone:
                                    s === 'active'
                                        ? 'good'
                                        : s === 'trial'
                                          ? 'default'
                                          : s === 'canceled'
                                            ? 'muted'
                                            : 'bad',
                            }))}
                        />
                        <FilterSelect
                            param="plan"
                            label={t('admin.tenants.allPlans')}
                            options={plans.map((p) => ({
                                value: p.key,
                                label: locale === 'tr' ? p.name_tr : p.name_en,
                            }))}
                        />
                        <ClearFilters keys={['q', 'status', 'plan']} />
                        <CsvButton
                            rows={rows}
                            columns={columns}
                            name="subscriptions"
                        />
                    </>
                }
                empty={
                    <EmptyState
                        icon={<Repeat />}
                        title={t('billing.admin.subs.empty')}
                    />
                }
                noMatch={<EmptyState title={t('table.noMatch')} />}
            />
        </div>
    );
}
