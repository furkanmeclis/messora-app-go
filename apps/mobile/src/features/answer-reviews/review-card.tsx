import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useTheme } from '@/design/theme';
import { formatWhen } from '@/features/notifications/center';
import { useI18n, useT } from '@/i18n/i18n';
import {
    GroupBox,
    NativeSheet,
    Notice,
    Pill,
    SheetButton,
    SheetText,
    TextField,
    useToast,
} from '@/ui/kit';

import { useChangeReview, type ReviewChange } from './api';
import { findings, type Review } from './logic';

type Writing = 'object' | 'refuse';

/**
 * One review: the answer, and each word with its reason. The member says "I
 * disagree"; who decides (`deciding`) agrees with that or keeps the review.
 * It never says whose answer it is.
 */
export function ReviewCard({
    review: r,
    deciding = false,
    onShown,
}: {
    review: Review;
    deciding?: boolean;
    onShown?: (id: string) => void;
}) {
    const { t, intl } = useI18n();
    const { spacing } = useTheme();
    const router = useRouter();
    const toast = useToast();
    const change = useChangeReview(r.id);
    const [writing, setWriting] = useState<Writing | null>(null);
    const fresh = !deciding && !r.seen_at;
    useEffect(() => {
        if (fresh) onShown?.(r.id);
    }, [fresh, onShown, r.id]);

    const conversation = r.conversation;
    return (
        <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.lg }}>
            <GroupBox
                testID="answer-review"
                verbatim
                title={[
                    conversation?.customer,
                    t(`answerReviews.topic.${r.topic}`),
                    formatWhen(r.answered_at, intl),
                ]
                    .filter(Boolean)
                    .join(' · ')}
                right={
                    fresh ? (
                        <Pill
                            testID="answer-review-new"
                            label={t('answerReviews.mine.new')}
                            tone="primary"
                        />
                    ) : undefined
                }
            >
                <View style={{ gap: spacing.md }}>
                    <View style={{ gap: spacing.xs }}>
                        <SheetText kind="note">
                            {t(
                                deciding
                                    ? 'answerReviews.theirAnswer'
                                    : 'answerReviews.answer',
                            )}
                        </SheetText>
                        <SheetText>{r.answer}</SheetText>
                    </View>
                    {findings(r).map((f) => (
                        <View key={f.key} style={{ gap: spacing.xs }}>
                            <SheetText kind="note">{t(f.label)}</SheetText>
                            <Pill
                                testID={`answer-review-${f.key}`}
                                label={t(f.word)}
                                tone={f.look ? 'warning' : 'neutral'}
                            />
                            {f.reason ? (
                                <SheetText>{f.reason}</SheetText>
                            ) : f.key === 'facts' ? (
                                <SheetText kind="note">
                                    {t('answerReviews.facts.none')}
                                </SheetText>
                            ) : null}
                            {f.key === 'facts' && r.facts_sources.length > 0 ? (
                                <SheetText kind="note">
                                    {t('answerReviews.facts.sources', {
                                        titles: r.facts_sources.join(', '),
                                    })}
                                </SheetText>
                            ) : null}
                        </View>
                    ))}
                    {r.suggestion ? (
                        <View style={{ gap: spacing.xs }}>
                            <SheetText kind="note">
                                {t('answerReviews.suggestion')}
                            </SheetText>
                            <SheetText>{r.suggestion}</SheetText>
                        </View>
                    ) : null}
                    {deciding ? (
                        <Notice
                            title={t('answerReviews.objections.reason')}
                            body={r.objection}
                        />
                    ) : r.status === 'objected' ? (
                        <Notice
                            title={t('answerReviews.objection.waiting')}
                            body={t('answerReviews.objection.yours', {
                                text: r.objection,
                            })}
                        />
                    ) : r.status === 'kept' ? (
                        <Notice
                            title={t('answerReviews.objection.kept', {
                                note: r.decision_note,
                            })}
                            body={t('answerReviews.objection.yours', {
                                text: r.objection,
                            })}
                        />
                    ) : null}
                    {conversation ? (
                        <SheetButton
                            plain
                            testID="answer-review-open"
                            label={t('answerReviews.open')}
                            onPress={() =>
                                router.push(`/inbox/${conversation.id}`)
                            }
                        />
                    ) : (
                        <SheetText kind="note">
                            {t('answerReviews.hidden')}
                        </SheetText>
                    )}
                    {deciding ? (
                        <>
                            <SheetButton
                                testID="answer-review-accept"
                                label={t('answerReviews.objections.accept')}
                                loading={change.isPending}
                                onPress={() =>
                                    change.mutate(
                                        { do: 'accept' },
                                        {
                                            onSuccess: () =>
                                                toast.show(
                                                    t(
                                                        'answerReviews.objections.accepted',
                                                    ),
                                                    'success',
                                                ),
                                            onError: (err) =>
                                                toast.show(
                                                    errorMessage(t, err),
                                                    'error',
                                                ),
                                        },
                                    )
                                }
                            />
                            <SheetButton
                                plain
                                testID="answer-review-refuse"
                                label={t('answerReviews.objections.refuse')}
                                disabled={change.isPending}
                                onPress={() => setWriting('refuse')}
                            />
                        </>
                    ) : r.status === 'open' ? (
                        <SheetButton
                            plain
                            testID="answer-review-object"
                            label={t('answerReviews.objection.action')}
                            onPress={() => setWriting('object')}
                        />
                    ) : null}
                </View>
            </GroupBox>
            {writing ? (
                <ReasonSheet
                    id={r.id}
                    what={writing}
                    onClose={() => setWriting(null)}
                />
            ) : null}
        </View>
    );
}

/** The reason to disagree, or why a review stays. */
function ReasonSheet({
    id,
    what,
    onClose,
}: {
    id: string;
    what: Writing;
    onClose: () => void;
}) {
    const t = useT();
    const toast = useToast();
    const change = useChangeReview(id);
    const [text, setText] = useState('');
    const [problem, setProblem] = useState<string | null>(null);
    const object = what === 'object';
    const send = () => {
        setProblem(null);
        const c: ReviewChange = object
            ? { do: 'object', reason: text.trim() }
            : { do: 'refuse', note: text.trim() };
        change.mutate(c, {
            onSuccess: () => {
                toast.show(
                    t(
                        object
                            ? 'answerReviews.objection.sent'
                            : 'answerReviews.objections.refused',
                    ),
                    'success',
                );
                onClose();
            },
            onError: (err) => setProblem(errorMessage(t, err)),
        });
    };
    return (
        <NativeSheet
            testID="answer-review-reason-sheet"
            visible
            onClose={onClose}
            title={t(
                object
                    ? 'answerReviews.objection.title'
                    : 'answerReviews.objections.why',
            )}
            footer={
                <SheetButton
                    testID="answer-review-send"
                    label={t(
                        object
                            ? 'answerReviews.objection.send'
                            : 'answerReviews.objections.refuse',
                    )}
                    loading={change.isPending}
                    disabled={!text.trim()}
                    onPress={send}
                />
            }
        >
            {problem ? <Notice tone="danger" title={problem} /> : null}
            <SheetText kind="note">
                {t(
                    object
                        ? 'answerReviews.objection.hint'
                        : 'answerReviews.objections.noteHint',
                )}
            </SheetText>
            <TextField
                testID="answer-review-reason"
                label={t(
                    object
                        ? 'answerReviews.objection.reason'
                        : 'answerReviews.objections.note',
                )}
                value={text}
                onChangeText={setText}
                maxLength={1000}
                multiline
            />
        </NativeSheet>
    );
}
