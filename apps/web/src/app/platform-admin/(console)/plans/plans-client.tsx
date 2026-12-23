'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Building2, Eye, EyeOff, Gem, Pencil, Plus } from 'lucide-react';
import { ClientDataTable } from '@/components/client-data-table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useLocale, useT } from '@/i18n/client';
import { formatBytes, formatPrice } from '@/lib/plan';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import { CsvButton, EmptyState, type AdminClientColumn } from '../admin-table';
import { FeatureIcon } from './feature-icon';
import { usePlanTexts } from './feature-text';

type Plan = Schemas['PlatformPlan'];

export function usePlanText() {
    const t = useT();
    const locale = useLocale();
    const num = (n: number) =>
        n === 0
            ? t('plans.unlimited')
            : new Intl.NumberFormat(locale).format(n);
    const price = (p: Plan, v: string | null) =>
        formatPrice(v, p.currency, locale) ?? '—';
    const name = (p: Pick<Plan, 'name_tr' | 'name_en' | 'key'>) =>
        (locale === 'tr' ? p.name_tr : p.name_en) || p.key;
    return { num, price, name, locale };
}

/** Plan cards: price, companies on it, visibility and the key limits. */
function PlanCard({ plan: p, features }: { plan: Plan; features: string[] }) {
    const t = useT();
    const texts = usePlanTexts();
    const on = features.filter(
        (f) => (p.features as unknown as Record<string, boolean>)[f],
    );
    const { num, price, name, locale } = usePlanText();
    return (
        <article
            data-testid="plan-card"
            data-plan={p.key}
            className={cn(
                'group relative flex flex-col gap-4 rounded-2xl border bg-card p-5 shadow-xs transition-shadow hover:shadow-md',
                !p.active && 'opacity-70',
            )}
        >
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <h2 className="truncate text-lg font-semibold">
                        {name(p)}
                    </h2>
                    <p className="font-mono text-xs text-muted-foreground">
                        {p.key}
                    </p>
                </div>
                <div className="flex flex-wrap justify-end gap-1">
                    {!p.active && (
                        <Badge variant="outline">
                            {t('plans.admin.plans.inactive')}
                        </Badge>
                    )}
                    {p.public ? (
                        <Badge variant="outline" className="gap-1">
                            <Eye className="size-3" />{' '}
                            {t('plans.admin.plans.public')}
                        </Badge>
                    ) : (
                        <Badge
                            variant="outline"
                            className="gap-1 text-muted-foreground"
                        >
                            <EyeOff className="size-3" />{' '}
                            {t('plans.admin.plans.hidden')}
                        </Badge>
                    )}
                </div>
            </div>
            <div>
                {p.custom_pricing ? (
                    <p className="text-2xl font-semibold">
                        {t('plans.customPricing')}
                    </p>
                ) : (
                    <p className="text-2xl font-semibold tabular-nums">
                        {price(p, p.price_monthly)}
                        <span className="ml-1 text-sm font-normal text-muted-foreground">
                            / {t('admin.plans.month')}
                        </span>
                    </p>
                )}
                {p.price_yearly && (
                    <p className="text-xs text-muted-foreground">
                        {t('plans.perYear', {
                            price: price(p, p.price_yearly),
                        })}
                    </p>
                )}
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                <dt className="text-muted-foreground">
                    {t('plans.limits.users')}
                </dt>
                <dd
                    className="text-right tabular-nums"
                    data-testid="plan-users"
                >
                    {num(p.limits.users)}
                </dd>
                <dt className="text-muted-foreground">
                    {t('plans.limits.phone_numbers')}
                </dt>
                <dd className="text-right tabular-nums">
                    {num(p.limits.phone_numbers)}
                </dd>
                <dt className="text-muted-foreground">
                    {t('plans.limits.storage_bytes')}
                </dt>
                <dd className="text-right tabular-nums">
                    {p.limits.storage_bytes === 0
                        ? t('plans.unlimited')
                        : formatBytes(p.limits.storage_bytes, locale)}
                </dd>
                <dt className="text-muted-foreground">
                    {t('plans.limits.ai_credits_per_month')}
                </dt>
                <dd className="text-right tabular-nums">
                    {num(p.limits.ai_credits_per_month)}
                </dd>
            </dl>
            {on.length > 0 && (
                <ul
                    className="grid gap-1.5 text-sm"
                    aria-label={t('plans.featuresTitle')}
                    data-testid="plan-card-features"
                >
                    {on.map((f) => (
                        <li key={f} className="flex items-center gap-2">
                            <FeatureIcon
                                feature={f}
                                className="size-6 rounded-md [&>svg]:size-3.5"
                            />
                            <span className="min-w-0 truncate">
                                {texts.feature(f)}
                            </span>
                        </li>
                    ))}
                </ul>
            )}
            <div className="mt-auto flex items-center justify-between gap-2 border-t pt-3">
                <Link
                    href={`/tenants?plan=${encodeURIComponent(p.key)}`}
                    className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
                    data-testid="plan-tenants"
                >
                    <Building2 className="size-4" />
                    {t('admin.plans.tenantCount', { count: p.tenant_count })}
                </Link>
                <Button asChild size="sm" variant="outline">
                    <Link
                        href={`/plans/${encodeURIComponent(p.key)}`}
                        data-testid="plan-edit"
                    >
                        <Pencil /> {t('plans.admin.plans.edit')}
                    </Link>
                </Button>
            </div>
        </article>
    );
}

