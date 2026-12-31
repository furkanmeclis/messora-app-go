'use client';

import { useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { notify } from '@/components/notify';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { StatusDot } from '@/app/(panel)/my-status';
import { useT } from '@/i18n/client';
import { roleLabel } from '@/i18n/roles';
import {
    colleagueDetail,
    type Colleague,
    type ColleagueQuestion,
} from '@/lib/colleague-questions';
import { colleagueQuestionAction, colleaguesAction } from './actions';
import {
    keepDraft,
    reloadColleagueQuestions,
    useColleagueQuestions,
} from './store';

/** A colleague's question to the member: answered in their own words. */
export function QuestionForMe({ q }: { q: ColleagueQuestion }) {
    const t = useT();
    const { drafts } = useColleagueQuestions();
    const [busy, setBusy] = useState(false);
    const [others, setOthers] = useState<Colleague[] | null>(null);
    const text = drafts[q.id] ?? '';

    const act = async (
        what: 'answer' | 'unknown',
        body: Record<string, unknown>,
    ) => {
        setBusy(true);
        const r = await colleagueQuestionAction(q.id, what, body);
        setBusy(false);
        if (notify(r))
            toast.success(t('colleagueQuestions.sent', { name: q.asker.name }));
        // Answered, withdrawn or over: the list says it.
        await reloadColleagueQuestions();
    };
    const list = async () => {
        if (others) return;
        const r = await colleaguesAction();
        if (notify(r)) setOthers(r.data.filter((c) => c.id !== q.asker.id));
    };
    return (
        <article
            className="space-y-2.5 rounded-xl border bg-background p-3"
            data-testid="colleague-question"
        >
            <div className="space-y-1">
                <p className="text-xs text-muted-foreground">
                    {t('colleagueQuestions.asks', { name: q.asker.name })}
                </p>
                <p className="text-sm font-medium break-words whitespace-pre-wrap">
                    {q.question}
                </p>
                <About q={q} />
            </div>
            <Textarea
                rows={2}
                maxLength={4000}
                value={text}
                aria-label={t('colleagueQuestions.answer')}
                placeholder={t('colleagueQuestions.answer')}
                onChange={(e) => keepDraft(q.id, e.target.value)}
                data-testid="colleague-question-answer"
            />
            <div className="flex flex-wrap gap-2">
                <Button
                    size="sm"
                    disabled={busy || text.trim() === ''}
                    onClick={() => void act('answer', { text })}
                    data-testid="colleague-question-send"
                >
                    {t('colleagueQuestions.send')}
                </Button>
                <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => void act('unknown', {})}
                >
                    {t('colleagueQuestions.dontKnow')}
                </Button>
                <DropdownMenu onOpenChange={(open) => open && void list()}>
                    <DropdownMenuTrigger asChild>
                        <Button size="sm" variant="ghost" disabled={busy}>
                            {t('colleagueQuestions.suggest')}
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent
                        align="end"
                        className="max-h-72 w-64 overflow-y-auto"
                    >
                        {!others && (
                            <div className="flex justify-center p-3">
                                <Spinner className="size-4" />
                            </div>
                        )}
                        {others?.length === 0 && (
                            <p className="p-2 text-sm text-muted-foreground">
                                {t('colleagueQuestions.nobody')}
                            </p>
                        )}
                        {others?.map((c) => (
                            <DropdownMenuItem
                                key={c.id}
                                onSelect={() =>
                                    void act('unknown', { suggested_id: c.id })
                                }
                            >
                                <StatusDot status={c.status} />
                                <span className="grid min-w-0">
                                    <span className="truncate">{c.name}</span>
                                    <span className="truncate text-xs text-muted-foreground">
                                        {colleagueDetail(
                                            c,
                                            roleLabel(t, {
                                                key: c.role,
                                                name: c.role_name,
                                            }),
                                        )}
                                    </span>
                                </span>
                            </DropdownMenuItem>
                        ))}
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>
            <p className="text-xs text-muted-foreground">
                {t('colleagueQuestions.private', { name: q.asker.name })}
            </p>
        </article>
    );
}

/** The customer, for those who may see them. */
function About({ q }: { q: ColleagueQuestion }) {
    const t = useT();
    if (q.customer)
        return (
            <p className="text-xs">
                <Link
                    className="underline underline-offset-2"
                    href={`/inbox?status=all&c=${q.customer.conversation_id}`}
                >
                    {t('colleagueQuestions.about', { name: q.customer.name })}
                </Link>
            </p>
        );
    if (q.customer_hidden)
        return (
            <p className="text-xs text-muted-foreground">
                {t('colleagueQuestions.hidden')}
            </p>
        );
    return null;
}

/** The member's own question in the chat, and how it ended. */
export function MyQuestion({
    q,
    reload,
}: {
    q: ColleagueQuestion;
    reload: () => void;
}) {
    const t = useT();
    const [busy, setBusy] = useState(false);
    const act = async (what: 'withdraw' | 'forward') => {
        setBusy(true);
        notify(await colleagueQuestionAction(q.id, what));
        setBusy(false);
        reload();
        void reloadColleagueQuestions();
    };
    const name = q.colleague.name;
    return (
        <article
            className="my-2 ml-9 space-y-2 rounded-xl border bg-muted/40 p-3 text-sm"
            data-testid="my-colleague-question"
            data-status={q.status}
        >
            <p className="text-xs text-muted-foreground">
                {t(`colleagueQuestions.mine.${q.status}`, { name })}
            </p>
            <blockquote className="border-l-2 pl-2 text-xs break-words whitespace-pre-wrap text-muted-foreground">
                {q.question}
            </blockquote>
            <About q={q} />
            {q.status === 'answered' && (
                <p
                    className="break-words whitespace-pre-wrap"
                    data-testid="colleague-answer"
                >
                    {q.answer}
                </p>
            )}
            {q.status === 'waiting' && (
                <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => void act('withdraw')}
                >
                    {t('colleagueQuestions.withdraw')}
                </Button>
            )}
            {q.status === 'unknown' && q.suggested && (
                <>
                    <p>
                        {t('colleagueQuestions.suggests', {
                            name,
                            other: q.suggested.name,
                        })}
                    </p>
                    {q.customer && q.suggested.sees_customer === false && (
                        <p className="text-xs text-muted-foreground">
                            {t('colleagueQuestions.withoutCustomer', {
                                name: q.suggested.name,
                            })}
                        </p>
                    )}
                    <Button
                        size="sm"
                        disabled={busy}
                        onClick={() => void act('forward')}
                    >
                        {t('colleagueQuestions.askOther', {
                            name: q.suggested.name,
                        })}
                    </Button>
                </>
            )}
        </article>
    );
}
