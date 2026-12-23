'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Eye, Puzzle } from 'lucide-react';
import { useMoney } from '@/components/billing';
import { ClientDataTable } from '@/components/client-data-table';
import { ExtensionIcon } from '@/components/extension-icon';
import { Badge } from '@/components/ui/badge';
import { useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import type { Schemas } from '@/lib/types';
import { CsvButton, EmptyState, type AdminClientColumn } from '../admin-table';

type Ext = Schemas['PlatformExtension'];

/** Every published extension; a row opens its page. */
export function ExtensionsAdmin({ extensions }: { extensions: Ext[] }) {
    const t = useT();
    const money = useMoney();
    const usd = (cents: number | null | undefined) =>
        money(((cents ?? 0) / 100).toFixed(2), 'USD');
    const router = useRouter();
    const open = (e: Ext) => router.push(`/extensions/${e.key}`);
    const columns: AdminClientColumn<Ext>[] = [
        {
            id: 'name',
            header: t('market.admin.columns.name'),
            hideable: false,
            sortValue: (e) => e.name,
            csv: (e) => e.key,
            cell: (e) => (
                <div className="flex min-w-0 items-center gap-3">
                    <ExtensionIcon svg={e.icon_svg} className="size-8" />
                    <div className="min-w-0">
                        <Link
                            href={`/extensions/${e.key}`}
                            className="font-medium hover:underline"
                        >
                            {e.name}
                        </Link>
                        <code className="block truncate text-xs text-muted-foreground">
                            {e.key}
                        </code>
                    </div>
                </div>
            ),
        },
        {
            id: 'kind',
            header: t('market.admin.columns.kind'),
            sortValue: (e) => e.kind,
            csv: (e) => e.kind,
            cell: (e) => (
                <Badge variant="outline">
                    {t(`market.kinds.${e.kind}` as MessageKey)}
                </Badge>
            ),
        },
        {
            id: 'runtime',
            header: t('market.admin.columns.runtime'),
            csv: (e) => e.runtime,
            cell: (e) => t(`market.admin.runtime.${e.runtime}` as MessageKey),
        },
        {
            id: 'live',
            header: t('market.admin.columns.live'),
            csv: (e) => e.versions.find((v) => v.state === 'live')?.version,
            cell: (e) =>
                e.versions.find((v) => v.state === 'live')?.version ?? (
                    <span className="text-muted-foreground">—</span>
                ),
        },
        {
            id: 'rollout',
            header: t('market.admin.rollout'),
            csv: (e) => e.rollout,
            cell: (e) => (
                <span className="text-sm whitespace-nowrap">
                    {e.rollout === 'all'
                        ? t('market.admin.rolloutAll')
                        : t('market.admin.workspacesCount', {
                              count: e.workspaces.length,
                          })}
                    {e.featured && (
                        <Badge variant="secondary" className="ml-2">
                            {t('market.admin.featured')}
                        </Badge>
                    )}
                </span>
            ),
        },
        {
            id: 'price',
            header: t('market.admin.price.column'),
            csv: (e) => e.pricing.model,
            cell: (e) => (
                <span className="text-sm whitespace-nowrap">
                    {e.pricing.model === 'subscription'
                        ? t('market.admin.price.perMonth', {
                              amount: usd(e.pricing.price_month_cents),
                          })
                        : e.pricing.model === 'one_time'
                          ? t('market.admin.price.onceAmount', {
                                amount: usd(e.pricing.price_once_cents),
                            })
                          : t('market.admin.price.free')}
                </span>
            ),
        },
        {
            id: 'installs',
            header: t('market.admin.installs'),
            className: 'text-right',
            sortValue: (e) => e.installs,
            csv: (e) => e.installs,
            cell: (e) => <span className="tabular-nums">{e.installs}</span>,
        },
    ];
    return (
        <div data-testid="admin-extensions">
            <ClientDataTable
                rows={extensions}
                columns={columns}
                rowId={(e) => e.key}
                storageKey="admin:extensions"
                initialSort="name"
                rowTestId="admin-extension-row"
                searchText={(e) => `${e.name} ${e.key}`}
                searchPlaceholder={t('market.admin.search')}
                onRowClick={open}
                rowMenu={(e) => [
                    [
                        {
                            id: 'open',
                            label: t('admin.table.details'),
                            icon: Eye,
                            run: () => open(e),
                        },
                    ],
                ]}
                toolbar={
                    <CsvButton
                        rows={extensions}
                        columns={columns}
                        name="extensions"
                    />
                }
                empty={
                    <EmptyState
                        icon={<Puzzle />}
                        title={t('market.admin.empty')}
                    />
                }
                noMatch={<EmptyState title={t('table.noMatch')} />}
            />
        </div>
    );
}