export function PlansClient({
    plans,
    features,
}: {
    plans: Plan[];
    /** The features a plan switches (not those of Market extensions). */
    features: string[];
}) {
    const t = useT();
    const router = useRouter();
    const { num, price, name } = usePlanText();
    const columns: AdminClientColumn<Plan>[] = [
        {
            id: 'name',
            header: t('plans.admin.plans.name'),
            hideable: false,
            sortValue: (p) => p.sort_order,
            csv: (p) => p.key,
            cell: (p) => (
                <div>
                    <Link
                        href={`/plans/${p.key}`}
                        className="font-medium hover:underline"
                    >
                        {name(p)}
                    </Link>
                    <div className="font-mono text-xs text-muted-foreground">
                        {p.key}
                    </div>
                </div>
            ),
        },
        {
            id: 'monthly',
            header: t('plans.admin.plans.priceMonthly'),
            className: 'text-right',
            sortValue: (p) => Number(p.price_monthly ?? 0),
            csv: (p) => p.price_monthly,
            cell: (p) =>
                p.custom_pricing
                    ? t('plans.customPricing')
                    : price(p, p.price_monthly),
        },
        {
            id: 'yearly',
            header: t('plans.admin.plans.priceYearly'),
            className: 'text-right',
            sortValue: (p) => Number(p.price_yearly ?? 0),
            csv: (p) => p.price_yearly,
            cell: (p) => price(p, p.price_yearly),
        },
        {
            id: 'users',
            header: t('plans.limits.users'),
            className: 'text-right',
            sortValue: (p) => p.limits.users,
            csv: (p) => p.limits.users,
            cell: (p) => num(p.limits.users),
        },
        {
            id: 'tenants',
            header: t('plans.admin.plans.tenants'),
            className: 'text-right',
            sortValue: (p) => p.tenant_count,
            csv: (p) => p.tenant_count,
            cell: (p) => <span className="tabular-nums">{p.tenant_count}</span>,
        },
        {
            id: 'visibility',
            header: t('admin.plans.visibility'),
            csv: (p) =>
                `${p.active ? 'active' : 'inactive'}/${p.public ? 'public' : 'hidden'}`,
            cell: (p) => (
                <div className="flex gap-1">
                    <Badge variant="outline">
                        {p.active
                            ? t('plans.admin.plans.active')
                            : t('plans.admin.plans.inactive')}
                    </Badge>
                    <Badge variant="outline">
                        {p.public
                            ? t('plans.admin.plans.public')
                            : t('plans.admin.plans.hidden')}
                    </Badge>
                </div>
            ),
        },
    ];
    return (
        <div className="grid gap-8">
            <div
                className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
                data-testid="plan-cards"
            >
                {plans.map((p) => (
                    <PlanCard key={p.key} plan={p} features={features} />
                ))}
                <Link
                    href="/plans/new"
                    className="flex min-h-48 flex-col items-center justify-center gap-2 rounded-2xl border border-dashed text-muted-foreground transition-colors hover:border-primary/40 hover:bg-primary/5 hover:text-foreground"
                    data-testid="plan-add"
                >
                    <Plus className="size-5" />
                    {t('plans.admin.plans.add')}
                </Link>
            </div>
            <section className="grid gap-3">
                <h2 className="font-semibold">{t('admin.plans.compare')}</h2>
                <ClientDataTable
                    rows={plans}
                    columns={columns}
                    rowId={(p) => p.key}
                    storageKey="admin:plans"
                    initialSort="name"
                    rowTestId="plan-row"
                    onRowClick={(p) => router.push(`/plans/${p.key}`)}
                    rowMenu={(p) => [
                        [
                            {
                                id: 'edit',
                                label: t('plans.admin.plans.edit'),
                                icon: Pencil,
                                run: () => router.push(`/plans/${p.key}`),
                            },
                            {
                                id: 'tenants',
                                label: t('admin.plans.showTenants'),
                                icon: Building2,
                                run: () =>
                                    router.push(`/tenants?plan=${p.key}`),
                            },
                        ],
                    ]}
                    toolbar={
                        <CsvButton
                            rows={plans}
                            columns={columns}
                            name="plans"
                        />
                    }
                    empty={
                        <EmptyState
                            icon={<Gem />}
                            title={t('admin.plans.empty')}
                        />
                    }
                />
            </section>
        </div>
    );
}
