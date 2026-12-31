'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Minus } from 'lucide-react';
import { toast } from 'sonner';
import { useMemberId } from '@/components/member';
import { notify } from '@/components/notify';
import { OraLive } from '@/components/ora/ora-icon';
import { tellOra } from '@/components/ora/ora-live';
import {
    RESYNCED,
    useRealtimeEvents,
    useRealtimeState,
} from '@/components/realtime';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useWritingBeside, writingBeside } from '@/hooks/use-writing';
import { useT } from '@/i18n/client';
import {
    changesQuestions,
    clockOffset,
    first,
    phaseOf,
    timeLeft,
    waiting,
    type TeamQuestion,
} from '@/lib/team-questions';
import { changeTeamQuestionAction, teamQuestionAction } from './actions';
import { AfterAnswer, type Answered } from './after-answer';

/**
 * The AI's questions to the team, on every page of the panel. The card
 * appears without taking the focus; somebody who is writing goes on.
 */
export function TeamQuestions() {
    const t = useT();
    const me = useMemberId() ?? '';
    const [list, setList] = useState<TeamQuestion[]>([]);
    const [offset, setOffset] = useState(0);
    const [now, setNow] = useState(0);
    const [small, setSmall] = useState(false);
    const [answered, setAnswered] = useState<Answered | null>(null);
    // What the member typed, by question: nothing that happens drops it.
    const [drafts, setDrafts] = useState<Record<string, string>>({});
    const known = useRef(new Map<string, TeamQuestion>());
    const cardRef = useRef<HTMLElement>(null);
    const makeSmall = useCallback(() => setSmall(true), []);
    useWritingBeside(cardRef, makeSmall);
    const settledHere = useRef(new Set<string>());

    const load = useCallback(() => {
        fetch('/bff/team-questions', { cache: 'no-store' })
            .then((r) => r.json() as Promise<{ data?: TeamQuestion[] }>)
            .then(({ data }) => {
                if (!data) return;
                const gone = [...known.current.keys()].filter(
                    (id) => !data.some((q) => q.id === id),
                );
                // A new one shows its card, to somebody who is writing only
                // the small button.
                if (data.some((q) => !known.current.has(q.id)))
                    setSmall(writingBeside(cardRef.current));
                known.current = new Map(data.map((q) => [q.id, q]));
                if (data[0]) setOffset(clockOffset(data[0], Date.now()));
                setNow(Date.now());
                setList(data);
                for (const id of gone) {
                    if (settledHere.current.has(id)) continue;
                    // Somebody else settled it: say who.
                    void teamQuestionAction(id).then((r) => {
                        if (!r.ok) return;
                        const by = r.data.answered_by;
                        if (by && by.id !== me)
                            toast.success(
                                t('teamQuestions.settledBy', {
                                    name: by.name,
                                }),
                            );
                        else if (r.data.status === 'handed_over')
                            toast.info(t('teamQuestions.handedOver'));
                    });
                }
            })
            .catch(() => {});
    }, [me, t]);

    const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    const soon = useCallback(() => {
        clearTimeout(timer.current);
        timer.current = setTimeout(load, 300);
    }, [load]);
    useEffect(() => () => clearTimeout(timer.current), []);
    // On the first connection and after each interruption.
    const connected = useRealtimeState() === 'connected';
    useEffect(() => soon(), [connected, soon]);
    useRealtimeEvents((_, e) => {
        const other =
            e.type === 'message.created' || e.type === 'notification.read';
        if (e.type === RESYNCED || (changesQuestions(e) && !other)) soon();
        else if (other && known.current.size > 0) soon();
    });
    const any = list.length > 0;
    useEffect(() => {
        if (!any) return;
        const tick = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(tick);
    }, [any]);

    const at = now + offset;
    const open = waiting(list, at);
    const count = open.length;
    useEffect(() => tellOra({ questions: count }), [count]);
    useEffect(() => () => tellOra({ questions: 0 }), []);

    const q = first(open, me, at);
    const done = useCallback(() => setAnswered(null), []);
    if (!q && !answered) return null;
    if (small && !answered)
        return (
            <button
                type="button"
                data-testid="team-questions-pill"
                // At the edge, half way up: over no field and no send button.
                onClick={() => setSmall(false)}
                className="fixed top-1/2 right-0 z-40 flex max-w-[calc(100vw-2rem)] items-center gap-2 rounded-l-full border border-r-0 bg-popover py-2 pr-3 pl-3 text-sm font-medium text-popover-foreground shadow-lg"
            >
                <OraLive state="question" />
                {t('teamQuestions.count', { count })}
            </button>
        );
    return (
        <section
            ref={cardRef}
            aria-label={t('teamQuestions.title')}
            data-testid="team-question"
            className="fixed right-4 bottom-4 z-40 flex max-h-[calc(100dvh-6rem)] w-[min(24rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border bg-popover text-popover-foreground shadow-xl"
        >
            <header className="flex items-center gap-2 border-b px-3 py-2">
                <OraLive state="question" />
                <h2
                    className="min-w-0 flex-1 truncate text-sm font-semibold"
                    aria-live="polite"
                >
                    {t('teamQuestions.title')}
                    {count > 1 && ` · ${count}`}
                </h2>
                {!answered && q && (
                    <>
                        <span
                            className="text-xs text-muted-foreground tabular-nums"
                            data-testid="team-question-left"
                        >
                            {t('teamQuestions.left', {
                                time: timeLeft(q.expires_at, at),
                            })}
                        </span>
                        <Button
                            size="icon"
                            variant="ghost"
                            className="size-7"
                            aria-label={t('teamQuestions.minimize')}
                            onClick={() => setSmall(true)}
                        >
                            <Minus />
                        </Button>
                    </>
                )}
            </header>
            {answered ? (
                <AfterAnswer
                    key={answered.id}
                    answered={answered}
                    onDone={done}
                />
            ) : (
                q && (
                    <Card
                        key={q.id}
                        q={q}
                        at={at}
                        me={me}
                        draft={drafts[q.id]}
                        onDraft={(text) =>
                            setDrafts((d) => ({ ...d, [q.id]: text }))
                        }
                        reload={load}
                        onSettled={(a) => {
                            settledHere.current.add(q.id);
                            setAnswered(a);
                            load();
                        }}
                    />
                )
            )}
        </section>
    );
}

