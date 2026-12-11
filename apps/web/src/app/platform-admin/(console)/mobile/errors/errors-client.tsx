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
import { ToneBadge } from '../../ops-ui';

type Issue = Schemas['MobileErrorIssue'];
type Filters = {
    status: string;
    platform: string;
    kind: string;
    version: string;
    q: string;
};

const STATUSES = ['open', 'resolved', 'ignored'] as const;
const PLATFORMS = ['ios', 'android'] as const;
const KINDS = ['js_error', 'js_fatal', 'native_crash', 'anr'] as const;

export function MobileErrorList({
    rows,
    filters,
}: {
    rows: Issue[];
    filters: Filters;
}) {
    const t = useT();
    const { number } = useNumbers();
    const router = useRouter();
    const fmt = useFormatDateTime();
    const [q, setQ] = useState(filters.q);
    const [version, setVersion] = useState(filters.version);
    const go = (next: Partial<Filters>) => {
        const v = { ...filters, ...next };
        const p = new URLSearchParams();
        for (const [k, x] of Object.entries(v)) if (x) p.set(k, x);
        router.push(`/mobile/errors${p.size ? '?' + p : ''}`);
    };
    const columns: ClientColumn<Issue>[] = [
        {
            id: 'error',
            header: t('mobileApp.errors.columns.error'),
            cell: (r) => (
                <div className="grid max-w-xl min-w-56 gap-0.5">
                    <span className="line-clamp-2 font-mono text-xs break-all">
                        <span className="font-semibold">{r.name}</span>
                        {r.message ? ': ' + r.message : ''}
                    </span>
                    {r.culprit && (
                        <span className="truncate font-mono text-xs text-muted-foreground">
                            {r.culprit}
                        </span>
                    )}
                </div>
            ),
            hideable: false,
        },
        {
            id: 'kind',
            header: t('mobileApp.errors.columns.kind'),
            cell: (r) => (
                <Badge variant="outline">
                    {t(`mobileApp.errors.kinds.${r.kind}`)}
                </Badge>
            ),
            sortValue: (r) => r.kind,
        },
        {
            id: 'platforms',
            header: t('mobileApp.errors.columns.platforms'),
            cell: (r) =>
                r.platforms.map((p) => t(`mobileApp.platform.${p}`)).join(', '),
            sortValue: (r) => r.platforms.join(','),
        },
        {
            id: 'versions',
            header: t('mobileApp.errors.columns.versions'),
            cell: (r) => (
                <span className="font-mono text-xs whitespace-nowrap">
                    {r.first_version === r.last_version
                        ? r.last_version
                        : `${r.first_version} – ${r.last_version}`}
                </span>
            ),
            sortValue: (r) => r.last_version,
        },
        {
            id: 'count',
            header: t('mobileApp.errors.columns.count'),
            cell: (r) => number(r.count),
            sortValue: (r) => r.count,
        },
        {
            id: 'installs',
            header: t('mobileApp.errors.columns.installs'),
            cell: (r) => number(r.installs),
            sortValue: (r) => r.installs,
        },
        {
            id: 'last_seen',
            header: t('mobileApp.errors.columns.lastSeen'),
            cell: (r) => (
                <span className="whitespace-nowrap">{fmt(r.last_seen)}</span>
            ),
            sortValue: (r) => r.last_seen,
        },
        {
            id: 'status',
            header: t('mobileApp.errors.columns.status'),
            cell: (r) => (
                <ToneBadge level={r.status}>
                    {t(`ops.errors.status.${r.status}`)}
                </ToneBadge>
            ),
            sortValue: (r) => r.status,
        },
    ];
    const filterSelect = <S extends string>(
        key: 'status' | 'platform' | 'kind',
        label: string,
        all: string,
        options: readonly S[],
        text: (v: S) => string,
    ) => (
        <Select
            value={filters[key] || 'all'}
            onValueChange={(v) => go({ [key]: v === 'all' ? '' : v })}
        >
            <SelectTrigger className="w-40" aria-label={label}>
                <SelectValue />
            </SelectTrigger>
            <SelectContent>
                <SelectItem value="all">{all}</SelectItem>
                {options.map((s) => (
                    <SelectItem key={s} value={s}>
                        {text(s)}
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    );
    return (
        <div data-testid="mobile-errors">
            <ClientDataTable
                rows={rows}
                columns={columns}
                rowId={(r) => r.id}
                storageKey="platform-mobile-errors"
                initialSort="-last_seen"
                rowTestId="mobile-error-row"
                onRowClick={(r) => router.push(`/mobile/errors/${r.id}`)}
                empty={
                    <p className="p-6 text-center text-sm text-muted-foreground">
                        {t('mobileApp.errors.empty')}
                    </p>
                }
                toolbar={
                    <form
                        className="flex flex-wrap gap-2"
                        onSubmit={(e) => {
                            e.preventDefault();
                            go({ q: q.trim(), version: version.trim() });
                        }}
                    >
                        <div className="relative min-w-56">
                            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                            <Input
                                value={q}
                                onChange={(e) => setQ(e.target.value)}
                                placeholder={t('mobileApp.errors.search')}
                                aria-label={t('mobileApp.errors.search')}
                                className="pl-8"
                            />
                        </div>
                        <Input
                            value={version}
                            onChange={(e) => setVersion(e.target.value)}
                            placeholder={t('mobileApp.errors.version')}
                            aria-label={t('mobileApp.errors.version')}
                            className="w-32"
                        />
                        {filterSelect(
                            'status',
                            t('mobileApp.errors.columns.status'),
                            t('ops.errors.allStatuses'),
                            STATUSES,
                            (s) => t(`ops.errors.status.${s}`),
                        )}
                        {filterSelect(
                            'platform',
                            t('mobileApp.errors.columns.platforms'),
                            t('mobileApp.errors.allPlatforms'),
                            PLATFORMS,
                            (s) => t(`mobileApp.platform.${s}`),
                        )}
                        {filterSelect(
                            'kind',
                            t('mobileApp.errors.columns.kind'),
                            t('mobileApp.errors.allKinds'),
                            KINDS,
                            (s) => t(`mobileApp.errors.kinds.${s}`),
                        )}
                        <Button type="submit" variant="outline">
                            {t('common.search')}
                        </Button>
                    </form>
                }
            />
        </div>
    );
}
