import { useRouter } from 'expo-router';
import {
    ArrowLeft,
    ArrowUpRight,
    Ban,
    Banknote,
    BookPlus,
    CalendarClock,
    CircleHelp,
    Clock,
    FolderOpen,
    Globe,
    ListChecks,
    MessageSquareOff,
    MessageSquareText,
    MessagesSquare,
    Plus,
    RotateCcw,
    ScanSearch,
    Send,
    ShieldCheck,
    Undo2,
    User,
    UserRoundX,
    X,
    type LucideIcon,
} from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useCan, useMe } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { HueIcon, IconNote, TintBox } from '@/features/assistant/ask-parts';
import type { OraHue } from '@/features/assistant/look';
import { OraLive } from '@/features/assistant/ora-icon';
import { HueBox } from '@/features/assistant/parts';
import { formatWhen } from '@/features/notifications/center';
import { useI18n } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/translate';
import {
    Avatar,
    MAX_FONT_SCALE,
    NativeSheet,
    Notice,
    RadioMark,
    SheetActions,
    SheetButton,
    SheetRow,
    SheetSection,
    SheetText,
    TextField,
    systemType,
    useToast,
    type SheetAction,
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
    const { t, intl } = useI18n();
    const { colors, spacing } = useTheme();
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

    const times = t('questions.askedIn', { count: q.asked });
    let head: {
        icon: LucideIcon;
        tone: 'primary' | 'danger';
        title: string;
        subtitle: string;
    } = {
        icon: review ? ScanSearch : Plus,
        tone: 'primary',
        title: t(review ? 'questions.reviewTitle' : 'questions.answer'),
        subtitle: times,
    };
    let content;
    let action: SheetAction | undefined;
    let secondary: SheetAction | undefined;
    const goBack: SheetAction = {
        testID: 'answer-back',
        icon: ArrowLeft,
        label: t('common.back'),
        onPress: () => {
            setProblem(null);
            setPreview(null);
            setRejecting(false);
        },
    };
    if (rejecting && review) {
        secondary = goBack;
        head = {
            icon: X,
            tone: 'danger',
            title: t('questions.reject'),
            subtitle: q.question,
        };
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
        action = {
            testID: 'reject-send',
            icon: X,
            label: t('questions.reject'),
            destructive: true,
            loading: change.isPending,
            onPress: () => run({ do: 'reject', answerId: review.id, reason }),
        };
    } else if (preview) {
        head = {
            icon: ListChecks,
            tone: 'primary',
            title: t('questions.lastLook'),
            subtitle: t('questions.lastLookHint'),
        };
        content = (
            <>
                <SheetSection testID="answer-preview">
                    <Written
                        leading={
                            <HueBox icon={CircleHelp} hue="orange" size={34} />
                        }
                        label={t('questions.question')}
                        text={preview.question}
                        strong
                    />
                    <Written
                        leading={
                            <HueBox
                                icon={MessageSquareText}
                                hue="teal"
                                size={34}
                            />
                        }
                        label={t('questions.answerText')}
                        text={preview.answer}
                    />
                </SheetSection>
                {preview.warnings.map((w) => (
                    <Notice
                        key={w}
                        testID={`warning-${w}`}
                        tone="warning"
                        icon={WARNING_ICONS[w]}
                        title={t(`questions.warnings.${w}`)}
                    />
                ))}
                {manage ? (
                    <SheetSection>
                        <SheetRow
                            leading={
                                <HueBox
                                    icon={FolderOpen}
                                    hue="orange"
                                    size={38}
                                />
                            }
                            title={preview.list_name}
                            subtitle={t('questions.list')}
                        />
                        {preview.unused_by.length > 0 ? (
                            <Written
                                leading={<OraLive state="off" size={34} />}
                                label={preview.unused_by
                                    .map((p) => p.name)
                                    .join(', ')}
                                text={t('questions.unusedBy', {
                                    profiles: preview.unused_by
                                        .map((p) => p.name)
                                        .join(', '),
                                })}
                            />
                        ) : null}
                    </SheetSection>
                ) : null}
                {preview.needs_approval ? (
                    <IconNote icon={Clock}>
                        {t('questions.needsApproval')}
                    </IconNote>
                ) : null}
                <IconNote icon={MessageSquareOff}>
                    {t('questions.noMessage')}
                </IconNote>
            </>
        );
        secondary = goBack;
        action = {
            testID: 'answer-add',
            icon: preview.needs_approval ? Send : BookPlus,
            label: t(
                review
                    ? 'questions.approve'
                    : preview.needs_approval
                      ? 'questions.send'
                      : 'questions.add',
            ),
            loading: change.isPending,
            onPress: () =>
                run(
                    review
                        ? { do: 'approve', answerId: review.id, check: preview }
                        : { do: 'answer', check: preview },
                ),
        };
    } else {
        const writer = waiting?.written_by?.name ?? t('questions.nobody');
        const openChat = () => {
            onClose();
            router.push(`/inbox/${q.conversation_id}`);
        };
        content = (
            <>
                {waiting ? (
                    <TintBox
                        tone="warning"
                        leading={<Avatar name={writer} size={38} />}
                        title={t('questions.writtenBy', { name: writer })}
                        note={[
                            review
                                ? t('questions.waitsYou')
                                : t('questions.waits'),
                            formatWhen(waiting.written_at, intl),
                        ].join(' · ')}
                    />
                ) : null}
                <SheetSection>
                    <SheetRow
                        testID="question-conversation"
                        leading={<HueIcon icon={MessagesSquare} hue="indigo" />}
                        title={t('questions.how')}
                        subtitle={t('questions.conversation')}
                        trailing={
                            <ArrowUpRight color={colors.primary} size={18} />
                        }
                        onPress={openChat}
                    />
                </SheetSection>
                {q.answer?.status === 'rejected' ? (
                    <Notice
                        tone="danger"
                        title={t('questions.rejectedBecause', {
                            reason: q.answer.reason || '–',
                        })}
                    />
                ) : null}
                {locked ? (
                    <SheetSection>
                        <Written
                            leading={
                                <HueBox
                                    icon={CircleHelp}
                                    hue="orange"
                                    size={34}
                                />
                            }
                            label={t('questions.question')}
                            text={waiting?.question || q.question}
                            strong
                        />
                        {waiting ? (
                            <Written
                                leading={
                                    <HueBox
                                        icon={MessageSquareText}
                                        hue="teal"
                                        size={34}
                                    />
                                }
                                label={t('questions.answerText')}
                                text={waiting.answer}
                            />
                        ) : null}
                    </SheetSection>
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
                        <IconNote icon={ShieldCheck}>
                            {t('questions.safe')}
                        </IconNote>
                        {review ? null : (
                            <View style={{ gap: spacing.sm }}>
                                <SheetText kind="heading">
                                    {t('questions.scope')}
                                </SheetText>
                                <View
                                    role="radiogroup"
                                    accessibilityLabel={t('questions.scope')}
                                    style={{
                                        flexDirection: 'row',
                                        flexWrap: 'wrap',
                                        gap: spacing.sm,
                                    }}
                                >
                                    <ForWhom
                                        testID="scope-general"
                                        icon={Globe}
                                        hue="teal"
                                        title={t('questions.general')}
                                        note={t('questions.generalHint')}
                                        on={!personal}
                                        onPress={() => setPersonal(false)}
                                    />
                                    <ForWhom
                                        testID="scope-customer"
                                        icon={User}
                                        hue="orange"
                                        title={t('questions.customer')}
                                        note={t('questions.customerShort')}
                                        on={personal}
                                        onPress={() => setPersonal(true)}
                                    />
                                </View>
                            </View>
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
                {mine || (manage && !waiting && !q.closed) ? (
                    <SheetActions>
                        {mine ? (
                            <SheetButton
                                plain
                                destructive
                                testID="answer-withdraw"
                                icon={Undo2}
                                label={t('questions.withdraw')}
                                onPress={() =>
                                    run({
                                        do: 'withdraw',
                                        answerId: waiting.id,
                                    })
                                }
                            />
                        ) : (
                            <SheetButton
                                plain
                                testID="question-close"
                                icon={Ban}
                                label={t('questions.noNeed')}
                                onPress={() => run({ do: 'close' })}
                            />
                        )}
                    </SheetActions>
                ) : null}
            </>
        );
        if (review)
            secondary = {
                testID: 'answer-reject',
                icon: X,
                label: t('questions.reject'),
                destructive: true,
                onPress: () => setRejecting(true),
            };
        if (personal)
            action = {
                testID: 'scope-conversation',
                icon: ArrowUpRight,
                label: t('questions.conversation'),
                onPress: openChat,
            };
        else if (!locked)
            action = {
                testID: 'answer-check',
                icon: ListChecks,
                label: t('questions.check'),
                disabled: !question.trim() || !answer.trim(),
                loading: check.isPending,
                onPress: () => {
                    setProblem(null);
                    check.mutate(
                        { question, answer },
                        {
                            onSuccess: setPreview,
                            onError: (err) => setProblem(errorMessage(t, err)),
                        },
                    );
                },
            };
        else if (q.closed && manage)
            action = {
                testID: 'question-close',
                icon: RotateCcw,
                label: t('questions.reopen'),
                loading: change.isPending,
                onPress: () => run({ do: 'reopen' }),
            };
    }
    const steps = !locked && !rejecting && !review;
    return (
        <NativeSheet
            testID="answer-sheet"
            visible
            size="full"
            icon={head.icon}
            iconTone={head.tone}
            title={head.title}
            subtitle={head.subtitle}
            headerRight={steps ? <Steps step={preview ? 2 : 1} /> : undefined}
            onClose={onClose}
            error={problem ?? undefined}
            action={action}
            secondaryAction={secondary}
        >
            <View style={{ gap: spacing.md }}>{content}</View>
        </NativeSheet>
    );
}

const WARNING_ICONS: Record<AnswerCheck['warnings'][number], LucideIcon> = {
    price: Banknote,
    date: CalendarClock,
    personal: UserRoundX,
};

/** Where you are: writing it, then a last look. */
function Steps({ step }: { step: 1 | 2 }) {
    const { t } = useI18n();
    const { colors } = useTheme();
    return (
        <View
            accessible
            accessibilityLabel={t('questions.step', { step })}
            style={{ flexDirection: 'row', gap: 4 }}
        >
            {[1, 2].map((x) => (
                <View
                    key={x}
                    style={{
                        width: 18,
                        height: 5,
                        borderRadius: 3,
                        backgroundColor:
                            x <= step ? colors.primary : colors.borderStrong,
                    }}
                />
            ))}
        </View>
    );
}

/** What is added, under what it is. */
function Written({
    leading,
    label,
    text,
    strong,
}: {
    leading: ReactNode;
    label: string;
    text: string;
    strong?: boolean;
}) {
    const { colors, spacing } = useTheme();
    return (
        <View style={{ flexDirection: 'row', gap: spacing.md, padding: 12 }}>
            {leading}
            <View style={{ flex: 1, gap: 2 }}>
                <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[systemType.footnote, { color: colors.textMuted }]}
                >
                    {label}
                </Text>
                <Text
                    selectable
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                        strong ? systemType.bodyStrong : systemType.callout,
                        { color: colors.text },
                    ]}
                >
                    {text}
                </Text>
            </View>
        </View>
    );
}

/** One of the two answers to "who is it for?". */
function ForWhom({
    icon,
    hue,
    title,
    note,
    on,
    onPress,
    testID,
}: {
    icon: LucideIcon;
    hue: OraHue;
    title: string;
    note: string;
    on: boolean;
    onPress: () => void;
    testID: string;
}) {
    const { colors, spacing } = useTheme();
    return (
        <Pressable
            testID={testID}
            role="radio"
            aria-checked={on}
            accessibilityLabel={`${title}, ${note}`}
            onPress={onPress}
            style={({ pressed }) => ({
                flexGrow: 1,
                flexShrink: 1,
                flexBasis: 145,
                gap: spacing.sm,
                padding: spacing.md,
                borderRadius: 16,
                borderWidth: 2,
                borderColor: on ? colors.primary : colors.sheetCard,
                backgroundColor: colors.sheetCard,
                opacity: pressed ? 0.85 : 1,
            })}
        >
            <View
                style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                }}
            >
                <HueBox icon={icon} hue={hue} size={34} />
                <RadioMark selected={on} />
            </View>
            <View style={{ gap: 1 }}>
                <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                        systemType.subhead,
                        { color: colors.text, fontWeight: '600' },
                    ]}
                >
                    {title}
                </Text>
                <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[systemType.footnote, { color: colors.textMuted }]}
                >
                    {note}
                </Text>
            </View>
        </Pressable>
    );
}
