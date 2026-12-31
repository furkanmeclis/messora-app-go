'use client';

import { useEffect, useState } from 'react';
import { notify } from '@/components/notify';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import {
    answerSameAction,
    checkSaveAction,
    sameQuestionsAction,
    saveAnswerAction,
} from './actions';

export type Answered = {
    id: string;
    text: string;
    question: string;
    knowledgeQuestion: string | null;
};

/**
 * After an answer: first the other customers who asked the same (adding the
 * answer to the knowledge base takes the question off its list), then
 * whether the AI should know it from now on. Nothing happens by itself.
 */
export function AfterAnswer({
    answered: a,
    onDone,
}: {
    answered: Answered;
    onDone: () => void;
}) {
    const [same, setSame] = useState<Schemas['SameQuestion'][] | null>(null);
    useEffect(() => {
        let left = false;
        void sameQuestionsAction(a.id).then(
            (r) => !left && setSame(r.ok ? r.data : []),
        );
        return () => {
            left = true;
        };
    }, [a.id]);
    const nothing =
        same !== null && same.length === 0 && a.knowledgeQuestion === null;
    useEffect(() => {
        if (nothing) onDone();
    }, [nothing, onDone]);
    if (same === null || nothing) return null;
    if (same.length > 0)
        return (
            <Same
                answered={a}
                list={same}
                onNext={() => (a.knowledgeQuestion ? setSame([]) : onDone())}
            />
        );
    return <Save answered={a} onDone={onDone} />;
}

function Same({
    answered: a,
    list,
    onNext,
}: {
    answered: Answered;
    list: Schemas['SameQuestion'][];
    onNext: () => void;
}) {
    const t = useT();
    // Nobody is chosen beforehand.
    const [chosen, setChosen] = useState<string[]>([]);
    const [busy, setBusy] = useState(false);
    const [results, setResults] = useState<
        Schemas['SameAnswerResult'][] | null
    >(null);
    const send = async () => {
        setBusy(true);
        const r = await answerSameAction(a.id, {
            text: a.text,
            conversations: list
                .filter((x) => chosen.includes(x.conversation_id))
                .map((x) => ({
                    conversation_id: x.conversation_id,
                    seen_message_id: x.last_message_id,
                })),
        });
        setBusy(false);
        if (r.ok) setResults(r.data);
        else notify(r);
    };
    if (results) {
        const failed = results.filter((x) => !x.sent);
        return (
            <div className="space-y-3 p-3" data-testid="team-question-results">
                <p className="text-sm font-medium">
                    {t('teamQuestions.same.result', {
                        sent: results.length - failed.length,
                        failed: failed.length,
                    })}
                </p>
                <ul className="space-y-1 text-xs text-muted-foreground">
                    {failed.map((x) => (
                        <li key={x.conversation_id}>
                            {
                                list.find(
                                    (s) =>
                                        s.conversation_id === x.conversation_id,
                                )?.contact_name
                            }
                            : {x.reason && t(`teamQuestions.same.${x.reason}`)}
                        </li>
                    ))}
                </ul>
                <Button size="sm" onClick={onNext}>
                    {t('teamQuestions.done')}
                </Button>
            </div>
        );
    }
    return (
        <div className="space-y-3 p-3" data-testid="team-question-same">
            <div>
                <p className="text-sm font-medium">
                    {t('teamQuestions.same.title', { count: list.length })}
                </p>
                <p className="text-xs text-muted-foreground">
                    {t('teamQuestions.same.hint')}
                </p>
            </div>
            <p className="rounded-md bg-muted p-2 text-sm whitespace-pre-wrap">
                {a.text}
            </p>
            <ul className="max-h-52 space-y-2 overflow-y-auto">
                {list.map((x) => (
                    <li key={x.conversation_id}>
                        <label className="flex items-start gap-2 text-sm">
                            <Checkbox
                                className="mt-0.5"
                                checked={chosen.includes(x.conversation_id)}
                                onCheckedChange={(on) =>
                                    setChosen((c) =>
                                        on === true
                                            ? [...c, x.conversation_id]
                                            : c.filter(
                                                  (y) =>
                                                      y !== x.conversation_id,
                                              ),
                                    )
                                }
                            />
                            <span className="min-w-0">
                                <span className="block font-medium">
                                    {x.contact_name}
                                </span>
                                <q className="block break-words text-muted-foreground">
                                    {x.words}
                                </q>
                            </span>
                        </label>
                    </li>
                ))}
            </ul>
            <div className="flex gap-2">
                <Button
                    size="sm"
                    disabled={busy || chosen.length === 0 || chosen.length > 50}
                    onClick={() => void send()}
                >
                    {t('teamQuestions.same.send', { count: chosen.length })}
                </Button>
                <Button size="sm" variant="ghost" onClick={onNext}>
                    {t('common.no')}
                </Button>
            </div>
        </div>
    );
}

function Save({
    answered: a,
    onDone,
}: {
    answered: Answered;
    onDone: () => void;
}) {
    const t = useT();
    const [question, setQuestion] = useState(a.question);
    const [check, setCheck] = useState<Schemas['QuestionAnswerCheck'] | null>(
        null,
    );
    const [busy, setBusy] = useState(false);
    const id = a.knowledgeQuestion!;
    const go = async () => {
        setBusy(true);
        let c = check;
        if (!c) {
            const r = await checkSaveAction(id, question, a.text);
            if (!r.ok) notify(r);
            c = r.ok ? r.data : null;
            // A warning is read before anything is added.
            if (c && c.warnings.length > 0) {
                setCheck(c);
                c = null;
            }
        }
        if (c && notify(await saveAnswerAction(id, c))) onDone();
        setBusy(false);
    };
    return (
        <div className="space-y-3 p-3" data-testid="team-question-save">
            <div>
                <p className="text-sm font-medium">
                    {t('teamQuestions.knowledge.title')}
                </p>
                <p className="text-xs text-muted-foreground">
                    {t('teamQuestions.knowledge.hint')}
                </p>
            </div>
            <Input
                aria-label={t('teamQuestions.knowledge.question')}
                value={question}
                maxLength={500}
                onChange={(e) => {
                    setQuestion(e.target.value);
                    setCheck(null);
                }}
            />
            <p className="rounded-md bg-muted p-2 text-sm whitespace-pre-wrap">
                {a.text}
            </p>
            {check && (
                <p
                    role="alert"
                    className="text-xs text-amber-700 dark:text-amber-400"
                >
                    {t('teamQuestions.knowledge.warnings')}
                </p>
            )}
            <div className="flex gap-2">
                <Button
                    size="sm"
                    disabled={busy || !question.trim()}
                    onClick={() => void go()}
                >
                    {check
                        ? t(
                              check.needs_approval
                                  ? 'teamQuestions.knowledge.propose'
                                  : 'teamQuestions.knowledge.anyway',
                          )
                        : t('teamQuestions.knowledge.add')}
                </Button>
                <Button size="sm" variant="ghost" onClick={onDone}>
                    {t('common.no')}
                </Button>
            </div>
        </div>
    );
}
