import { useRouter } from 'expo-router';
import { EyeOff, MessageSquareReply, Undo2 } from 'lucide-react-native';
import { useEffect, useMemo } from 'react';
import { Text, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useTheme } from '@/design/theme';
import {
    AboutLink,
    IconNote,
    OraAsks,
    TintBox,
    Words,
} from '@/features/assistant/ask-parts';
import { useT } from '@/i18n/i18n';
import {
    Avatar,
    MAX_FONT_SCALE,
    Pill,
    SheetButton,
    systemType,
    useToast,
} from '@/ui/kit';

import {
    useChangeColleagueQuestion,
    useColleagueQuestions,
    useSeeColleagueQuestions,
} from './api';
import { afterMessages, unread, type ColleagueQuestion } from './logic';
import { STATUS } from './status';

const NONE: ColleagueQuestion[] = [];

/** The member's own questions in a chat, by the message they follow. */
export function useQuestionsOfChat(
    thread: string | null | undefined,
    messages: readonly { id: string; created_at: string }[],
    running: boolean,
) {
    const query = useColleagueQuestions(thread ?? undefined);
    const list = thread ? (query.data ?? NONE) : NONE;
    const { refetch } = query;
    // An approved question is sent during a run.
    useEffect(() => {
        if (thread && !running) void refetch();
    }, [thread, running, refetch]);
    const { mutate: see } = useSeeColleagueQuestions();
    const news = unread(list).length > 0;
    useEffect(() => {
        if (thread && news) see(thread);
    }, [thread, news, see]);
    return useMemo(() => afterMessages(list, messages), [list, messages]);
}

/** One of them, and how it ended. */
export function MyQuestion({ q }: { q: ColleagueQuestion }) {
    const t = useT();
    const toast = useToast();
    const router = useRouter();
    const { colors, spacing } = useTheme();
    const change = useChangeColleagueQuestion(q.id);
    const name = q.colleague.name;
    const run = (what: 'withdraw' | 'forward') =>
        change.mutate(
            { do: what },
            { onError: (err) => toast.show(errorMessage(t, err), 'error') },
        );
    const look = STATUS[q.status];
    return (
        <View
            testID={`my-colleague-question-${q.status}`}
            style={{
                marginTop: spacing.sm,
                padding: spacing.md,
                gap: spacing.md,
                borderRadius: 18,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.surface,
            }}
        >
            <View
                accessible
                accessibilityLabel={t(`colleagueQuestions.mine.${q.status}`, {
                    name,
                })}
                style={{
                    flexDirection: 'row',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    gap: spacing.sm,
                }}
            >
                <Avatar name={name} size={34} />
                <Text
                    numberOfLines={2}
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                        systemType.bodyStrong,
                        {
                            color: colors.text,
                            flexGrow: 1,
                            flexShrink: 1,
                            flexBasis: 90,
                        },
                    ]}
                >
                    {name}
                </Text>
                <View>
                    <Pill
                        icon={look.icon}
                        tone={look.tone}
                        label={t(`colleagueQuestions.status.${q.status}`)}
                    />
                </View>
            </View>
            <Words
                tone="ours"
                text={q.question}
                who={t('colleagueQuestions.yours')}
            />
            {q.customer ? (
                <View style={{ alignItems: 'flex-end' }}>
                    <AboutLink
                        name={q.customer.name}
                        label={t('colleagueQuestions.about', {
                            name: q.customer.name,
                        })}
                        onPress={() =>
                            router.push(`/inbox/${q.customer!.conversation_id}`)
                        }
                    />
                </View>
            ) : null}
            {q.status === 'answered' ? (
                <Words
                    selectable
                    tone="answer"
                    text={q.answer}
                    who={name}
                    name={name}
                    icon={
                        <View style={{ paddingTop: 2 }}>
                            <MessageSquareReply
                                color={colors.onSuccessSoft}
                                size={17}
                            />
                        </View>
                    }
                />
            ) : null}
            {q.status === 'waiting' ? (
                <View
                    style={{
                        flexDirection: 'row',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        gap: spacing.sm,
                    }}
                >
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.footnote,
                            {
                                color: colors.textMuted,
                                flexGrow: 1,
                                flexShrink: 1,
                                flexBasis: 130,
                            },
                        ]}
                    >
                        {t('colleagueQuestions.here')}
                    </Text>
                    {/* A small button at the end, only as wide as its text. */}
                    <SheetButton
                        plain
                        fit
                        size="compact"
                        style={{ alignSelf: 'center', marginLeft: 'auto' }}
                        icon={Undo2}
                        testID="colleague-question-withdraw"
                        label={t('colleagueQuestions.withdrawShort')}
                        accessibilityLabel={t('colleagueQuestions.withdraw')}
                        loading={change.isPending}
                        onPress={() => run('withdraw')}
                    />
                </View>
            ) : null}
            {q.status === 'unknown' && q.suggested ? (
                <>
                    <TintBox
                        tone="warning"
                        leading={<Avatar name={q.suggested.name} size={34} />}
                        title={t('colleagueQuestions.suggests', {
                            name,
                            other: q.suggested.name,
                        })}
                    />
                    {q.customer && q.suggested.sees_customer === false ? (
                        <IconNote icon={EyeOff}>
                            {t('colleagueQuestions.withoutCustomer', {
                                name: q.suggested.name,
                            })}
                        </IconNote>
                    ) : null}
                    <SheetButton
                        testID="colleague-question-forward"
                        leading={<OraAsks size={24} />}
                        label={t('colleagueQuestions.askOther', {
                            name: q.suggested.name,
                        })}
                        loading={change.isPending}
                        onPress={() => run('forward')}
                    />
                </>
            ) : null}
        </View>
    );
}