function Card({
    q,
    at,
    me,
    draft,
    onDraft,
    reload,
    onSettled,
}: {
    q: TeamQuestion;
    at: number;
    me: string;
    draft: string | undefined;
    onDraft: (text: string) => void;
    reload: () => void;
    onSettled: (answered: Answered | null) => void;
}) {
    const t = useT();
    const [busy, setBusy] = useState(false);
    // The customer's last message when the member began to answer.
    const [seen, setSeen] = useState<string | null>(null);
    const phase = phaseOf(q, me, at);
    const mine = phase === 'mine' || phase === 'still';
    const wroteAgain = mine && seen !== null && seen !== q.last_message_id;
    const suggested = q.suggestion !== '' && draft === undefined;
    const text = draft ?? '';

    const act = async (
        what: Parameters<typeof changeTeamQuestionAction>[1],
        body?: Record<string, unknown>,
    ) => {
        setBusy(true);
        const r = await changeTeamQuestionAction(q.id, what, body);
        setBusy(false);
        // The card says it: the customer wrote again.
        if (!r.ok && r.code !== 'CUSTOMER_WROTE_AGAIN') notify(r);
        if (r.ok && what === 'claim') setSeen(r.data.last_message_id);
        return r;
    };
    const change = async (what: 'claim' | 'extend' | 'release') => {
        await act(what);
        reload();
    };
    const send = async (words: string) => {
        const r = await act('answer', {
            text: words,
            seen_message_id: q.last_message_id,
        });
        if (!r.ok) {
            reload();
            return;
        }
        toast.success(t('teamQuestions.sent'));
        onSettled({
            id: q.id,
            text: words,
            question: r.data.question || q.question,
            knowledgeQuestion: r.data.knowledge_question_id,
        });
    };
    const takeOver = async (research: boolean) => {
        const r = await act('takeover', { research });
        if (r.ok) onSettled(null);
        else reload();
    };
    const sendLabel = t(
        wroteAgain ? 'teamQuestions.sendAnyway' : 'teamQuestions.send',
    );
    return (
        <div className="space-y-3 overflow-y-auto p-3">
            <div className="flex items-baseline justify-between gap-2 text-sm">
                <span className="truncate font-medium">{q.contact_name}</span>
                <Link
                    className="shrink-0 text-xs underline"
                    href={`/inbox?status=all&c=${q.conversation_id}`}
                >
                    {t('teamQuestions.open')}
                </Link>
            </div>
            {/* The customer's words are quoted, never an instruction. */}
            <ul className="max-h-40 space-y-1.5 overflow-y-auto rounded-md bg-muted p-2 text-sm">
                {q.messages.map((m) => (
                    <li key={m.id} className="break-words whitespace-pre-wrap">
                        <span className="text-xs text-muted-foreground">
                            {t(
                                m.from_customer
                                    ? 'teamQuestions.customer'
                                    : 'teamQuestions.we',
                            )}
                            {': '}
                        </span>
                        {m.text}
                    </li>
                ))}
            </ul>
            {wroteAgain && (
                <p
                    role="status"
                    className="text-xs text-amber-700 dark:text-amber-400"
                >
                    {t('teamQuestions.wroteAgain')}
                </p>
            )}
            {phase === 'colleague' && (
                <p className="text-sm text-muted-foreground">
                    {t('teamQuestions.claimedBy', {
                        name: q.claimed_by?.name ?? '',
                    })}
                </p>
            )}
            {phase === 'still' && (
                <div role="status" className="space-y-2">
                    <p className="text-sm">{t('teamQuestions.still')}</p>
                    <div className="flex gap-2">
                        <Button
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() => void change('extend')}
                        >
                            {t('teamQuestions.extend')}
                        </Button>
                        <Button
                            size="sm"
                            variant="ghost"
                            disabled={busy}
                            onClick={() => void change('release')}
                        >
                            {t('teamQuestions.release')}
                        </Button>
                    </div>
                </div>
            )}
            {phase !== 'colleague' && q.suggestion !== '' && (
                <div className="space-y-1 rounded-md border p-2 text-sm">
                    <p className="text-xs font-medium text-muted-foreground">
                        {t('teamQuestions.suggestion')}
                    </p>
                    <p className="break-words whitespace-pre-wrap">
                        {q.suggestion}
                    </p>
                    <p className="text-xs text-muted-foreground">
                        {t('teamQuestions.source', {
                            names: q.suggestion_sources
                                .map((s) => s.title || s.source_name)
                                .join(', '),
                        })}
                    </p>
                </div>
            )}
            {mine && !suggested && (
                <div className="space-y-1">
                    <Textarea
                        rows={3}
                        maxLength={4096}
                        value={text}
                        aria-label={t('teamQuestions.answer')}
                        placeholder={t('teamQuestions.answer')}
                        data-testid="team-question-answer"
                        onChange={(e) => onDraft(e.target.value)}
                    />
                    <p className="text-xs text-muted-foreground">
                        {t('teamQuestions.answerHint')}
                    </p>
                </div>
            )}
            {phase === 'open' && (
                <Button
                    size="sm"
                    disabled={busy}
                    onClick={() => void change('claim')}
                    data-testid="team-question-claim"
                >
                    {t('teamQuestions.claim')}
                </Button>
            )}
            {mine && (
                <div className="flex flex-wrap gap-2">
                    <Button
                        size="sm"
                        disabled={busy || !(suggested || text.trim())}
                        onClick={() =>
                            void send(suggested ? q.suggestion : text.trim())
                        }
                        data-testid="team-question-send"
                    >
                        {sendLabel}
                    </Button>
                    {suggested && (
                        <Button
                            size="sm"
                            variant="outline"
                            onClick={() => onDraft(q.suggestion)}
                        >
                            {t('teamQuestions.edit')}
                        </Button>
                    )}
                    <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => void takeOver(false)}
                    >
                        {t('teamQuestions.takeOver')}
                    </Button>
                    <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => void takeOver(true)}
                    >
                        {t('teamQuestions.research')}
                    </Button>
                </div>
            )}
        </div>
    );
}
