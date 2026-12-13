'use client';

import { useTransition } from 'react';
import { Ban, Plug } from 'lucide-react';
import { useConfirm } from '@/components/confirm';
import { useFormatDateTime } from '@/components/display-preferences';
import { McpClientLogo, mcpClientName } from '@/components/mcp-client-logo';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { revokeAdminMcpConnectionAction } from '../../admin-actions';

type Row = Schemas['PlatformAdminMCPConnection'];

/** Every admin's AI clients at the admin gate, with a disconnect action. */
export function AdminMcpConnections({ rows }: { rows: Row[] }) {
    const t = useT();
    const ask = useConfirm();
    const fmt = useFormatDateTime();
    const [pending, start] = useTransition();
    const revoke = async (r: Row) => {
        const ok = await ask({
            title: t('mcp.gate.confirmTitle'),
            description: t('mcp.gate.confirmBody'),
            confirmLabel: t('mcp.gate.revoke'),
            destructive: true,
        });
        if (ok)
            start(
                async () =>
                    void notify(await revokeAdminMcpConnectionAction(r.id)),
            );
    };
    if (rows.length === 0)
        return (
            <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed p-8 text-sm text-muted-foreground">
                <Plug className="size-5" aria-hidden />
                {t('mcp.gate.empty')}
            </div>
        );
    return (
        <div className="overflow-x-auto rounded-2xl border bg-card shadow-xs">
            <table className="w-full text-sm" data-testid="admin-mcp-table">
                <thead className="border-b text-left text-xs text-muted-foreground">
                    <tr>
                        <th className="px-4 py-2 font-medium">
                            {t('mcp.gate.columns.app')}
                        </th>
                        <th className="px-4 py-2 font-medium">
                            {t('mcp.gate.columns.admin')}
                        </th>
                        <th className="px-4 py-2 text-right font-medium">
                            {t('mcp.gate.columns.calls')}
                        </th>
                        <th className="px-4 py-2 font-medium">
                            {t('mcp.gate.columns.lastUsed')}
                        </th>
                        <th className="px-4 py-2 font-medium">
                            {t('mcp.gate.columns.connected')}
                        </th>
                        <th className="px-4 py-2 font-medium">
                            {t('mcp.gate.columns.status')}
                        </th>
                        <th className="px-4 py-2" />
                    </tr>
                </thead>
                <tbody>
                    {rows.map((r) => (
                        <tr
                            key={r.id}
                            className="border-b last:border-0"
                            data-testid="admin-mcp-row"
                        >
                            <td className="px-4 py-3">
                                <div className="flex items-center gap-2">
                                    <McpClientLogo
                                        brand={r.client.brand}
                                        size="sm"
                                    />
                                    <span className="font-medium">
                                        {mcpClientName(
                                            r.client.brand,
                                            r.client.name,
                                        )}
                                    </span>
                                </div>
                            </td>
                            <td className="px-4 py-3">
                                <div>
                                    {r.admin.name}
                                    {r.mine && (
                                        <Badge
                                            variant="secondary"
                                            className="ml-2 text-[11px]"
                                        >
                                            {t('mcp.gate.mine')}
                                        </Badge>
                                    )}
                                </div>
                                <div className="text-xs text-muted-foreground">
                                    {r.admin.email}
                                </div>
                            </td>
                            <td className="px-4 py-3 text-right tabular-nums">
                                {r.tool_calls}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">
                                {r.last_used_at ? fmt(r.last_used_at) : '—'}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">
                                {fmt(r.created_at)}
                            </td>
                            <td className="px-4 py-3">
                                {r.revoked_at ? (
                                    <Badge variant="outline">
                                        {t('mcp.gate.status.revoked')}
                                    </Badge>
                                ) : (
                                    <Badge
                                        variant="outline"
                                        className="border-success/40 bg-success/10 text-success"
                                    >
                                        {t('mcp.gate.status.active')}
                                    </Badge>
                                )}
                            </td>
                            <td className="px-4 py-3 text-right">
                                {!r.revoked_at && (
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        disabled={pending}
                                        onClick={() => void revoke(r)}
                                        data-testid="admin-mcp-revoke"
                                    >
                                        <Ban /> {t('mcp.gate.revoke')}
                                    </Button>
                                )}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
