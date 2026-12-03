'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search } from 'lucide-react';
import {
    ClientDataTable,
    type ClientColumn,
} from '@/components/client-data-table';
import { useFormatDateTime } from '@/components/display-preferences';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { useT, useNumbers } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { ToneBadge } from '../ops-ui';

type Group = Schemas['ErrorGroup'];

export function ErrorList({
    rows,
    status,
    source,
    query,
}: {
    rows: Group[];
    status: string;
    source: string;
    query: string;
}) {
    const t = useT();
    const { number } = useNumbers();
    const router = useRouter();
    const fmt = useFormatDateTime();
    const [q, setQ] = useState(query);
    const go = (next: { status?: string; source?: string; q?: string }) => {
        const v = { status, source, q: query, ...next };
        const p = new URLSearchParams();
        for (const [k, x] of Object.entries(v)) if (x) p.set(k, x);
        router.push(`/errors${p.size ? '?' + p : ''}`);
    };
    const columns: ClientColumn<Group>[] = [
        {
            id: 'message',
            header: t('ops.errors.columns.message'),
            cell: (r) => (
                <span className="line-clamp-2 max-w-xl min-w-56 font-mono text-xs break-all">
                    {r.message}
                </span>
            ),
            hideable: false,
        },
        {
            id: 'source',
            header: t('ops.errors.columns.source'),
            cell: (r) => (
                <Badge variant="outline">
                    {t(`ops.errors.source.${r.source}`)}
                </Badge>
            ),
            sortValue: (r) => r.source,
        },
        {
            id: 'route',
            header: t('ops.errors.columns.route'),
            cell: (r) => (
                <span className="font-mono text-xs">{r.route || '—'}</span>
            ),
            sortValue: (r) => r.route,
        },
        {
            id: 'count',
            header: t('ops.errors.columns.count'),
            cell: (r) => number(r.count),
            sortValue: (r) => r.count,
        },
        {
            id: 'last_seen',
            header: t('ops.errors.columns.lastSeen'),
            cell: (r) => (
                <span className="whitespace-nowrap">{fmt(r.last_seen)}</span>
            ),
            sortValue: (r) => r.last_seen,
        },
        {
            id: 'status',
            header: t('ops.errors.columns.status'),
            cell: (r) => (
                <ToneBadge level={r.status}>
                    {t(`ops.errors.status.${r.status}`)}
                </ToneBadge>
            ),
            sortValue: (r) => r.status,
        },
    ];
    return (
        <div data-testid="errors">
            <ClientDataTable
                rows={rows}
                columns={columns}
                rowId={(r) => r.id}
                storageKey="platform-errors"
                initialSort="-last_seen"
                rowTestId="error-row"
                onRowClick={(r) => router.push(`/errors/${r.id}`)}
                empty={
                    <p className="p-6 text-center text-sm text-muted-foreground">
                        {t('ops.errors.empty')}
                    </p>
                }
                toolbar={
                    <form
                        className="flex flex-wrap gap-2"
                        onSubmit={(e) => {
                            e.preventDefault();
                            go({ q: q.trim() });
                        }}
                    >
                        <div className="relative min-w-56">
                            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                            <Input
                                value={q}
                                onChange={(e) => setQ(e.target.value)}
                                placeholder={t('ops.errors.search')}
                                aria-label={t('ops.errors.search')}
                                className="pl-8"
                            />
                        </div>
                        <Select
                            value={status || 'all'}
                            onValueChange={(v) =>
                                go({ status: v === 'all' ? '' : v })
                            }
                        >
                            <SelectTrigger
                                className="w-40"
                                aria-label={t('ops.errors.columns.status')}
                            >
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">
                                    {t('ops.errors.allStatuses')}
                                </SelectItem>
                                {(['open', 'resolved', 'ignored'] as const).map(
                                    (s) => (
                                        <SelectItem key={s} value={s}>
                                            {t(`ops.errors.status.${s}`)}
                                        </SelectItem>
                                    ),
                                )}
                            </SelectContent>
                        </Select>
                        <Select
                            value={source || 'all'}
                            onValueChange={(v) =>
                                go({ source: v === 'all' ? '' : v })
                            }
                        >
                            <SelectTrigger
                                className="w-40"
                                aria-label={t('ops.errors.columns.source')}
                            >
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">
                                    {t('ops.errors.allSources')}
                                </SelectItem>
                                {(['server', 'worker', 'web'] as const).map(
                                    (s) => (
                                        <SelectItem key={s} value={s}>
                                            {t(`ops.errors.source.${s}`)}
                                        </SelectItem>
                                    ),
                                )}
                            </SelectContent>
                        </Select>
                        <Button type="submit" variant="outline">
                            {t('common.search')}
                        </Button>
                    </form>
                }
            />
        </div>
    );
}
