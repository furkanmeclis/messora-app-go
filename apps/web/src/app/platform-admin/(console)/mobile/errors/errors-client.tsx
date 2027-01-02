'use client';

import { useRouter } from 'next/navigation';
import { Bug } from 'lucide-react';
import {
    ClientDataTable,
    type ClientColumn,
} from '@/components/client-data-table';
import { useFormatDateTime } from '@/components/display-preferences';
import { Badge } from '@/components/ui/badge';
import { useT, useNumbers } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { EmptyState } from '../../admin-table';
import { ToneBadge } from '../../ops-ui';

type Issue = Schemas['MobileErrorIssue'];

/** The mobile issues; the filters live in the page's filter bar. */
export function MobileErrorList({ rows }: { rows: Issue[] }) {
    const t = useT();
    const { number } = useNumbers();
    const router = useRouter();
    const fmt = useFormatDateTime();
    const columns: ClientColumn<Issue>[] = [
        {
            id: 'error',
            header: t('mobileApp.errors.columns.error'),
            cell: (r) => (
                <div className="grid max-w-xl min-w-56 gap-0.5">
                    <span className="line-clamp-2 font-mono text-xs break-all">
                        <span className="font-semibold">
                            {r.reason
                                ? t(`mobileApp.errors.reasons.${r.reason}`)
                                : r.name}
                        </span>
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
                    <EmptyState
                        icon={<Bug />}
                        title={t('mobileApp.errors.empty')}
                    />
                }
            />
        </div>
    );
}
