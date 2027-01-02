'use client';

import { useState, useTransition } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
    Layers,
    MessageCircleQuestion,
    MessagesSquare,
    Plus,
    RotateCcw,
    Undo2,
    X,
} from 'lucide-react';
import { toast } from 'sonner';
import { ClientDataTable } from '@/components/client-data-table';
import { useFormatDateTime } from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import {
    Empty,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from '@/components/ui/empty';
import { Segmented } from '@/components/ui/segmented';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { useT } from '@/i18n/client';
import { SHOWN, type Shown } from '@/lib/knowledge';
import type { Schemas } from '@/lib/types';
import {
    closeQuestionAction,
    keepApartAction,
    mergeQuestionsAction,
    questionAction,
    reopenQuestionAction,
    splitQuestionAction,
    withdrawAnswerAction,
} from './actions';
import { AnswerDialog } from './answer-dialog';
import type { Source } from './source-ui';

type Question = Schemas['UnansweredQuestion'];
type Suggestion = Schemas['QuestionSuggestion'];

const ALL = 'all';

/** What customers asked and the AI could not answer. */
export function QuestionsTable({
    show,
    answering,
    questions,
    suggestions,
    lists,
    canManage,
    me,
}: {
    show: Shown;
    /** The question the address opens (?answer=). */
    answering: Question | null;
    questions: Question[];
    /** Pairs that may ask the same. */
    suggestions: Suggestion[];
    /** The lists of questions an answer can go into. */
    lists: Source[];
    canManage: boolean;
    /** The member's id: one's own waiting answer can be changed. */
    me: string;
}) {
    const t = useT();
    const router = useRouter();
    const path = usePathname();
    const formatDateTime = useFormatDateTime();
    const [wordings, setWordings] = useState<
        Schemas['UnansweredQuestionDetail'] | null
    >(null);
    const [profile, setProfile] = useState(ALL);
    const [pending, start] = useTransition();
    const act = (fn: () => ReturnType<typeof closeQuestionAction>) =>
        start(async () => {
            if (notify(await fn())) router.refresh();
        });
    const waits = (q: Question) => q.answer?.status === 'pending';
    const mine = (q: Question) => waits(q) && q.answer?.written_by?.id === me;
    const answerable = (q: Question) =>
        !q.closed && (!waits(q) || canManage || mine(q));
    const [open, setOpen] = useState<Question | null>(
        answering && answerable(answering) ? answering : null,
    );
    const close = () => {
        setOpen(null);
        if (answering)
            router.replace(`${path}?tab=questions`, { scroll: false });
    };
    const profiles = [
        ...new Map(
            questions.flatMap((q) => q.profiles).map((p) => [p.id, p]),
        ).values(),
    ];
    return (
        <>
            <p className="mb-3 text-sm text-muted-foreground">
                {t('knowledge.unanswered.hint')}
            </p>
            {suggestions.length > 0 && <Similar suggestions={suggestions} />}
            <ClientDataTable
                rows={
                    profile === ALL
                        ? questions
                        : questions.filter((q) =>
                              q.profiles.some((p) => p.id === profile),
                          )
                }
                rowId={(q) => q.id}
                storageKey="ai-knowledge-questions"
                rowTestId="knowledge-question-row"
                searchText={(q) => q.question}
                searchPlaceholder={t('table.search')}
                filtered={profile !== ALL}
                onClearFilters={() => setProfile(ALL)}
                toolbar={
                    <>
                        <Segmented
                            aria-label={t('knowledge.unanswered.showLabel')}
                            value={show}
                            onValueChange={(x) =>
                                router.push(
                                    `${path}?tab=questions${x === 'open' ? '' : `&show=${x}`}`,
                                )
                            }
                            options={SHOWN.map((x) => ({
                                value: x,
                                label: t(`knowledge.unanswered.show.${x}`),
                                testId: `questions-${x}`,
                            }))}
                        />
                        {profiles.length > 1 && (
                            <Select value={profile} onValueChange={setProfile}>
                                <SelectTrigger
                                    aria-label={t(
                                        'knowledge.unanswered.profile',
                                    )}
                                >
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value={ALL}>
                                        {t('knowledge.unanswered.allProfiles')}
                                    </SelectItem>
                                    {profiles.map((p) => (
                                        <SelectItem key={p.id} value={p.id}>
                                            {p.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        )}
                    </>
                }
                empty={
                    <Empty className="py-12">
                        <EmptyHeader>
                            <EmptyMedia variant="icon">
                                <MessageCircleQuestion />
                            </EmptyMedia>
                            <EmptyTitle>
                                {t(
                                    show === 'waiting'
                                        ? 'knowledge.unanswered.emptyWaiting'
                                        : show === 'closed'
                                          ? 'knowledge.unanswered.emptyClosed'
                                          : 'knowledge.unanswered.empty',
                                )}
                            </EmptyTitle>
                            {show === 'open' && (
                                <EmptyDescription>
                                    {t('knowledge.unanswered.emptyHint')}
                                </EmptyDescription>
                            )}
                        </EmptyHeader>
                    </Empty>
                }
                columns={[
                    {
                        id: 'question',
                        header: t('knowledge.columns.question'),
                        hideable: false,
                        cell: (q) => (
                            <span className="block min-w-48 break-words whitespace-normal">
                                <span className="font-medium">
                                    {q.question}
                                </span>
                                <span className="mt-1 flex flex-wrap gap-1 empty:hidden">
                                    {q.wordings > 1 && (
                                        <Badge variant="secondary">
                                            {t(
                                                'knowledge.unanswered.wordings',
                                                {
                                                    count: q.wordings,
                                                },
                                            )}
                                        </Badge>
                                    )}
                                    {q.answer && (
                                        <Badge variant="outline">
                                            {t(
                                                waits(q)
                                                    ? 'knowledge.unanswered.waits'
                                                    : 'knowledge.unanswered.refused',
                                            )}
                                        </Badge>
                                    )}
                                </span>
                            </span>
                        ),
                    },
                    {
                        id: 'asked',
                        header: t('knowledge.unanswered.asked'),
                        sortValue: (q) => q.asked,
                        cell: (q) => (
                            <span className="whitespace-nowrap">
                                {t('knowledge.unanswered.times', {
                                    count: q.asked,
                                })}
                            </span>
                        ),
                    },
                    {
                        id: 'last',
                        header: t('knowledge.unanswered.last'),
                        sortValue: (q) => q.last_asked_at,
                        cell: (q) => (
                            <span className="text-sm whitespace-nowrap text-muted-foreground">
                                {formatDateTime(q.last_asked_at)}
                            </span>
                        ),
                    },
                    {
                        id: 'profile',
                        header: t('knowledge.unanswered.profile'),
                        cell: (q) => (
                            <span className="text-sm">
                                {q.profiles.map((p) => p.name).join(', ')}
                            </span>
                        ),
                    },
                ]}
                rowActions={(q) =>
                    q.closed ? (
                        canManage && (
                            <Button
                                size="sm"
                                variant="outline"
                                disabled={pending}
                                onClick={() =>
                                    act(() => reopenQuestionAction(q.id))
                                }
                            >
                                <RotateCcw /> {t('knowledge.unanswered.reopen')}
                            </Button>
                        )
                    ) : answerable(q) ? (
                        <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setOpen(q)}
                        >
                            {waits(q) ? (
                                t('knowledge.unanswered.review')
                            ) : (
                                <>
                                    <Plus /> {t('knowledge.unanswered.answer')}
                                </>
                            )}
                        </Button>
                    ) : null
                }
                rowMenu={(q) => [
                    [
                        {
                            id: 'conversation',
                            label: t('knowledge.unanswered.conversation'),
                            icon: MessagesSquare,
                            run: () =>
                                router.push(
                                    `/inbox?status=all&c=${q.conversation_id}`,
                                ),
                        },
                        ...(q.wordings > 1
                            ? [
                                  {
                                      id: 'wordings',
                                      label: t(
                                          'knowledge.unanswered.showWordings',
                                      ),
                                      icon: Layers,
                                      run: () =>
                                          start(async () => {
                                              const r = await questionAction(
                                                  q.id,
                                              );
                                              if (notify(r))
                                                  setWordings(r.data);
                                          }),
                                  },
                              ]
                            : []),
                        ...(mine(q)
                            ? [
                                  {
                                      id: 'withdraw',
                                      label: t('knowledge.answering.withdraw'),
                                      icon: Undo2,
                                      disabled: pending,
                                      run: () =>
                                          act(() =>
                                              withdrawAnswerAction(
                                                  q.answer!.id,
                                              ),
                                          ),
                                  },
                              ]
                            : []),
                        ...(canManage && !q.closed && !waits(q)
                            ? [
                                  {
                                      id: 'close',
                                      label: t('knowledge.unanswered.close'),
                                      icon: X,
                                      disabled: pending,
                                      run: () =>
                                          act(() => closeQuestionAction(q.id)),
                                  },
                              ]
                            : []),
                    ],
                ]}
            />
            {open && (
                <AnswerDialog
                    question={open}
                    lists={lists}
                    canManage={canManage}
                    onClose={close}
                />
            )}
            {wordings && (
                <WordingsDialog
                    detail={wordings}
                    canManage={canManage}
                    onClose={() => setWordings(null)}
                />
            )}
        </>
    );
}

/** Pairs of questions that may ask the same, side by side: a person joins
 * them, and can undo it. */
function Similar({ suggestions }: { suggestions: Suggestion[] }) {
    const t = useT();
    const router = useRouter();
    const [pending, start] = useTransition();
    const join = (s: Suggestion) =>
        start(async () => {
            const r = await mergeQuestionsAction(s.first.id, s.second.id);
            if (!notify(r)) return;
            const { question, moved_wording_ids: moved } = r.data;
            toast.success(t('knowledge.unanswered.joined'), {
                duration: 10_000,
                action: {
                    label: t('knowledge.unanswered.undo'),
                    onClick: () =>
                        start(async () => {
                            notify(
                                await splitQuestionAction(
                                    question.id,
                                    moved,
                                    true,
                                ),
                            );
                            router.refresh();
                        }),
                },
            });
            router.refresh();
        });
    const apart = (s: Suggestion) =>
        start(async () => {
            if (notify(await keepApartAction(s.first.id, s.second.id)))
                router.refresh();
        });
    return (
        <section
            aria-labelledby="similar-questions"
            className="mb-4 rounded-xl border bg-card p-4"
        >
            <h2 id="similar-questions" className="font-medium">
                {t('knowledge.unanswered.similar')}
            </h2>
            <p className="text-sm text-muted-foreground">
                {t('knowledge.unanswered.similarHint')}
            </p>
            <ul className="mt-3 grid gap-3">
                {suggestions.slice(0, 3).map((s) => (
                    <li
                        key={`${s.first.id}:${s.second.id}`}
                        data-testid="similar-questions"
                        className="grid items-center gap-3 border-t pt-3 lg:grid-cols-[1fr_1fr_auto]"
                    >
                        {(
                            [
                                [s.first, s.only_first],
                                [s.second, s.only_second],
                            ] as const
                        ).map(([q, only]) => (
                            <div
                                key={q.id}
                                className="self-stretch rounded-lg bg-muted/50 p-3 text-sm"
                            >
                                <p className="font-medium break-words">
                                    {q.question}
                                </p>
                                <p className="text-muted-foreground">
                                    {t('knowledge.unanswered.times', {
                                        count: q.asked,
                                    })}
                                </p>
                                {only.length > 0 && (
                                    <p className="text-muted-foreground">
                                        {t('knowledge.unanswered.differs', {
                                            words: only.join(', '),
                                        })}
                                    </p>
                                )}
                            </div>
                        ))}
                        <div className="flex flex-wrap gap-2 lg:flex-col">
                            <Button
                                size="sm"
                                disabled={pending}
                                onClick={() => join(s)}
                            >
                                {t('knowledge.unanswered.join')}
                            </Button>
                            <Button
                                size="sm"
                                variant="outline"
                                disabled={pending}
                                onClick={() => apart(s)}
                            >
                                {t('knowledge.unanswered.different')}
                            </Button>
                        </div>
                    </li>
                ))}
            </ul>
        </section>
    );
}

/** The wordings of a joined question; each can be taken out again. */
function WordingsDialog({
    detail,
    canManage,
    onClose,
}: {
    detail: Schemas['UnansweredQuestionDetail'];
    canManage: boolean;
    onClose: () => void;
}) {
    const t = useT();
    const router = useRouter();
    const [pending, start] = useTransition();
    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle>{detail.question.question}</DialogTitle>
                    <DialogDescription>
                        {t('knowledge.unanswered.wordingsHint')}
                    </DialogDescription>
                </DialogHeader>
                <ul className="divide-y">
                    {detail.wordings.map((w) => (
                        <li
                            key={w.id}
                            className="flex items-center justify-between gap-3 py-2 text-sm"
                        >
                            <span className="min-w-0 break-words">
                                {w.question}
                                <span className="block text-muted-foreground">
                                    {t('knowledge.unanswered.times', {
                                        count: w.asked,
                                    })}
                                </span>
                            </span>
                            {canManage && (
                                <Button
                                    size="sm"
                                    variant="outline"
                                    disabled={pending}
                                    onClick={() =>
                                        start(async () => {
                                            if (
                                                !notify(
                                                    await splitQuestionAction(
                                                        detail.question.id,
                                                        [w.id],
                                                        false,
                                                    ),
                                                )
                                            )
                                                return;
                                            onClose();
                                            router.refresh();
                                        })
                                    }
                                >
                                    {t('knowledge.unanswered.takeOut')}
                                </Button>
                            )}
                        </li>
                    ))}
                </ul>
            </DialogContent>
        </Dialog>
    );
}
