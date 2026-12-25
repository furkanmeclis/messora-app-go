'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { BookOpenText, Pencil, RefreshCw, Trash2 } from 'lucide-react';
import { ClientDataTable } from '@/components/client-data-table';
import { useFormatDateTime } from '@/components/display-preferences';
import { HelpLink } from '@/components/help-link';
import { UsageBar } from '@/components/plan-usage';
import { Card, CardContent } from '@/components/ui/card';
import {
    Empty,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from '@/components/ui/empty';
import { useLocale, useT } from '@/i18n/client';
import { contentText, isRunning, problemText } from '@/lib/knowledge';
import { formatBytes } from '@/lib/plan';
import type { Schemas } from '@/lib/types';
import {
    KIND_ICONS,
    StatusBadge,
    useRefreshWhile,
    useSourceActions,
    type Source,
} from './source-ui';

/** What the sources use of the plan. */
export function Usage({ usage: u }: { usage: Schemas['KnowledgeUsage'] }) {
    const t = useT();
    const locale = useLocale();
    return (
        <Card className="mb-4">
            <CardContent className="grid gap-4 sm:grid-cols-3">
                <UsageBar
                    label={t('knowledge.usage.sources')}
                    used={u.sources.used}
                    limit={u.sources.limit}
                />
                <UsageBar
                    label={t('knowledge.usage.pages')}
                    used={u.pages.used}
                    limit={u.pages.limit}
                />
                <UsageBar
                    label={t('knowledge.usage.text')}
                    used={u.text_bytes.used}
                    limit={u.text_bytes.limit}
                    format={(n) => formatBytes(n, locale)}
                />
            </CardContent>
        </Card>
    );
}

/** The sources; a row opens what was read from it. */
export function SourcesTable({
    sources,
    canManage,
}: {
    sources: Source[];
    canManage: boolean;
}) {
    const t = useT();
    const router = useRouter();
    const formatDateTime = useFormatDateTime();
    const { refresh, remove } = useSourceActions();
    useRefreshWhile(sources.some(isRunning));
    const open = (s: Source) => router.push(`/ai-knowledge/${s.id}`);

    return (
        <ClientDataTable
            rows={sources}
            rowId={(s) => s.id}
            storageKey="ai-knowledge"
            rowTestId="knowledge-source-row"
            searchText={(s) => `${s.name} ${s.url ?? ''} ${s.file_name ?? ''}`}
            searchPlaceholder={t('table.search')}
            onRowClick={open}
            empty={
                <Empty className="py-12">
                    <EmptyHeader>
                        <EmptyMedia variant="icon">
                            <BookOpenText />
                        </EmptyMedia>
                        <EmptyTitle>{t('knowledge.empty')}</EmptyTitle>
                        <EmptyDescription>
                            {t('knowledge.emptyHint')}
                        </EmptyDescription>
                    </EmptyHeader>
                    <HelpLink article="ai-knowledge-base" />
                </Empty>
            }
            columns={[
                {
                    id: 'name',
                    header: t('knowledge.columns.name'),
                    hideable: false,
                    sortValue: (s) => s.name,
                    cell: (s) => {
                        const Icon = KIND_ICONS[s.kind];
                        return (
                            <div className="flex min-w-0 items-center gap-3">
                                <Icon
                                    className="size-4 shrink-0 text-muted-foreground"
                                    aria-label={t(`knowledge.kinds.${s.kind}`)}
                                />
                                <Link
                                    className="max-w-72 truncate font-medium hover:underline"
                                    href={`/ai-knowledge/${s.id}`}
                                >
                                    {s.name}
                                </Link>
                            </div>
                        );
                    },
                },
                {
                    id: 'status',
                    header: t('knowledge.columns.status'),
                    sortValue: (s) => s.status,
                    cell: (s) => (
                        <div className="grid gap-1">
                            <StatusBadge source={s} />
                            {s.problem && !isRunning(s) && (
                                <span className="max-w-80 text-xs whitespace-normal text-muted-foreground">
                                    {problemText(t, s.problem)}
                                </span>
                            )}
                        </div>
                    ),
                },
                {
                    id: 'content',
                    header: t('knowledge.columns.content'),
                    sortValue: (s) => s.documents,
                    cell: (s) => (
                        <div className="max-w-60 truncate text-sm">
                            {contentText(t, s)}
                            {s.kind === 'website' &&
                                s.documents_with_problems > 0 &&
                                !isRunning(s) && (
                                    <span className="block text-xs text-warning">
                                        {t('knowledge.counts.problems', {
                                            count: s.documents_with_problems,
                                        })}
                                    </span>
                                )}
                        </div>
                    ),
                },
                {
                    id: 'lastRead',
                    header: t('knowledge.columns.lastRead'),
                    sortValue: (s) => s.last_read_at,
                    cell: (s) => (
                        <span className="text-sm whitespace-nowrap text-muted-foreground">
                            {s.last_read_at
                                ? formatDateTime(s.last_read_at)
                                : t('knowledge.neverRead')}
                        </span>
                    ),
                },
            ]}
            rowMenu={(s) => [
                [
                    {
                        id: 'open',
                        label: t('knowledge.edit'),
                        icon: Pencil,
                        run: () => open(s),
                    },
                    ...(canManage && s.kind !== 'faq'
                        ? [
                              {
                                  id: 'refresh',
                                  label: t('knowledge.refresh'),
                                  icon: RefreshCw,
                                  disabled: isRunning(s),
                                  run: () => refresh(s),
                              },
                          ]
                        : []),
                ],
                ...(canManage
                    ? [
                          [
                              {
                                  id: 'delete',
                                  label: t('knowledge.delete'),
                                  icon: Trash2,
                                  danger: true,
                                  run: () => void remove(s),
                              },
                          ],
                      ]
                    : []),
            ]}
        />
    );
}
