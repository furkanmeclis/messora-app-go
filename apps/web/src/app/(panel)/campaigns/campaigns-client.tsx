'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ClientDataTable } from '@/components/client-data-table';
import { GitCompareArrows, Megaphone } from 'lucide-react';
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
import { useNumbers, useT } from '@/i18n/client';
import { TabNav } from '@/components/tab-nav';
import type { Campaign } from '@/lib/types';
import { loadCampaignsAction } from './actions';
import {
    CAMPAIGN_STATUSES,
    CampaignProgress,
    CampaignStatusBadge,
    resendsWaiting,
    formatDuration,
    priorityLabel,
    ratio,
    statusLabel,
    summarize,
} from './campaign-ui';
import { HelpLink } from '@/components/help-link';
import { COMPARE_MAX, comparePath, DEFAULT_WINDOW } from '@/lib/compare';
import type { CampaignLabel } from './compare-actions';
import { BulkLabels, LabelChips, LabelFilter } from './labels';
import { ApiCreatedBadge } from './suggested-start';
import { hasLabelFilter, listPath, type ListFilter } from './list-filter';

export function StatusFilter({ filter }: { filter: ListFilter }) {
    const t = useT();
    const items = ['', ...CAMPAIGN_STATUSES];
    return (
        <TabNav
            label={t('campaigns.list.filterByStatus')}
            items={items.map((s) => ({
                href: listPath({ ...filter, status: s }),
                label: s ? statusLabel(t, s) : t('campaigns.list.all'),
                active: s === filter.status,
            }))}
        />
    );
}

/** The label filter above the list. It is outside the list, which starts anew
 * with each filter, so it stays open while choosing. */
export function LabelFilterRow({
    filter,
    labels,
}: {
    filter: ListFilter;
    labels: CampaignLabel[];
}) {
    const router = useRouter();
    const [pending, start] = useTransition();
    const [value, setValue] = useState(filter);
    const [from, setFrom] = useState(filter);
    if (from !== filter) {
        setFrom(filter);
        // A later choice is still on its way to the address.
        if (!pending) setValue(filter);
    }
    if (labels.length === 0) return null;
    return (
        <LabelFilter
            labels={labels}
            value={{ ids: value.labels, match: value.match }}
            onChange={(v) => {
                const next = { ...filter, labels: v.ids, match: v.match };
                setValue(next);
                start(() => router.replace(listPath(next), { scroll: false }));
            }}
        />
    );
}

/** What came of a campaign: people and the share the rates page shows. */
function resultOf(c: Campaign, key: 'delivered' | 'read' | 'replied') {
    const s = summarize(c.counts, c.total_recipients);
    const base = { delivered: s.sent, read: s.delivered, replied: s.delivered };
    return s.sent > 0 ? { n: s[key], rate: ratio(s[key], base[key]) } : null;
}

/** Patches a campaign row from a `campaign.updated` event. */
export function applyEvent<
    T extends Pick<Campaign, 'id' | 'status' | 'counts'> &
        Partial<Pick<Campaign, 'eta_seconds' | 'progress'>>,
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
    if (e.progress && typeof e.progress === 'object') {
        next.progress = e.progress as Campaign['progress'];
    }
    return next;
}

