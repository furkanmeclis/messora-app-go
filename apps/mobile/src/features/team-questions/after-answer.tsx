import { useRouter } from 'expo-router';
import {
    BookPlus,
    Check,
    MessageSquareText,
    Send,
    SendHorizontal,
    UsersRound,
    X,
} from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import type { Schemas } from '@/api/client';
import { errorMessage } from '@/api/error-message';
import { useTheme } from '@/design/theme';
import { IconNote, Words } from '@/features/assistant/ask-parts';
import { OraMono } from '@/features/assistant/ora-icon';
import { BlockTitle } from '@/features/assistant/parts';
import {
    useChangeQuestion,
    useCheckAnswer,
    type AnswerCheck,
} from '@/features/questions/api';
import { useT } from '@/i18n/i18n';
import {
    Avatar,
    NativeSheet,
    Notice,
    Pill,
    SheetInfo,
    SheetRow,
    SheetSection,
    SheetText,
    TextField,
    systemType,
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
 * whether Ora should know it from now on. Nothing happens by itself.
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
        <Same
            answered={a}
            list={list}
            onNext={() => setPassed(true)}
            onLeave={onDone}
        />
    );
}

function Same({
    answered: a,
    list,
    onNext,
    onLeave,
}: {
    answered: Answered;
    list: Schemas['SameQuestion'][];
    onNext: () => void;
    /** To a conversation: the knowledge base can wait for its own list. */
    onLeave: () => void;
}) {
    const t = useT();
    // Nobody is chosen beforehand.
    const [chosen, setChosen] = useState<string[]>([]);
    const send = useAnswerSame(a.id);
    const { colors, spacing } = useTheme();
    const router = useRouter();
    const results = send.data;
    const failed = results?.filter((x) => !x.sent) ?? [];
    const nameOf = (id: string) =>
        list.find((x) => x.conversation_id === id)?.contact_name ?? '';
    return (
        <NativeSheet
            testID="team-question-same"
            visible
            onClose={onNext}
            icon={results ? SendHorizontal : UsersRound}
            title={
                results
                    ? t('teamQuestions.same.result', {
                          sent: results.length - failed.length,
                          failed: failed.length,
                      })
                    : t('teamQuestions.same.title', { count: list.length })
            }
            subtitle={results ? undefined : t('teamQuestions.same.hint')}
            error={send.isError ? errorMessage(t, send.error) : undefined}
            action={
                results
                    ? {
                          testID: 'same-done',
                          label: t('teamQuestions.done'),
                          onPress: onNext,
                      }
                    : {
                          testID: 'same-send',
                          icon: Send,
                          label: t('teamQuestions.same.send', {
                              count: chosen.length,
                          }),
                          disabled: chosen.length === 0 || chosen.length > 50,
                          loading: send.isPending,
                          onPress: () =>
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
                              }),
                      }
            }
        >
            {results ? (
                <SheetSection testID="same-result">
                    {results.map((x) => (
                        <SheetRow
                            key={x.conversation_id}
                            leading={
                                <Avatar
                                    name={nameOf(x.conversation_id)}
                                    size={38}
                                />
                            }
                            title={nameOf(x.conversation_id)}
                            subtitle={
                                !x.sent && x.reason
                                    ? t(`teamQuestions.same.${x.reason}`)
                                    : undefined
                            }
                            trailing={
                                <Pill
                                    icon={x.sent ? Check : X}
                                    tone={x.sent ? 'success' : 'danger'}
                                    label={t(
                                        x.sent
                                            ? 'teamQuestions.same.sent'
                                            : 'teamQuestions.same.failed',
                                    )}
                                />
                            }
                            // Who did not get it is written to in the chat.
                            chevron={!x.sent}
                            accessibilityLabel={[
                                nameOf(x.conversation_id),
                                t(
                                    x.sent
                                        ? 'teamQuestions.same.sent'
                                        : 'teamQuestions.same.failed',
                                ),
                                x.sent ? '' : t('teamQuestions.open'),
                            ]
                                .filter(Boolean)
                                .join(', ')}
                            onPress={
                                x.sent
                                    ? undefined
                                    : () => {
                                          onLeave();
                                          router.push(
                                              `/inbox/${x.conversation_id}`,
                                          );
                                      }
                            }
                        />
                    ))}
                </SheetSection>
            ) : (
                <>
                    <View style={{ gap: spacing.sm }}>
                        <SheetText kind="note">
                            {t('teamQuestions.same.reply')}
                        </SheetText>
                        <Words tone="ours" text={a.text} />
                    </View>
                    <View style={{ gap: spacing.sm }}>
                        <BlockTitle title={t('teamQuestions.same.read')}>
                            <Text
                                maxFontSizeMultiplier={1.4}
                                style={[
                                    systemType.footnote,
                                    { color: colors.textMuted },
                                ]}
                            >
                                {t('teamQuestions.same.chosen', {
                                    count: chosen.length,
                                })}
                            </Text>
                        </BlockTitle>
                        {list.map((x) => {
                            const on = chosen.includes(x.conversation_id);
                            return (
                                <View
                                    key={x.conversation_id}
                                    style={{
                                        borderRadius: 16,
                                        overflow: 'hidden',
                                        borderWidth: 2,
                                        borderColor: on
                                            ? colors.primary
                                            : colors.sheetCard,
                                        backgroundColor: colors.sheetCard,
                                    }}
                                >
                                    <SheetRow
                                        testID={`same-${x.conversation_id}`}
                                        leading={
                                            <Avatar
                                                name={x.contact_name}
                                                size={38}
                                            />
                                        }
                                        title={x.contact_name}
                                        subtitle={`“${x.words}”`}
                                        choice="checkbox"
                                        checked={on}
                                        onPress={() =>
                                            setChosen((c) =>
                                                on
                                                    ? c.filter(
                                                          (y) =>
                                                              y !==
                                                              x.conversation_id,
                                                      )
                                                    : [...c, x.conversation_id],
                                            )
                                        }
                                    />
                                </View>
                            );
                        })}
                    </View>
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
            icon={BookPlus}
            iconTone="success"
            title={t('teamQuestions.knowledge.title')}
            subtitle={t('teamQuestions.knowledge.forAll')}
            error={error ? errorMessage(t, error) : undefined}
            secondaryAction={{
                testID: 'save-not-now',
                label: t('teamQuestions.notNow'),
                onPress: onDone,
            }}
            action={{
                testID: 'save-add',
                icon: warned?.needs_approval ? Send : BookPlus,
                label: t(
                    !warned
                        ? 'teamQuestions.knowledge.add'
                        : warned.needs_approval
                          ? 'teamQuestions.knowledge.propose'
                          : 'teamQuestions.knowledge.anyway',
                ),
                disabled: !question.trim(),
                loading: check.isPending || change.isPending,
                onPress: () =>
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
                          ),
            }}
        >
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
            <SheetSection>
                <SheetInfo
                    icon={MessageSquareText}
                    label={t('teamQuestions.answer')}
                    value={a.text}
                />
            </SheetSection>
            {warned ? (
                <Notice
                    testID="save-warning"
                    tone="warning"
                    title={t('teamQuestions.knowledge.check')}
                    body={t('teamQuestions.knowledge.warnings')}
                />
            ) : null}
            <IconNote icon={OraMono}>
                {t('teamQuestions.knowledge.hint')}
            </IconNote>
        </NativeSheet>
    );
}
