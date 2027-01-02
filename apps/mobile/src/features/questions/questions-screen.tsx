import { Stack, useLocalSearchParams } from 'expo-router';
import { MessageCircleQuestion } from 'lucide-react-native';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { useTheme } from '@/design/theme';
import { formatWhen } from '@/features/notifications/center';
import { useI18n } from '@/i18n/i18n';
import {
    Cell,
    ChipBar,
    FilterChip,
    MAX_FONT_SCALE,
    NativeList,
    Pill,
    hasLargeTitle,
    searchBarOptions,
    systemType,
} from '@/ui/kit';

import { AnswerSheet } from './answer-sheet';
import { SHOWN, useQuestions, type Question, type Shown } from './api';

/**
 * What customers asked and the AI could not answer, most asked first. A tap
 * opens the question to answer it, or to approve a colleague's answer.
 */
export function QuestionsScreen() {
    const { t, intl } = useI18n();
    const { colors, spacing } = useTheme();
    const { show: wanted, answer } = useLocalSearchParams<{
        show?: string;
        /** The words of a question to answer right away. */
        answer?: string;
    }>();
    const [show, setShow] = useState<Shown>(
        SHOWN.find((x) => x === wanted) ?? 'open',
    );
    const [search, setSearch] = useState('');
    const [open, setOpen] = useState<Question | null>(null);
    const list = useQuestions(show, search);
    // A question of the night summary opens once its list is here.
    const [asked, setAsked] = useState(answer);
    if (asked && list.data) {
        const q = list.data.find((x) => x.question === asked);
        setAsked(undefined);
        if (q) setOpen(q);
    }
    return (
        <>
            <Stack.Screen
                options={{
                    title: t('questions.title'),
                    headerLargeTitle: hasLargeTitle(t('questions.title')),
                    headerSearchBarOptions: {
                        ...searchBarOptions({
                            placeholder: t('questions.search'),
                            onChange: (text) => {
                                if (!text) setSearch('');
                            },
                            onCancel: () => setSearch(''),
                        }),
                        onSearchButtonPress: (e: {
                            nativeEvent: { text: string };
                        }) => setSearch(e.nativeEvent.text.trim()),
                    },
                }}
            />
            <NativeList
                testID="questions-list"
                query={list}
                data={list.data ?? []}
                keyExtractor={(q) => q.id}
                header={
                    <View style={{ gap: spacing.xs, paddingTop: spacing.xs }}>
                        <Text
                            maxFontSizeMultiplier={MAX_FONT_SCALE}
                            style={[
                                systemType.footnote,
                                {
                                    color: colors.textMuted,
                                    paddingHorizontal: spacing.lg,
                                },
                            ]}
                        >
                            {t('questions.hint')}
                        </Text>
                        <ChipBar label={t('questions.showLabel')}>
                            {SHOWN.map((x) => (
                                <FilterChip
                                    key={x}
                                    testID={`questions-${x}`}
                                    label={t(`questions.show.${x}`)}
                                    selected={show === x}
                                    onPress={() => setShow(x)}
                                />
                            ))}
                        </ChipBar>
                    </View>
                }
                empty={{
                    icon: MessageCircleQuestion,
                    title: t(`questions.empty.${show}`),
                }}
                renderItem={({ item: q }) => (
                    <Cell
                        testID="question-row"
                        title={q.question}
                        subtitle={[
                            t('questions.times', { count: q.asked }),
                            formatWhen(q.last_asked_at, intl),
                            ...q.profiles.map((p) => p.name),
                        ].join(' · ')}
                        accessories={
                            q.answer ? (
                                <Pill
                                    label={t(
                                        q.answer.status === 'pending'
                                            ? 'questions.waits'
                                            : 'questions.refused',
                                    )}
                                    tone={
                                        q.answer.status === 'pending'
                                            ? 'warning'
                                            : 'danger'
                                    }
                                />
                            ) : undefined
                        }
                        onPress={() => setOpen(q)}
                    />
                )}
            />
            {open ? (
                <AnswerSheet
                    key={open.id}
                    question={open}
                    onClose={() => setOpen(null)}
                />
            ) : null}
        </>
    );
}
