'use client';

import { useRouter } from 'next/navigation';
import { ListChecks, MessageCircleQuestion } from 'lucide-react';
import { ClientDataTable } from '@/components/client-data-table';
import { useFormatDateTime } from '@/components/display-preferences';
import { Badge } from '@/components/ui/badge';
import {
    Empty,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from '@/components/ui/empty';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';

type Answer = Schemas['QuestionAnswer'];

const COLORS: Record<Answer['status'], string> = {
    pending: 'border-warning/40 bg-warning/10 text-warning',
    published: 'border-success/40 bg-success/10 text-success',
    rejected: 'border-destructive/40 bg-destructive/10 text-destructive',
};

/** What the team answered: who wrote and approved it, and how often the AI
 * used it. */
export function AnswersTable({
    answers,
    canOpen,
}: {
    answers: Answer[];
    /** Whether the member may open the lists the answers are in. */
    canOpen: boolean;
}) {
    const t = useT();
    const router = useRouter();
    const formatDateTime = useFormatDateTime();
    const person = (p: Answer['written_by'], at: string | null) => (
        <span className="block text-sm whitespace-nowrap">
            {p?.name ?? t('knowledge.answers.nobody')}
            {at && (
                <span className="block text-xs text-muted-foreground">
                    {formatDateTime(at)}
                </span>
            )}
        </span>
    );
    return (
        <>
            <p className="mb-3 text-sm text-muted-foreground">
                {t('knowledge.answers.hint')}
            </p>
            <ClientDataTable
                rows={answers}
                rowId={(a) => a.id}
                storageKey="ai-knowledge-answers"
                rowTestId="knowledge-answer-row"
                searchText={(a) => `${a.question} ${a.answer}`}
                searchPlaceholder={t('table.search')}
                empty={
                    <Empty className="py-12">
                        <EmptyHeader>
                            <EmptyMedia variant="icon">
                                <MessageCircleQuestion />
                            </EmptyMedia>
                            <EmptyTitle>
                                {t('knowledge.answers.empty')}
                            </EmptyTitle>
                            <EmptyDescription>
                                {t('knowledge.answers.emptyHint')}
                            </EmptyDescription>
                        </EmptyHeader>
                    </Empty>
                }
                columns={[
                    {
                        id: 'question',
                        header: t('knowledge.columns.question'),
                        hideable: false,
                        cell: (a) => (
                            <span className="block min-w-56 break-words whitespace-normal">
                                <span className="font-medium">
                                    {a.question}
                                </span>
                                <span className="line-clamp-2 text-sm text-muted-foreground">
                                    {a.answer}
                                </span>
                                {a.status === 'rejected' && a.reason && (
                                    <span className="block text-sm text-destructive">
                                        {t(
                                            'knowledge.answering.rejectedBecause',
                                            { reason: a.reason },
                                        )}
                                    </span>
                                )}
                            </span>
                        ),
                    },
                    {
                        id: 'status',
                        header: t('knowledge.answers.status'),
                        sortValue: (a) => a.status,
                        cell: (a) => (
                            <Badge
                                variant="outline"
                                className={COLORS[a.status]}
                            >
                                {t(`knowledge.answers.statuses.${a.status}`)}
                            </Badge>
                        ),
                    },
                    {
                        id: 'used',
                        header: t('knowledge.answers.used'),
                        sortValue: (a) => a.used,
                        cell: (a) =>
                            a.status === 'published' ? (
                                <span className="whitespace-nowrap">
                                    {t('knowledge.answers.usedIn', {
                                        count: a.used,
                                    })}
                                </span>
                            ) : null,
                    },
                    {
                        id: 'writer',
                        header: t('knowledge.answers.writer'),
                        sortValue: (a) => a.written_at,
                        cell: (a) => person(a.written_by, a.written_at),
                    },
                    {
                        id: 'approver',
                        header: t('knowledge.answers.approver'),
                        sortValue: (a) => a.decided_at,
                        cell: (a) =>
                            a.status === 'published'
                                ? person(a.decided_by, a.decided_at)
                                : null,
                    },
                    {
                        id: 'source',
                        header: t('knowledge.answers.source'),
                        cell: (a) => (
                            <span className="block min-w-32 text-sm whitespace-normal">
                                {[
                                    t(`knowledge.answers.via.${a.via}`),
                                    a.source?.name,
                                ]
                                    .filter(Boolean)
                                    .join(' · ')}
                                {a.asked > 0 && (
                                    <span className="block text-xs text-muted-foreground">
                                        {t('knowledge.answers.asked', {
                                            count: a.asked,
                                        })}
                                    </span>
                                )}
                            </span>
                        ),
                    },
                ]}
                rowMenu={
                    canOpen
                        ? (a) =>
                              a.source
                                  ? [
                                        [
                                            {
                                                id: 'list',
                                                label: t(
                                                    'knowledge.answers.openList',
                                                ),
                                                icon: ListChecks,
                                                run: () =>
                                                    router.push(
                                                        `/ai-knowledge/${a.source!.id}`,
                                                    ),
                                            },
                                        ],
                                    ]
                                  : []
                        : undefined
                }
            />
        </>
    );
}
