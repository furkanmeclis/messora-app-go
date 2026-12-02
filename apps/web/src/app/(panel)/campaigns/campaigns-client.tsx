'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ClientDataTable } from '@/components/client-data-table';
import { Megaphone } from 'lucide-react';
import { notify } from '@/components/notify';
import { useRealtimeEvents } from '@/components/realtime';
import { Button } from '@/components/ui/button';
import {
    Empty,
    EmptyContent,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from '@/components/ui/empty';
import { useFormatDateTime } from '@/components/display-preferences';
import { useCursorRows } from '@/hooks/use-cursor-rows';
import { useT } from '@/i18n/client';
import { TabNav } from '@/components/tab-nav';
import { CAMPAIGN_STATUS_ICON, STATUS_TONE } from '@/lib/status-icons';
import type { Campaign } from '@/lib/types';
import { loadCampaignsAction } from './actions';
import {
    CAMPAIGN_STATUSES,
    CampaignProgress,
    CampaignStatusBadge,
    formatDuration,
    priorityLabel,
    statusLabel,
    summarize,
} from './campaign-ui';
import { HelpLink } from '@/components/help-link';

export function StatusFilter({ status }: { status: string }) {
    const t = useT();
    const items = ['', ...CAMPAIGN_STATUSES];
    return (
        <TabNav
            label={t('campaigns.list.filterByStatus')}
            items={items.map((s) => ({
                href: s ? `/campaigns?status=${s}` : '/campaigns',
                label: s ? statusLabel(t, s) : t('campaigns.list.all'),
                icon: CAMPAIGN_STATUS_ICON[s || 'all'],
                tone: s ? STATUS_TONE[s] : undefined,
                active: s === status,
            }))}
        />
    );
}

/** Patches a campaign row from a `campaign.updated` event. */
export function applyEvent<
    T extends Pick<Campaign, 'id' | 'status' | 'counts'> &
        Partial<Pick<Campaign, 'eta_seconds'>>,
>(c: T, e: Record<string, unknown>): T {
    if (e.campaign_id !== c.id) return c;
    const next = { ...c };
    if ('eta_seconds' in c || 'eta_seconds' in e) {
        next.eta_seconds =
            typeof e.eta_seconds === 'number' ? e.eta_seconds : null;
    }
    if (typeof e.status === 'string') {
        next.status = e.status as Campaign['status'];
    }
    if (e.counts && typeof e.counts === 'object') {
        next.counts = e.counts as Record<string, number>;
    }
    return next;
}

export function CampaignList({
    initial,
    initialCursor,
    status,
    canCreate,
}: {
    initial: Campaign[];
    initialCursor?: string;
    status: string;
    canCreate: boolean;
}) {
    const t = useT();
    const formatDateTime = useFormatDateTime();
    const router = useRouter();
    const {
        rows: items,
        paging,
        update,
    } = useCursorRows({
        initial,
        initialCursor,
        rowId: (c) => c.id,
        fetchPage: async (cursor) => {
            const r = await loadCampaignsAction(status, cursor);
            return notify(r) ? r.data : null;
        },
    });

    // Live progress without polling: events carry status and counts.
    useRealtimeEvents((channel, e) => {
        if (
            channel !== 'campaign:all' ||
            (e.type !== 'campaign.updated' && e.type !== 'campaign.progress')
        )
            return;
        update((c) => applyEvent(c, e));
    });

    if (items.length === 0) {
        return (
            <Empty className="border py-12">
                <EmptyHeader>
                    <EmptyMedia variant="icon">
                        <Megaphone />
                    </EmptyMedia>
                    <EmptyTitle>
                        {status &&
                        CAMPAIGN_STATUSES.includes(status as Campaign['status'])
                            ? t(
                                  `campaigns.list.emptyByStatus.${status as Campaign['status']}`,
                              )
                            : t('campaigns.list.emptyTitle')}
                    </EmptyTitle>
                    <EmptyDescription>
                        {status
                            ? t('campaigns.list.emptyFilteredHint')
                            : t('campaigns.list.emptyHint')}
                    </EmptyDescription>
                </EmptyHeader>
                <HelpLink article="campaigns" />
                {canCreate && !status && (
                    <EmptyContent>
                        <Button asChild>
                            <Link href="/campaigns/new">
                                {t('campaigns.list.create')}
                            </Link>
                        </Button>
                    </EmptyContent>
                )}
            </Empty>
        );
    }

    const when = (c: Campaign) =>
        c.status === 'scheduled'
            ? c.scheduled_at
            : (c.finished_at ?? c.started_at ?? c.created_at);

    return (
        <ClientDataTable
            rows={items}
            paging={paging}
            rowId={(c) => c.id}
            storageKey="campaigns"
            rowTestId="campaign-row"
            searchText={(c) =>
                `${c.name} ${c.template_name} ${statusLabel(t, c.status)}`
            }
            searchPlaceholder={t('table.search')}
            noMatch={
                <p className="p-8 text-center text-sm text-muted-foreground">
                    {t('table.noMatch')}
                </p>
            }
            columns={[
                {
                    id: 'name',
                    header: t('campaigns.list.name'),
                    hideable: false,
                    sortValue: (c) => c.name,
                    cell: (c) => (
                        <Link
                            href={`/campaigns/${c.id}`}
                            className="font-medium hover:underline"
                        >
                            {c.name}
                        </Link>
                    ),
                },
                {
                    id: 'status',
                    header: t('campaigns.list.status'),
                    sortValue: (c) => statusLabel(t, c.status),
                    cell: (c) => <CampaignStatusBadge status={c.status} />,
                },
                {
                    id: 'progress',
                    header: t('campaigns.list.progress'),
                    className: 'w-64',
                    sortValue: (c) => {
                        const s = summarize(c.counts, c.total_recipients);
                        return s.recipients ? s.done / s.recipients : null;
                    },
                    cell: (c) =>
                        c.status === 'draft' || c.status === 'scheduled' ? (
                            <span className="text-xs text-muted-foreground">
                                {t('campaigns.list.notStarted')}
                            </span>
                        ) : (
                            <CampaignProgress
                                compact
                                counts={c.counts}
                                total={c.total_recipients}
                                label={t('campaigns.list.progressOf', {
                                    name: c.name,
                                })}
                            />
                        ),
                },
                {
                    id: 'priority',
                    header: t('campaigns.list.priority'),
                    sortValue: (c) =>
                        ({ high: 0, normal: 1, low: 2 })[c.priority],
                    cell: (c) => (
                        <span
                            className="text-sm"
                            data-testid="campaign-priority"
                        >
                            {priorityLabel(t, c.priority)}
                        </span>
                    ),
                },
                {
                    id: 'eta',
                    header: t('campaigns.list.eta'),
                    sortValue: (c) => c.eta_seconds ?? null,
                    cell: (c) => (
                        <span className="text-sm whitespace-nowrap text-muted-foreground tabular-nums">
                            {c.eta_seconds != null
                                ? t('campaigns.engine.etaValue', {
                                      value: formatDuration(t, c.eta_seconds),
                                  })
                                : '—'}
                        </span>
                    ),
                },
                {
                    id: 'template',
                    header: t('campaigns.list.template'),
                    sortValue: (c) => c.template_name,
                    cell: (c) => (
                        <span className="font-mono text-xs">
                            {c.template_name}
                            <span className="text-muted-foreground">
                                {' '}
                                ({c.template_language})
                            </span>
                        </span>
                    ),
                },
                {
                    id: 'when',
                    header: t('campaigns.list.when'),
                    sortValue: when,
                    cell: (c) => (
                        <span className="text-sm whitespace-nowrap text-muted-foreground">
                            {c.status === 'scheduled'
                                ? t('campaigns.list.starts', {
                                      date: formatDateTime(c.scheduled_at),
                                  })
                                : c.finished_at
                                  ? t('campaigns.list.finished', {
                                        date: formatDateTime(c.finished_at),
                                    })
                                  : c.started_at
                                    ? t('campaigns.list.started', {
                                          date: formatDateTime(c.started_at),
                                      })
                                    : t('campaigns.list.created', {
                                          date: formatDateTime(c.created_at),
                                      })}
                        </span>
                    ),
                },
            ]}
            rowMenu={(c) => [
                [
                    {
                        id: 'open',
                        label: c.name,
                        icon: Megaphone,
                        run: () => router.push(`/campaigns/${c.id}`),
                    },
                ],
            ]}
            onRowClick={(c) => router.push(`/campaigns/${c.id}`)}
        />
    );
}
