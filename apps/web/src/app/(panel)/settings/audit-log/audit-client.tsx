'use client';

import { useRouter } from 'next/navigation';
import { Filter, X } from 'lucide-react';
import { AuditAction } from '@/components/audit-action';
import { ClientDataTable } from '@/components/client-data-table';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useFormatDateTime } from '@/components/display-preferences';
import { useCursorRows } from '@/hooks/use-cursor-rows';
import { auditAction } from '@/i18n/audit-actions';
import { useLocale, useT } from '@/i18n/client';
import type { AuditLog } from '@/lib/types';
import { loadAuditPage } from '../../actions';

function summarize(changes: Record<string, unknown>): string {
    return Object.entries(changes)
        .map(([k, v]) => {
            if (Array.isArray(v) && v.length === 2)
                return `${k}: ${String(v[0])} → ${String(v[1])}`;
            return `${k}: ${typeof v === 'object' ? JSON.stringify(v) : String(v)}`;
        })
        .join(' · ');
}

export function AuditTable({
    initial,
    initialCursor,
    action,
}: {
    initial: AuditLog[];
    initialCursor?: string;
    action?: string;
}) {
    const t = useT();
    const locale = useLocale();
    const name = (a: string) => auditAction(locale, a) ?? a;
    const formatDateTime = useFormatDateTime();
    const router = useRouter();
    const { rows: entries, paging } = useCursorRows({
        initial,
        initialCursor,
        rowId: (e) => e.id,
        fetchPage: async (cursor) => {
            const r = await loadAuditPage(cursor, action);
            return notify(r)
                ? { items: r.data.entries, next: r.data.next }
                : null;
        },
    });
    const filterBy = (a: string) =>
        router.push(`/settings/audit-log?action=${encodeURIComponent(a)}`);
    const who = (e: AuditLog) =>
        e.actor.name ??
        (e.actor.type === 'system' ? t('audit.system') : t('audit.unknown'));

    return (
        <ClientDataTable
            rows={entries}
            paging={paging}
            rowId={(e) => e.id}
            storageKey="audit"
            initialSort="-when"
            pageSize={50}
            searchText={(e) =>
                `${who(e)} ${e.actor.via_client ?? ''} ${e.ip ?? ''} ${name(e.action)} ${e.action} ${summarize(e.changes)}`
            }
            searchPlaceholder={t('table.search')}
            toolbar={
                action && (
                    <div className="flex items-center gap-2 text-sm">
                        {t('audit.filteredBy')}
                        <Badge variant="secondary">{name(action)}</Badge>
                        <Button
                            size="icon"
                            variant="ghost"
                            aria-label={t('audit.clearFilter')}
                            onClick={() => router.push('/settings/audit-log')}
                        >
                            <X />
                        </Button>
                    </div>
                )
            }
            empty={
                <p className="py-10 text-center text-sm text-muted-foreground">
                    {t('audit.empty')}
                </p>
            }
            noMatch={
                <p className="p-8 text-center text-sm text-muted-foreground">
                    {t('table.noMatch')}
                </p>
            }
            columns={[
                {
                    id: 'when',
                    header: t('audit.columns.when'),
                    sortValue: (e) => e.occurred_at,
                    cell: (e) => (
                        <span className="text-sm whitespace-nowrap text-muted-foreground">
                            {formatDateTime(e.occurred_at)}
                        </span>
                    ),
                },
                {
                    id: 'who',
                    header: t('audit.columns.who'),
                    sortValue: (e) => who(e),
                    cell: (e) => (
                        <div className="text-sm">
                            {who(e)}
                            {e.actor.via === 'mcp' && (
                                <div data-testid="audit-via-mcp">
                                    <Badge
                                        variant="outline"
                                        className="mt-0.5 text-[11px]"
                                    >
                                        {t('mcp.via', {
                                            client: e.actor.via_client ?? 'MCP',
                                        })}
                                    </Badge>
                                </div>
                            )}
                            {e.actor.via === 'assistant' && (
                                <div data-testid="audit-via-assistant">
                                    <Badge
                                        variant="outline"
                                        className="mt-0.5 text-[11px]"
                                    >
                                        {t('assistant.via')}
                                    </Badge>
                                </div>
                            )}
                            {e.ip && (
                                <div className="text-xs text-muted-foreground">
                                    {e.ip}
                                </div>
                            )}
                        </div>
                    ),
                },
                {
                    id: 'action',
                    header: t('audit.columns.action'),
                    hideable: false,
                    sortValue: (e) => name(e.action),
                    cell: (e) => (
                        <button
                            type="button"
                            className="text-left hover:underline"
                            onClick={() => filterBy(e.action)}
                        >
                            <AuditAction code={e.action} />
                        </button>
                    ),
                },
                {
                    id: 'details',
                    header: t('audit.columns.details'),
                    cell: (e) => (
                        <div
                            className="max-w-md truncate text-xs text-muted-foreground"
                            title={summarize(e.changes)}
                        >
                            {summarize(e.changes)}
                        </div>
                    ),
                },
            ]}
            rowMenu={(e) => [
                [
                    {
                        id: 'filter',
                        label: t('audit.filterBy', { action: name(e.action) }),
                        icon: Filter,
                        disabled: e.action === action,
                        run: () => filterBy(e.action),
                    },
                ],
            ]}
        />
    );
}
