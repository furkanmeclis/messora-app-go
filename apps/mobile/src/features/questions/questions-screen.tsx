import { Stack, useLocalSearchParams } from 'expo-router';
import {
    Ban,
    CircleDot,
    Clock,
    Info,
    MessageCircleQuestion,
    X,
    type LucideIcon,
} from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { softColors, type Hue } from '@/design/color';
import { useTheme } from '@/design/theme';
import { colorOf, optionHue, type OraHue } from '@/features/assistant/look';
import { OraLive, OraMono } from '@/features/assistant/ora-icon';
import { HueBox } from '@/features/assistant/parts';
import { formatWhen } from '@/features/notifications/center';
import { useI18n } from '@/i18n/i18n';
import {
    ChipBar,
    FilterChip,
    IconTap,
    MAX_FONT_SCALE,
    NativeList,
    NativeSheet,
    Pill,
    SheetText,
    hasLargeTitle,
    searchBarOptions,
    systemType,
} from '@/ui/kit';

import { AnswerSheet } from './answer-sheet';
import { SHOWN, useQuestions, type Question, type Shown } from './api';

const SHOW_LOOK: Record<Shown, { icon: LucideIcon; hue: Hue }> = {
    open: { icon: CircleDot, hue: 'orange' },
    waiting: { icon: Clock, hue: 'violet' },
    closed: { icon: Ban, hue: 'blue' },
};

/**
 * What customers asked and Ora could not answer, most asked first. A tap
 * opens the question to answer it, or to approve a colleague's answer.
 */
export function QuestionsScreen() {
    const { t } = useI18n();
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
    const [about, setAbout] = useState(false);
    const [open, setOpen] = useState<Question | null>(null);
    const list = useQuestions(show, search);
    // A question of the night summary opens once its list is here.
    const [asked, setAsked] = useState(answer);
    if (asked && list.data) {
        const q = list.data.find((x) => x.question === asked);
        setAsked(undefined);
        if (q) setOpen(q);
    }
    const most = Math.max(1, ...(list.data ?? []).map((q) => q.asked));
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
                separatorInset={null}
                query={list}
                data={list.data ?? []}
                keyExtractor={(q) => q.id}
                header={
                    <View
                        style={{ gap: spacing.sm, paddingVertical: spacing.xs }}
                    >
                        <ChipBar label={t('questions.showLabel')}>
                            {SHOWN.map((x) => (
                                <FilterChip
                                    key={x}
                                    testID={`questions-${x}`}
                                    icon={SHOW_LOOK[x].icon}
                                    hue={SHOW_LOOK[x].hue}
                                    label={t(`questions.show.${x}`)}
                                    // Only the open list's number is known.
                                    count={
                                        show === x &&
                                        !search &&
                                        !list.isPlaceholderData
                                            ? list.data?.length
                                            : undefined
                                    }
                                    selected={show === x}
                                    onPress={() => setShow(x)}
                                />
                            ))}
                        </ChipBar>
                        <View
                            style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                gap: spacing.md,
                                marginHorizontal: spacing.lg,
                                paddingLeft: spacing.md,
                                paddingVertical: spacing.sm,
                                borderRadius: 16,
                                backgroundColor: colors.primarySoft,
                            }}
                        >
                            <OraLive state="question" size={30} />
                            <View style={{ flex: 1, gap: 1 }}>
                                <Text
                                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                                    style={[
                                        systemType.subhead,
                                        {
                                            color: colors.onPrimarySoft,
                                            fontWeight: '600',
                                        },
                                    ]}
                                >
                                    {t('questions.banner')}
                                </Text>
                                <Text
                                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                                    style={[
                                        systemType.footnote,
                                        { color: colors.onPrimarySoft },
                                    ]}
                                >
                                    {t('questions.noMessage')}
                                </Text>
                            </View>
                            <IconTap
                                testID="questions-about"
                                icon={Info}
                                label={t('questions.about')}
                                onPress={() => setAbout(true)}
                            />
                        </View>
                    </View>
                }
                empty={{
                    icon: MessageCircleQuestion,
                    title: t(`questions.empty.${show}`),
                }}
                renderItem={({ item: q, index }) => (
                    <QuestionRow
                        q={q}
                        hue={optionHue(index)}
                        share={q.asked / most}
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
            <NativeSheet
                testID="questions-about-sheet"
                visible={about}
                onClose={() => setAbout(false)}
                icon={Info}
                title={t('questions.about')}
            >
                <SheetText>{t('questions.hint')}</SheetText>
            </NativeSheet>
        </>
    );
}

