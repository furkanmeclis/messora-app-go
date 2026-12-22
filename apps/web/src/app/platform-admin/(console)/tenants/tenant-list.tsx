'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Building2, Copy, ExternalLink, Eye } from 'lucide-react';
import { useFormatDateTime } from '@/components/display-preferences';
import { useLocale, useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import {
    EmptyState,
    FilterSelect,
    ServerTable,
    type AdminColumn,
} from '../admin-table';
import { SubscriptionBadge, TenantStatusBadge } from '../badges';

type Tenant = Schemas['PlatformTenant'];
type Plan = Pick<Schemas['PlatformPlan'], 'key' | 'name_tr' | 'name_en'>;

const SUBS = ['trial', 'active', 'past_due', 'read_only', 'canceled'] as const;

/** The plan's name in the panel's language. */
function usePlanName(plans: Plan[]) {
    const locale = useLocale();
    return (key: string | null) => {
        const p = plans.find((x) => x.key === key);
        return p ? (locale === 'tr' ? p.name_tr : p.name_en) : (key ?? '—');
    };
}

/** The subscription and plan filters of the company list. */
export function TenantSelects({ plans }: { plans: Plan[] }) {
    const t = useT();
    const planName = usePlanName(plans);
    return (
        <>
            <FilterSelect
                param="subscription_status"
                label={t('admin.tenants.allSubscriptions')}
                options={SUBS.map((s) => ({
                    value: s,
                    label: t(`platform.tenants.subscription.${s}`),
                }))}
            />
            <FilterSelect
                param="plan"
                label={t('admin.tenants.allPlans')}
                options={[
                    ...plans.map((p) => ({
                        value: p.key,
                        label: planName(p.key),
                    })),
                    { value: 'none', label: t('admin.tenants.noPlan') },
                ]}
            />
        </>
    );
}

/** Every company: sorting and numbered pages (filters: the page's shell). */
export function TenantList({
    rows,
    total,
    page,
    pageSize,
    sort,
    plans,
}: {
    rows: Tenant[];
    total: number;
    page: number;
    pageSize: number;
    sort?: string;
    plans: Plan[];
}) {
    const t = useT();
    const router = useRouter();
    const fmt = useFormatDateTime();
    const planName = usePlanName(plans);
    const columns: AdminColumn<Tenant>[] = [
        {
            id: 'name',
            header: t('platform.tenants.columns.name'),
            hideable: false,
            sort: { asc: 'name_asc', desc: 'name_desc' },
            csv: (r) => r.name,
            cell: (r) => (
                <div className="min-w-0">
                    <Link
                        href={`/tenants/${r.id}`}
                        className="font-medium hover:underline"
                    >
                        {r.name}
                    </Link>
                    <div className="text-xs text-muted-foreground">
                        {r.slug}
                    </div>
                </div>
            ),
        },
        {
            id: 'address',
            header: t('platform.tenants.columns.address'),
            csv: (r) => r.primary_host,
            cell: (r) => (
                <span className="font-mono text-xs">
                    {r.primary_host ?? '—'}
                </span>
            ),
        },
        {
            id: 'status',
            header: t('platform.tenants.columns.status'),
            csv: (r) => r.status,
            cell: (r) => <TenantStatusBadge status={r.status} />,
        },
        {
            id: 'subscription',
            header: t('platform.tenants.columns.subscription'),
            sort: { asc: 'trial_ends', desc: 'trial_ends' },
            csv: (r) => r.subscription_status,
            cell: (r) => (
                <div>
                    <SubscriptionBadge status={r.subscription_status} />
                    {r.trial_ends_at && (
                        <div className="mt-1 text-xs whitespace-nowrap text-muted-foreground">
                            {t('platform.tenants.trialEnds', {
                                date: fmt(r.trial_ends_at),
                            })}
                        </div>
                    )}
                </div>
            ),
        },
        {
            id: 'plan',
            header: t('plans.admin.tenants.plan'),
            csv: (r) => r.plan_key,
            cell: (r) => (
                <span className="text-sm" data-testid="tenant-row-plan">
                    {planName(r.plan_key)}
                </span>
            ),
        },
        {
            id: 'members',
            header: t('platform.tenants.columns.members'),
            className: 'text-right',
            sort: { asc: 'members_desc', desc: 'members_desc' },
            csv: (r) => r.member_count,
            cell: (r) => <span className="tabular-nums">{r.member_count}</span>,
        },
        {
            id: 'created',
            header: t('platform.tenants.columns.created'),
            sort: { asc: 'oldest', desc: 'newest' },
            csv: (r) => r.created_at,
            cell: (r) => (
                <span className="text-sm whitespace-nowrap text-muted-foreground">
                    {fmt(r.created_at)}
                </span>
            ),
        },
    ];
    return (
        <ServerTable
            rows={rows}
            total={total}
            page={page}
            pageSize={pageSize}
            sort={sort}
            columns={columns}
            rowId={(r) => r.id}
            storageKey="tenants"
            csvName="companies"
            rowTestId="tenant-row"
            onRowClick={(r) => router.push(`/tenants/${r.id}`)}
            rowMenu={(r) => [
                [
                    {
                        id: 'open',
                        label: t('admin.table.open'),
                        icon: Eye,
                        run: () => router.push(`/tenants/${r.id}`),
                    },
                    ...(r.url
                        ? [
                              {
                                  id: 'visit',
                                  label: t('admin.tenants.visit'),
                                  icon: ExternalLink,
                                  run: () => window.open(r.url!, '_blank'),
                              },
                          ]
                        : []),
                    {
                        id: 'copy',
                        label: t('admin.table.copyId'),
                        icon: Copy,
                        run: () => void navigator.clipboard.writeText(r.id),
                    },
                ],
            ]}
            empty={
                <EmptyState
                    icon={<Building2 />}
                    title={t('platform.tenants.empty')}
                    hint={t('admin.table.emptyHint')}
                />
            }
        />
    );
}
