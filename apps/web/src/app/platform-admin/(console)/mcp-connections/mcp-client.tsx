'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Ban, Building2, Plug } from 'lucide-react';
import { useConfirm } from '@/components/confirm';
import { useFormatDateTime } from '@/components/display-preferences';
import { McpClientLogo, mcpClientName } from '@/components/mcp-client-logo';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { revokeMcpConnectionAction } from '../../admin-actions';
import {
    ClearFilters,
    EmptyState,
    SearchBox,
    ServerTable,
    StatusChips,
    type AdminColumn,
} from '../admin-table';

type Row = Schemas['PlatformMCPConnection'];
type Summary = Schemas['PlatformMCPConnectionListResponse']['summary'];

/** Connected AI clients of every workspace, with a disconnect action. */
export function McpConnectionList({
    rows,
    total,
    page,
    pageSize,
    summary,
}: {
    rows: Row[];
    total: number;
    page: number;
    pageSize: number;
    summary: Summary;
}) {
    const t = useT();
    const router = useRouter();
    const ask = useConfirm();
    const fmt = useFormatDateTime();
    const [pending, start] = useTransition();
    const revoke = async (r: Row) => {
        const ok = await ask({
            title: t('mcp.admin.confirmTitle'),
            description: t('mcp.admin.confirmBody'),
            confirmLabel: t('mcp.admin.revoke'),
            destructive: true,
        });
        if (ok)
            start(
                async () => void notify(await revokeMcpConnectionAction(r.id)),
            );
    };
    const columns: AdminColumn<Row>[] = [
        {
            id: 'company',
            header: t('mcp.admin.columns.company'),
            csv: (r) => r.tenant.name,
            cell: (r) => (
                <div className="min-w-0 text-sm">
                    <div className="font-medium">{r.tenant.name}</div>
                    <div className="font-mono text-xs text-muted-foreground">
                        {r.tenant.slug}
                    </div>
                </div>
            ),
        },
        {
            id: 'app',
            header: t('mcp.admin.columns.app'),
            csv: (r) => r.client.name,
            cell: (r) => (
                <div className="flex items-center gap-2">
                    <McpClientLogo brand={r.client.brand} size="sm" />
                    <span className="text-sm font-medium">
                        {mcpClientName(r.client.brand, r.client.name)}
                    </span>
                </div>
            ),
        },
        {
            id: 'member',
            header: t('mcp.admin.columns.member'),
            csv: (r) => r.user.email,
            cell: (r) => (
                <div className="min-w-0 text-sm">
                    <div>{r.user.name}</div>
                    <div className="text-xs text-muted-foreground">
                        {r.user.email}
                    </div>
                </div>
            ),
        },
        {
            id: 'access',
            header: t('mcp.admin.columns.access'),
            csv: (r) => r.scopes.join(' '),
            cell: (r) => (
                <span className="text-xs text-muted-foreground">
                    {r.scopes.length >= 9
                        ? t('mcp.page.all')
                        : r.scopes.join(', ')}
                </span>
            ),
        },
        {
            id: 'calls',
            header: t('mcp.admin.columns.calls'),
            className: 'text-right',
            csv: (r) => r.tool_calls,
            cell: (r) => <span className="tabular-nums">{r.tool_calls}</span>,
        },
        {
            id: 'lastUsed',
            header: t('mcp.admin.columns.lastUsed'),
            csv: (r) => r.last_used_at ?? '',
            cell: (r) => (
                <span className="text-sm whitespace-nowrap text-muted-foreground">
                    {r.last_used_at ? fmt(r.last_used_at) : '—'}
                </span>
            ),
        },
        {
            id: 'connected',
            header: t('mcp.admin.columns.connected'),
            csv: (r) => r.created_at,
            cell: (r) => (
                <span className="text-sm whitespace-nowrap text-muted-foreground">
                    {fmt(r.created_at)}
                </span>
            ),
        },
        {
            id: 'status',
            header: t('mcp.admin.columns.status'),
            csv: (r) => (r.revoked_at ? 'revoked' : 'active'),
            cell: (r) =>
                r.revoked_at ? (
                    <Badge variant="outline">
                        {t('mcp.admin.status.revoked')}
                    </Badge>
                ) : (
                    <Badge
                        variant="outline"
                        className="border-success/40 bg-success/10 text-success"
                    >
                        {t('mcp.admin.status.active')}
                    </Badge>
                ),
        },
    ];
    return (
        <>
            <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                {(
                    [
                        ['active', summary.active],
                        ['tenants', summary.tenants],
                        ['calls', summary.tool_calls],
                    ] as const
                ).map(([k, v]) => (
                    <div
                        key={k}
                        className="rounded-2xl border bg-card p-4 shadow-xs"
                        data-testid={`mcp-stat-${k}`}
                    >
                        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                            {t(`mcp.admin.${k}`)}
                        </p>
                        <p className="mt-1 text-2xl font-semibold tabular-nums">
                            {String(v)}
                        </p>
                    </div>
                ))}
            </div>
            <ServerTable
                rows={rows}
                total={total}
                page={page}
                pageSize={pageSize}
                columns={columns}
                rowId={(r) => r.id}
                storageKey="mcp-connections"
                csvName="mcp-connections"
                rowTestId="mcp-row"
                rowActions={(r) =>
                    r.revoked_at ? null : (
                        <Button
                            size="sm"
                            variant="outline"
                            disabled={pending}
                            onClick={() => void revoke(r)}
                            data-testid="mcp-revoke"
                        >
                            <Ban /> {t('mcp.admin.revoke')}
                        </Button>
                    )
                }
                rowMenu={(r) => [
                    [
                        {
                            id: 'tenant',
                            label: t('mcp.admin.columns.company'),
                            icon: Building2,
                            run: () => router.push(`/tenants/${r.tenant.id}`),
                        },
                    ],
                ]}
                toolbar={
                    <>
                        <SearchBox placeholder={t('mcp.admin.search')} />
                        <StatusChips
                            allLabel={t('mcp.admin.status.all')}
                            chips={[
                                {
                                    value: 'active',
                                    label: t('mcp.admin.status.active'),
                                    tone: 'good',
                                },
                                {
                                    value: 'revoked',
                                    label: t('mcp.admin.status.revoked'),
                                    tone: 'muted',
                                },
                            ]}
                        />
                        <ClearFilters keys={['q', 'status', 'tenant_id']} />
                    </>
                }
                empty={
                    <EmptyState icon={<Plug />} title={t('mcp.admin.empty')} />
                }
            />
        </>
    );
}