/** One question: how often it was asked, as words and as a bar. */
function QuestionRow({
    q,
    hue,
    share,
    onPress,
}: {
    q: Question;
    hue: OraHue;
    /** How often, next to the most asked one (0–1). */
    share: number;
    onPress: () => void;
}) {
    const { t, intl } = useI18n();
    const { colors, spacing, scheme } = useTheme();
    const times = t('questions.times', { count: q.asked });
    const when = formatWhen(q.last_asked_at, intl);
    const names = q.profiles.map((p) => p.name);
    const status =
        q.answer?.status === 'pending'
            ? ({
                  icon: Clock,
                  tone: 'warning',
                  label: t('questions.waits'),
              } as const)
            : q.answer?.status === 'rejected'
              ? ({
                    icon: X,
                    tone: 'danger',
                    label: t('questions.refusedShort'),
                } as const)
              : null;
    return (
        <Pressable
            testID="question-row"
            role="button"
            accessibilityLabel={[
                q.question,
                times,
                when,
                ...names,
                status?.label,
            ]
                .filter(Boolean)
                .join(', ')}
            onPress={onPress}
            style={({ pressed }) => ({
                flexDirection: 'row',
                gap: spacing.md,
                paddingLeft: spacing.lg,
                backgroundColor: pressed ? colors.surfaceSunken : undefined,
            })}
        >
            <View style={{ paddingTop: spacing.md }}>
                <HueBox icon={MessageCircleQuestion} hue={hue} size={42} />
            </View>
            <View
                style={{
                    flex: 1,
                    gap: 5,
                    paddingVertical: spacing.md,
                    paddingRight: spacing.lg,
                    borderBottomWidth: 0.5,
                    borderColor: colors.border,
                }}
            >
                <Text
                    numberOfLines={3}
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[systemType.bodyStrong, { color: colors.text }]}
                >
                    {q.question}
                </Text>
                <View
                    style={{
                        flexDirection: 'row',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        columnGap: spacing.md,
                        rowGap: 4,
                    }}
                >
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.footnote,
                            { color: colors.text, fontWeight: '600' },
                        ]}
                    >
                        {times}
                    </Text>
                    <View
                        style={{
                            width: 70,
                            height: 5,
                            borderRadius: 3,
                            backgroundColor: colors.surfaceSunken,
                        }}
                    >
                        <View
                            style={{
                                width: `${Math.max(8, Math.round(share * 100))}%`,
                                height: 5,
                                borderRadius: 3,
                                backgroundColor: softColors(
                                    colorOf(hue),
                                    scheme,
                                ).fg,
                            }}
                        />
                    </View>
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.footnote,
                            { color: colors.textMuted, marginLeft: 'auto' },
                        ]}
                    >
                        {when}
                    </Text>
                </View>
                {names.length > 0 || status ? (
                    <View
                        style={{
                            flexDirection: 'row',
                            flexWrap: 'wrap',
                            alignItems: 'center',
                            columnGap: spacing.sm,
                            rowGap: 4,
                        }}
                    >
                        {names.map((name, i) => (
                            <View
                                key={i}
                                style={{
                                    flexDirection: 'row',
                                    alignItems: 'center',
                                    gap: 4,
                                    maxWidth: '100%',
                                }}
                            >
                                <OraMono color={colors.primary} size={14} />
                                <Text
                                    numberOfLines={1}
                                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                                    style={[
                                        systemType.footnote,
                                        {
                                            color: colors.textMuted,
                                            flexShrink: 1,
                                        },
                                    ]}
                                >
                                    {name}
                                </Text>
                            </View>
                        ))}
                        {status ? (
                            <View style={{ marginLeft: 'auto' }}>
                                <Pill {...status} />
                            </View>
                        ) : null}
                    </View>
                ) : null}
            </View>
        </Pressable>
    );
}
