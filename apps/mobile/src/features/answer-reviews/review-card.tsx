import { useRouter } from 'expo-router';
import {
    BookOpenText,
    Check,
    CircleAlert,
    CircleHelp,
    Flag,
    MessagesSquare,
    Send,
    Smile,
    Sparkle,
    X,
    type LucideIcon,
} from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useTheme } from '@/design/theme';
import { HueIcon, TintBox, Words } from '@/features/assistant/ask-parts';
import { OraMono } from '@/features/assistant/ora-icon';
import { HueBox } from '@/features/assistant/parts';
import { formatWhen } from '@/features/notifications/center';
import { Source } from '@/features/team-questions/question-card';
import { useI18n, useT } from '@/i18n/i18n';
import {
    GroupBox,
    MAX_FONT_SCALE,
    NativeSheet,
    Notice,
    Pill,
    SheetActions,
    SheetButton,
    SheetText,
    TextField,
    systemType,
    useToast,
} from '@/ui/kit';

import { useChangeReview, type ReviewChange } from './api';
import { findings, type Finding, type Review } from './logic';
import { topicLook } from './look';

type Writing = 'object' | 'refuse';

const FINDING_ICONS: Record<Finding['key'], LucideIcon> = {
    helped: CircleHelp,
    tone: Smile,
    facts: BookOpenText,
};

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
    const { colors, spacing } = useTheme();
    const router = useRouter();
    const toast = useToast();
    const change = useChangeReview(r.id);
    const [writing, setWriting] = useState<Writing | null>(null);
    const fresh = !deciding && !r.seen_at;
    useEffect(() => {
        if (fresh) onShown?.(r.id);
    }, [fresh, onShown, r.id]);

    const accept = () =>
        change.mutate(
            { do: 'accept' },
            {
                onSuccess: () =>
                    toast.show(
                        t('answerReviews.objections.accepted'),
                        'success',
                    ),
                onError: (err) => toast.show(errorMessage(t, err), 'error'),
            },
        );
    const conversation = r.conversation;
    const look = topicLook(r.topic);
    const own = (body: string) =>
        t('answerReviews.objection.yours', { text: body });
    return (
        <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.lg }}>
            <GroupBox testID="answer-review" padded={false}>
                <View style={{ gap: spacing.md, padding: spacing.md }}>
                    <View
                        style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: spacing.md,
                        }}
                    >
                        <HueBox icon={look.icon} hue={look.hue} size={42} />
                        <View style={{ flex: 1, gap: 1 }}>
                            <Text
                                role="heading"
                                maxFontSizeMultiplier={MAX_FONT_SCALE}
                                style={[
                                    systemType.headline,
                                    { color: colors.text },
                                ]}
                            >
                                {t(`answerReviews.topic.${r.topic}`)}
                            </Text>
                            <SheetText kind="note">
                                {[
                                    conversation?.customer,
                                    formatWhen(r.answered_at, intl),
                                ]
                                    .filter(Boolean)
                                    .join(' · ')}
                            </SheetText>
                        </View>
                        <View>
                            {fresh ? (
                                <Pill
                                    testID="answer-review-new"
                                    icon={Sparkle}
                                    label={t('answerReviews.mine.new')}
                                    tone="primary"
                                />
                            ) : deciding ? (
                                <Pill
                                    icon={Flag}
                                    label={t('answerReviews.objections.pill')}
                                    tone="warning"
                                />
                            ) : null}
                        </View>
                    </View>
                    <View
                        style={{
                            padding: spacing.md,
                            borderRadius: 14,
                            backgroundColor: colors.surfaceSunken,
                        }}
                    >
                        <Words
                            tone="ours"
                            text={r.answer}
                            who={t(
                                deciding
                                    ? 'answerReviews.theirAnswer'
                                    : 'answerReviews.answer',
                            )}
                        />
                    </View>
                    {findings(r).map((f, i) => (
                        <View
                            key={f.key}
                            style={{
                                flexDirection: 'row',
                                gap: spacing.md,
                                borderTopWidth: i > 0 ? 0.5 : 0,
                                borderColor: colors.border,
                                paddingTop: i > 0 ? spacing.md : 0,
                            }}
                        >
                            <View style={{ paddingTop: 3 }}>
                                <HueIcon
                                    icon={FINDING_ICONS[f.key]}
                                    hue={
                                        f.unknown
                                            ? 'grey'
                                            : f.look
                                              ? 'orange'
                                              : 'teal'
                                    }
                                    size={19}
                                />
                            </View>
                            <View style={{ flex: 1, gap: spacing.xs }}>
                                <View
                                    style={{
                                        flexDirection: 'row',
                                        flexWrap: 'wrap',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        gap: spacing.xs,
                                    }}
                                >
                                    <Text
                                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                                        style={[
                                            systemType.callout,
                                            {
                                                color: colors.text,
                                                fontWeight: '600',
                                            },
                                        ]}
                                    >
                                        {t(f.label)}
                                    </Text>
                                    <Pill
                                        testID={`answer-review-${f.key}`}
                                        icon={
                                            f.unknown
                                                ? CircleHelp
                                                : f.look
                                                  ? CircleAlert
                                                  : Check
                                        }
                                        label={t(f.word)}
                                        tone={
                                            f.unknown
                                                ? 'neutral'
                                                : f.look
                                                  ? 'warning'
                                                  : 'success'
                                        }
                                    />
                                </View>
                                {f.reason ? (
                                    <SheetText kind="note">
                                        {f.reason}
                                    </SheetText>
                                ) : f.key === 'facts' ? (
                                    <SheetText kind="note">
                                        {t('answerReviews.facts.none')}
                                    </SheetText>
                                ) : null}
                                {f.key === 'facts' &&
                                r.facts_sources.length > 0 ? (
                                    <View
                                        accessible
                                        accessibilityLabel={t(
                                            'answerReviews.facts.sources',
                                            {
                                                titles: r.facts_sources.join(
                                                    ', ',
                                                ),
                                            },
                                        )}
                                        style={{
                                            flexDirection: 'row',
                                            flexWrap: 'wrap',
                                            gap: spacing.xs,
                                        }}
                                    >
                                        {r.facts_sources.map((name) => (
                                            <Source key={name} name={name} />
                                        ))}
                                    </View>
                                ) : null}
                            </View>
                        </View>
                    ))}
                    {r.suggestion ? (
                        <TintBox
                            tone="primary"
                            leading={
                                <OraMono color={colors.primary} size={18} />
                            }
                            title={t('answerReviews.suggestion')}
                        >
                            <SheetText>{r.suggestion}</SheetText>
                        </TintBox>
                    ) : null}
                    {deciding ? (
                        <Notice
                            tone="warning"
                            icon={Flag}
                            title={t('answerReviews.objections.reason')}
                            body={r.objection}
                        />
                    ) : r.status === 'objected' ? (
                        <Notice
                            icon={Flag}
                            title={t('answerReviews.objection.waiting')}
                            body={own(r.objection)}
                        />
                    ) : r.status === 'kept' ? (
                        <Notice
                            title={t('answerReviews.objection.kept', {
                                note: r.decision_note,
                            })}
                            body={own(r.objection)}
                        />
                    ) : null}
                    {conversation ? null : (
                        <SheetText kind="note">
                            {t('answerReviews.hidden')}
                        </SheetText>
                    )}
                </View>
                {deciding || conversation || r.status === 'open' ? (
                    <View
                        style={{
                            gap: spacing.sm,
                            padding: spacing.md,
                            borderTopWidth: 0.5,
                            borderColor: colors.border,
                            backgroundColor: colors.surfaceSunken,
                        }}
                    >
                        {deciding ? (
                            <SheetButton
                                testID="answer-review-accept"
                                icon={Check}
                                label={t('answerReviews.objections.accept')}
                                loading={change.isPending}
                                onPress={accept}
                            />
                        ) : null}
                        <SheetActions>
                            {deciding ? (
                                <SheetButton
                                    plain
                                    testID="answer-review-refuse"
                                    icon={X}
                                    label={t('answerReviews.objections.refuse')}
                                    disabled={change.isPending}
                                    onPress={() => setWriting('refuse')}
                                />
                            ) : r.status === 'open' ? (
                                <SheetButton
                                    plain
                                    testID="answer-review-object"
                                    leading={
                                        <HueIcon icon={Flag} hue="orange" />
                                    }
                                    label={t('answerReviews.objection.action')}
                                    onPress={() => setWriting('object')}
                                />
                            ) : null}
                            {conversation ? (
                                <SheetButton
                                    plain
                                    testID="answer-review-open"
                                    icon={MessagesSquare}
                                    label={t('answerReviews.open')}
                                    onPress={() =>
                                        router.push(`/inbox/${conversation.id}`)
                                    }
                                />
                            ) : null}
                        </SheetActions>
                    </View>
                ) : null}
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
            icon={object ? Flag : X}
            title={t(
                object
                    ? 'answerReviews.objection.title'
                    : 'answerReviews.objections.why',
            )}
            error={problem ?? undefined}
            action={{
                testID: 'answer-review-send',
                icon: object ? Send : Check,
                label: t(
                    object
                        ? 'answerReviews.objection.send'
                        : 'answerReviews.objections.refuse',
                ),
                loading: change.isPending,
                disabled: !text.trim(),
                onPress: send,
            }}
        >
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
