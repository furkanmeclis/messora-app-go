import { useEffect, useState } from 'react';

import type { Schemas } from '@/api/client';
import { errorMessage } from '@/api/error-message';
import {
    useChangeQuestion,
    useCheckAnswer,
    type AnswerCheck,
} from '@/features/questions/api';
import { useT } from '@/i18n/i18n';
import {
    NativeSheet,
    Notice,
    SheetButton,
    SheetRow,
    SheetSection,
    SheetText,
    TextField,
    useToast,
} from '@/ui/kit';

import { useAnswerSame, useSameQuestions } from './api';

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
    const same = useSameQuestions(a.id);
    const [passed, setPassed] = useState(false);
    const list = same.isError ? [] : same.data;
    const save = list !== undefined && (passed || list.length === 0);
    const nothing = save && a.knowledgeQuestion === null;
    useEffect(() => {
        if (nothing) onDone();
    }, [nothing, onDone]);
    if (list === undefined || nothing) return null;
    return save ? (
        <Save
            answered={a}
            knowledgeQuestion={a.knowledgeQuestion!}
            onDone={onDone}
        />
    ) : (
        <Same answered={a} list={list} onNext={() => setPassed(true)} />
    );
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
    const send = useAnswerSame(a.id);
    const failed = send.data?.filter((x) => !x.sent) ?? [];
    const nameOf = (id: string) =>
        list.find((x) => x.conversation_id === id)?.contact_name ?? '';
    return (
        <NativeSheet
            testID="team-question-same"
            visible
            onClose={onNext}
            title={t('teamQuestions.same.title', { count: list.length })}
            footer={
                send.data ? (
                    <SheetButton
                        testID="same-done"
                        label={t('teamQuestions.done')}
                        onPress={onNext}
                    />
                ) : (
                    <SheetButton
                        testID="same-send"
                        label={t('teamQuestions.same.send', {
                            count: chosen.length,
                        })}
                        disabled={chosen.length === 0 || chosen.length > 50}
                        loading={send.isPending}
                        onPress={() =>
                            send.mutate({
                                text: a.text,
                                conversations: list
                                    .filter((x) =>
                                        chosen.includes(x.conversation_id),
                                    )
                                    .map((x) => ({
                                        conversation_id: x.conversation_id,
                                        seen_message_id: x.last_message_id,
                                    })),
                            })
                        }
                    />
                )
            }
        >
            {send.isError ? (
                <Notice tone="danger" title={errorMessage(t, send.error)} />
            ) : null}
            {send.data ? (
                <>
                    <SheetText kind="heading" testID="same-result">
                        {t('teamQuestions.same.result', {
                            sent: send.data.length - failed.length,
                            failed: failed.length,
                        })}
                    </SheetText>
                    <SheetSection>
                        {failed.map((x) => (
                            <SheetRow
                                key={x.conversation_id}
                                title={nameOf(x.conversation_id)}
                                subtitle={
                                    x.reason
                                        ? t(`teamQuestions.same.${x.reason}`)
                                        : undefined
                                }
                            />
                        ))}
                    </SheetSection>
                </>
            ) : (
                <>
                    <SheetText kind="note">
                        {t('teamQuestions.same.hint')}
                    </SheetText>
                    <SheetSection padded>
                        <SheetText>{a.text}</SheetText>
                    </SheetSection>
                    <SheetSection>
                        {list.map((x) => (
                            <SheetRow
                                key={x.conversation_id}
                                testID={`same-${x.conversation_id}`}
                                title={x.contact_name}
                                subtitle={`“${x.words}”`}
                                choice="checkbox"
                                checked={chosen.includes(x.conversation_id)}
                                onPress={() =>
                                    setChosen((c) =>
                                        c.includes(x.conversation_id)
                                            ? c.filter(
                                                  (y) =>
                                                      y !== x.conversation_id,
                                              )
                                            : [...c, x.conversation_id],
                                    )
                                }
                            />
                        ))}
                    </SheetSection>
                </>
            )}
        </NativeSheet>
    );
}

function Save({
    answered: a,
    knowledgeQuestion,
    onDone,
}: {
    answered: Answered;
    knowledgeQuestion: string;
    onDone: () => void;
}) {
    const t = useT();
    const toast = useToast();
    const [question, setQuestion] = useState(a.question);
    const [warned, setWarned] = useState<AnswerCheck | null>(null);
    const check = useCheckAnswer(knowledgeQuestion);
    const change = useChangeQuestion(knowledgeQuestion);
    const add = (c: AnswerCheck) =>
        change.mutate(
            { do: 'answer', check: c },
            {
                onSuccess: () => {
                    toast.show(
                        t(
                            c.needs_approval
                                ? 'teamQuestions.knowledge.proposed'
                                : 'teamQuestions.knowledge.added',
                        ),
                        'success',
                    );
                    onDone();
                },
            },
        );
    const error = check.error ?? change.error;
    return (
        <NativeSheet
            testID="team-question-save"
            visible
            onClose={onDone}
            title={t('teamQuestions.knowledge.title')}
            footer={
                <SheetButton
                    testID="save-add"
                    label={t(
                        !warned
                            ? 'teamQuestions.knowledge.add'
                            : warned.needs_approval
                              ? 'teamQuestions.knowledge.propose'
                              : 'teamQuestions.knowledge.anyway',
                    )}
                    disabled={!question.trim()}
                    loading={check.isPending || change.isPending}
                    onPress={() =>
                        warned
                            ? add(warned)
                            : check.mutate(
                                  { question, answer: a.text },
                                  {
                                      // A warning is read before anything is added.
                                      onSuccess: (c) =>
                                          c.warnings.length > 0
                                              ? setWarned(c)
                                              : add(c),
                                  },
                              )
                    }
                />
            }
        >
            <SheetText kind="note">
                {t('teamQuestions.knowledge.hint')}
            </SheetText>
            {error ? (
                <Notice tone="danger" title={errorMessage(t, error)} />
            ) : null}
            <TextField
                testID="save-question"
                label={t('teamQuestions.knowledge.question')}
                value={question}
                onChangeText={(x) => {
                    setQuestion(x);
                    setWarned(null);
                }}
                maxLength={500}
                multiline
            />
            <SheetSection padded>
                <SheetText>{a.text}</SheetText>
            </SheetSection>
            {warned ? (
                <Notice
                    testID="save-warning"
                    tone="warning"
                    title={t('teamQuestions.knowledge.warnings')}
                />
            ) : null}
            <SheetSection>
                <SheetRow title={t('teamQuestions.notNow')} onPress={onDone} />
            </SheetSection>
        </NativeSheet>
    );
}
