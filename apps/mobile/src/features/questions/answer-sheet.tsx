import { useRouter } from 'expo-router';
import { MessageCircleQuestion, MessagesSquare } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useCan, useMe } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { useI18n } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/translate';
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

import {
    useChangeQuestion,
    useCheckAnswer,
    type AnswerCheck,
    type Question,
    type QuestionChange,
} from './api';

const DONE = {
    close: 'questions.closed',
    reopen: 'questions.reopened',
    answer: 'questions.added',
    approve: 'questions.added',
    reject: 'questions.rejected',
    withdraw: 'questions.withdrawn',
} as const satisfies Record<QuestionChange['do'], MessageKey>;

/**
 * One unanswered question: write the answer, see what will be added, add it
 * (or send it for approval). Who manages the knowledge base approves or
 * rejects a colleague's waiting answer here.
 */
export function AnswerSheet({
    question: q,
    onClose,
}: {
    question: Question;
    onClose: () => void;
}) {
    const { t } = useI18n();
    const { spacing } = useTheme();
    const router = useRouter();
    const toast = useToast();
    const manage = useCan()('knowledge.manage');
    const me = useMe().data?.user.id;
    const waiting = q.answer?.status === 'pending' ? q.answer : null;
    const review = manage ? waiting : null;
    const mine = !!waiting && waiting.written_by?.id === me;
    // A colleague's waiting answer is read only for who cannot approve it.
    const locked = q.closed || (!!waiting && !manage && !mine);

    const [question, setQuestion] = useState(q.answer?.question ?? q.question);
    const [answer, setAnswer] = useState(q.answer?.answer ?? '');
    const [personal, setPersonal] = useState(false);
    const [preview, setPreview] = useState<AnswerCheck | null>(null);
    const [rejecting, setRejecting] = useState(false);
    const [reason, setReason] = useState('');
    const [problem, setProblem] = useState<string | null>(null);
    const check = useCheckAnswer(q.id);
    const change = useChangeQuestion(q.id);

    const run = (c: QuestionChange) => {
        setProblem(null);
        change.mutate(c, {
            onSuccess: () => {
                onClose();
                toast.show(
                    t(
                        c.do === 'answer' && c.check.needs_approval
                            ? 'questions.sent'
                            : DONE[c.do],
                    ),
                    'success',
                );
            },
            onError: (err) => setProblem(errorMessage(t, err)),
        });
    };

    let title = t(review ? 'questions.review' : 'questions.answer');
    let content;
    let footer;
    if (rejecting && review) {
        title = t('questions.reject');
        content = (
            <TextField
                testID="reject-reason"
                label={t('questions.reason')}
                value={reason}
                onChangeText={setReason}
                maxLength={1000}
                multiline
            />
        );
        footer = (
            <SheetButton
                testID="reject-send"
                label={t('questions.reject')}
                loading={change.isPending}
                onPress={() =>
                    run({ do: 'reject', answerId: review.id, reason })
                }
            />
        );
    } else if (preview) {
        title = t('questions.checkTitle');
        content = (
            <>
                <SheetText kind="note">{t('questions.checkHint')}</SheetText>
                <SheetSection padded testID="answer-preview">
                    <SheetText kind="heading">{preview.question}</SheetText>
                    <SheetText>{preview.answer}</SheetText>
                    {manage ? (
                        <SheetText kind="note">
                            {t('questions.goesTo', { list: preview.list_name })}
                        </SheetText>
                    ) : null}
                </SheetSection>
                {preview.warnings.map((w) => (
                    <Notice
                        key={w}
                        testID={`warning-${w}`}
                        tone="warning"
                        title={t(`questions.warnings.${w}`)}
                    />
                ))}
                {manage && preview.unused_by.length > 0 ? (
                    <SheetText kind="note">
                        {t('questions.unusedBy', {
                            profiles: preview.unused_by
                                .map((p) => p.name)
                                .join(', '),
                        })}
                    </SheetText>
                ) : null}
                {preview.needs_approval ? (
                    <SheetText kind="note">
                        {t('questions.needsApproval')}
                    </SheetText>
                ) : null}
            </>
        );
        footer = (
            <SheetButton
                testID="answer-add"
                label={t(
                    review
                        ? 'questions.approve'
                        : preview.needs_approval
                          ? 'questions.send'
                          : 'questions.add',
                )}
                loading={change.isPending}
                onPress={() =>
                    run(
                        review
                            ? {
                                  do: 'approve',
                                  answerId: review.id,
                                  check: preview,
                              }
                            : { do: 'answer', check: preview },
                    )
                }
            />
        );
    } else {
        content = (
            <>
                <SheetSection>
                    <SheetRow
                        icon={MessageCircleQuestion}
                        title={q.question}
                        subtitle={t('questions.times', { count: q.asked })}
                    />
                    <SheetRow
                        testID="question-conversation"
                        icon={MessagesSquare}
                        title={t('questions.conversation')}
                        chevron
                        onPress={() => {
                            onClose();
                            router.push(`/inbox/${q.conversation_id}`);
                        }}
                    />
                </SheetSection>
                {q.answer?.status === 'rejected' ? (
                    <Notice
                        tone="warning"
                        title={t('questions.rejectedBecause', {
                            reason: q.answer.reason || '–',
                        })}
                    />
                ) : null}
                {waiting ? (
                    <SheetText kind="note">
                        {t('questions.writtenBy', {
                            name:
                                waiting.written_by?.name ??
                                t('questions.nobody'),
                        })}
                    </SheetText>
                ) : null}
                {locked ? (
                    waiting ? (
                        <SheetText>{waiting.answer}</SheetText>
                    ) : null
                ) : (
                    <>
                        <TextField
                            testID="answer-question"
                            label={t('questions.question')}
                            value={question}
                            onChangeText={setQuestion}
                            maxLength={500}
                            multiline
                        />
                        <TextField
                            testID="answer-text"
                            label={t('questions.answerText')}
                            value={answer}
                            onChangeText={setAnswer}
                            maxLength={8000}
                            multiline
                        />
                        {review ? null : (
                            <SheetSection title={t('questions.scope')}>
                                <SheetRow
                                    testID="scope-general"
                                    title={t('questions.general')}
                                    choice="radio"
                                    checked={!personal}
                                    onPress={() => setPersonal(false)}
                                />
                                <SheetRow
                                    testID="scope-customer"
                                    title={t('questions.customer')}
                                    choice="radio"
                                    checked={personal}
                                    onPress={() => setPersonal(true)}
                                />
                            </SheetSection>
                        )}
                        {personal ? (
                            <Notice
                                testID="scope-refused"
                                tone="warning"
                                title={t('questions.customerHint')}
                            />
                        ) : null}
                    </>
                )}
                <SheetSection>
                    {review ? (
                        <SheetRow
                            testID="answer-reject"
                            title={t('questions.reject')}
                            destructive
                            onPress={() => setRejecting(true)}
                        />
                    ) : null}
                    {mine ? (
                        <SheetRow
                            testID="answer-withdraw"
                            title={t('questions.withdraw')}
                            destructive
                            onPress={() =>
                                run({ do: 'withdraw', answerId: waiting.id })
                            }
                        />
                    ) : null}
                    {manage && !waiting ? (
                        <SheetRow
                            testID="question-close"
                            title={t(
                                q.closed
                                    ? 'questions.reopen'
                                    : 'questions.close',
                            )}
                            onPress={() =>
                                run(
                                    q.closed
                                        ? { do: 'reopen' }
                                        : { do: 'close' },
                                )
                            }
                        />
                    ) : null}
                </SheetSection>
            </>
        );
        footer = locked ? undefined : (
            <SheetButton
                testID="answer-check"
                label={t('questions.check')}
                disabled={personal || !question.trim() || !answer.trim()}
                loading={check.isPending}
                onPress={() => {
                    setProblem(null);
                    check.mutate(
                        { question, answer },
                        {
                            onSuccess: setPreview,
                            onError: (err) => setProblem(errorMessage(t, err)),
                        },
                    );
                }}
            />
        );
    }
    return (
        <NativeSheet
            testID="answer-sheet"
            visible
            size="full"
            title={title}
            onClose={onClose}
            onBack={
                preview || rejecting
                    ? () => {
                          setProblem(null);
                          setPreview(null);
                          setRejecting(false);
                      }
                    : undefined
            }
            error={problem ?? undefined}
            footer={footer}
        >
            <View style={{ gap: spacing.md }}>{content}</View>
        </NativeSheet>
    );
}