export function CampaignList({
    initial,
    initialCursor,
    filter,
    labels,
    canCreate,
}: {
    initial: Campaign[];
    initialCursor?: string;
    filter: ListFilter;
    labels: CampaignLabel[];
    canCreate: boolean;
}) {
    const { status } = filter;
    const labelled = hasLabelFilter(filter);
    const t = useT();
    const { number, percent } = useNumbers();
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
            const r = await loadCampaignsAction(filter, cursor);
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

    // Under a status tab the table stays, with its search and toolbar.
    const empty = (
        <Empty className="py-12">
            <EmptyHeader>
                <EmptyMedia variant="icon">
                    <Megaphone />
                </EmptyMedia>
                <EmptyTitle>
                    {labelled
                        ? t('compare.labels.noMatch')
                        : status &&
                            CAMPAIGN_STATUSES.includes(
                                status as Campaign['status'],
                            )
                          ? t(
                                `campaigns.list.emptyByStatus.${status as Campaign['status']}`,
                            )
                          : t('campaigns.list.emptyTitle')}
                </EmptyTitle>
                <EmptyDescription>
                    {status || labelled
                        ? t('campaigns.list.emptyFilteredHint')
                        : t('campaigns.list.emptyHint')}
                </EmptyDescription>
            </EmptyHeader>
            <HelpLink article="campaigns" />
            {canCreate && !status && !labelled && (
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
    if (items.length === 0 && !status && !labelled)
        return <div className="rounded-xl border border-dashed">{empty}</div>;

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
                `${c.name} ${c.template_name} ${statusLabel(t, c.status)} ${(c.labels ?? []).map((l) => l.name).join(' ')}`
            }
            searchPlaceholder={t('table.search')}
            empty={empty}
            selectable
            rowLabel={(c) => c.name}
            bulkActions={(ids, clear) => (
                <>
                    {canCreate && (
                        <BulkLabels
                            campaigns={ids}
                            labels={labels}
                            onDone={() => {
                                clear();
                                router.refresh();
                            }}
                        />
                    )}
                    <Button
                        size="sm"
                        variant="outline"
                        disabled={ids.length < 2 || ids.length > COMPARE_MAX}
                        title={
                            ids.length > COMPARE_MAX
                                ? t('compare.tooMany')
                                : ids.length < 2
                                  ? t('compare.oneMore')
                                  : undefined
                        }
                        data-testid="compare-selected"
                        onClick={() =>
                            router.push(
                                comparePath({
                                    kind: 'campaigns',
                                    ids,
                                    within: [],
                                    from: '',
                                    to: '',
                                    window: DEFAULT_WINDOW,
                                }),
                            )
                        }
                    >
                        <GitCompareArrows /> {t('compare.compare')}
                    </Button>
                </>
            )}
            filtered={labelled}
            onClearFilters={() =>
                router.replace(listPath({ status, labels: [], match: 'any' }))
            }
            columns={[
                {
                    id: 'name',
                    header: t('campaigns.list.name'),
                    hideable: false,
                    className: 'min-w-60',
                    sortValue: (c) => c.name,
                    cell: (c) => (
                        <div className="space-y-1">
                            <Link
                                href={`/campaigns/${c.id}`}
                                className="font-medium hover:underline"
                            >
                                {c.name}
                            </Link>
                            <LabelChips labels={c.labels} max={3} />
                            {c.status === 'draft' && (
                                <ApiCreatedBadge campaign={c} />
                            )}
                        </div>
                    ),
                },
                {
                    id: 'status',
                    header: t('campaigns.list.status'),
                    sortValue: (c) => statusLabel(t, c.status),
                    cell: (c) => (
                        <CampaignStatusBadge
                            status={c.status}
                            resendsOnly={resendsWaiting(c)}
                        />
                    ),
                },
                {
                    id: 'progress',
                    header: t('campaigns.list.progress'),
                    className: 'w-64',
                    sortValue: (c) => {
                        const s = summarize(c.counts, c.total_recipients);
                        return s.recipients ? s.percent : null;
                    },
                    cell: (c) =>
                        c.status === 'draft' || c.status === 'scheduled' ? (
                            <span className="text-xs text-muted-foreground">
                                {t('campaigns.list.notStarted')}
                            </span>
                        ) : (
                            <>
                                <CampaignProgress
                                    compact
                                    counts={c.counts}
                                    total={c.total_recipients}
                                    nextRetryAt={c.progress?.next_retry_at}
                                    label={t('campaigns.list.progressOf', {
                                        name: c.name,
                                    })}
                                />
                                {c.eta_seconds != null &&
                                    !resendsWaiting(c) && (
                                        <p className="text-xs text-muted-foreground tabular-nums">
                                            {t('campaigns.engine.eta')}:{' '}
                                            {t('campaigns.engine.etaValue', {
                                                value: formatDuration(
                                                    t,
                                                    c.eta_seconds,
                                                ),
                                            })}
                                        </p>
                                    )}
                            </>
                        ),
                },
                ...(['delivered', 'read', 'replied'] as const).map((key) => ({
                    id: key,
                    header: t(`campaigns.list.${key}`),
                    className: 'text-right',
                    sortValue: (c: Campaign) => resultOf(c, key)?.rate ?? null,
                    cell: (c: Campaign) => {
                        const r = resultOf(c, key);
                        if (!r)
                            return (
                                <span className="text-muted-foreground">—</span>
                            );
                        return (
                            <span
                                className="text-sm whitespace-nowrap tabular-nums"
                                data-testid={`campaign-${key}`}
                            >
                                <span className="font-medium">
                                    {percent(r.rate)}
                                </span>
                                <span className="block text-xs text-muted-foreground">
                                    {number(r.n)}
                                </span>
                            </span>
                        );
                    },
                })),
                {
                    id: 'priority',
                    header: t('campaigns.list.priority'),
                    defaultHidden: true,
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
                    id: 'template',
                    header: t('campaigns.list.template'),
                    defaultHidden: true,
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
