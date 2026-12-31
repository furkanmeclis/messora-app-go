import { useRouter } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { Text, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import { MAX_FONT_SCALE, SheetButton, systemType, useToast } from '@/ui/kit';

import {
    useChangeColleagueQuestion,
    useColleagueQuestions,
    useSeeColleagueQuestions,
} from './api';
import { afterMessages, unread, type ColleagueQuestion } from './logic';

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
    const small = [systemType.footnote, { color: colors.textMuted }];
    return (
        <View
            testID={`my-colleague-question-${q.status}`}
            style={{
                marginTop: spacing.sm,
                padding: spacing.md,
                gap: spacing.xs,
                borderRadius: 14,
                backgroundColor: colors.surfaceSunken,
            }}
        >
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={small}>
                {t(`colleagueQuestions.mine.${q.status}`, { name })}
            </Text>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={small}>
                {`“${q.question}”`}
            </Text>
            {q.customer ? (
                <Text
                    role="link"
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[systemType.footnote, { color: colors.primary }]}
                    onPress={() =>
                        router.push(`/inbox/${q.customer!.conversation_id}`)
                    }
                >
                    {t('colleagueQuestions.about', { name: q.customer.name })}
                </Text>
            ) : null}
            {q.status === 'answered' ? (
                <Text
                    selectable
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[systemType.body, { color: colors.text }]}
                >
                    {q.answer}
                </Text>
            ) : null}
            {q.status === 'waiting' ? (
                <SheetButton
                    plain
                    testID="colleague-question-withdraw"
                    label={t('colleagueQuestions.withdraw')}
                    loading={change.isPending}
                    onPress={() => run('withdraw')}
                />
            ) : null}
            {q.status === 'unknown' && q.suggested ? (
                <>
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[systemType.body, { color: colors.text }]}
                    >
                        {t('colleagueQuestions.suggests', {
                            name,
                            other: q.suggested.name,
                        })}
                    </Text>
                    {q.customer && q.suggested.sees_customer === false ? (
                        <Text
                            maxFontSizeMultiplier={MAX_FONT_SCALE}
                            style={small}
                        >
                            {t('colleagueQuestions.withoutCustomer', {
                                name: q.suggested.name,
                            })}
                        </Text>
                    ) : null}
                    <SheetButton
                        testID="colleague-question-forward"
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
