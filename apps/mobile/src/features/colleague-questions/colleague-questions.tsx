import { usePathname } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/design/theme';
import { OraLive } from '@/features/assistant/ora-icon';
import { useQuestionCount } from '@/features/team-questions/api';
import { useT } from '@/i18n/i18n';
import { MAX_FONT_SCALE, systemType } from '@/ui/kit';

import { useColleagueQuestions, useColleagueQuestionsLive } from './api';
import { forMe, type ColleagueQuestion } from './logic';
import { QuestionSheet } from './question-sheet';

/**
 * Colleagues' questions over every screen: a small button that says who
 * asks. It never opens by itself, so somebody who is typing goes on; a tap
 * opens the card.
 */
export function ColleagueQuestions() {
    const t = useT();
    const pathname = usePathname();
    const insets = useSafeAreaInsets();
    const { colors, spacing } = useTheme();
    // The AI's questions to the team have their button at the same place.
    const team = useQuestionCount() > 0;
    const waiting = forMe(useColleagueQuestions().data ?? NONE);
    const [open, setOpen] = useState<string | null>(null);
    // What the member typed, by question: nothing that happens drops it.
    const [drafts, setDrafts] = useState<Record<string, string>>({});
    useColleagueQuestionsLive();
    const next = waiting[0];
    const shown = waiting.find((q) => q.id === open);
    const thread = /^\/(inbox|assistant)\/[^/]+$/.test(pathname);
    if (!next) return null;
    const label =
        waiting.length > 1
            ? t('colleagueQuestions.count', { count: waiting.length })
            : t('colleagueQuestions.asks', { name: next.asker.name });
    const up = team ? 52 : 0;
    return (
        <>
            <Pressable
                testID="colleague-questions-pill"
                accessibilityRole="button"
                accessibilityLabel={label}
                onPress={() => setOpen(next.id)}
                style={({ pressed }) => ({
                    position: 'absolute',
                    right: spacing.md,
                    maxWidth: '80%',
                    // Above the tab bar; over a thread away from its composer.
                    ...(thread
                        ? { top: insets.top + 56 + up }
                        : { bottom: insets.bottom + 72 + up }),
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.xs,
                    minHeight: 44,
                    paddingHorizontal: spacing.md,
                    borderRadius: 22,
                    backgroundColor: colors.surfaceRaised,
                    borderWidth: 0.5,
                    borderColor: colors.border,
                    elevation: 6,
                    shadowColor: '#000',
                    shadowOpacity: 0.16,
                    shadowRadius: 12,
                    shadowOffset: { width: 0, height: 4 },
                    opacity: pressed ? 0.85 : 1,
                })}
            >
                <OraLive state="question" size={22} />
                <Text
                    numberOfLines={1}
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                        systemType.subhead,
                        { color: colors.text, flexShrink: 1 },
                    ]}
                >
                    {label}
                </Text>
            </Pressable>
            {shown ? (
                <QuestionSheet
                    key={shown.id}
                    q={shown}
                    draft={drafts[shown.id] ?? ''}
                    onDraft={(text) =>
                        setDrafts((d) => ({ ...d, [shown.id]: text }))
                    }
                    onClose={() => setOpen(null)}
                />
            ) : null}
        </>
    );
}

const NONE: ColleagueQuestion[] = [];
