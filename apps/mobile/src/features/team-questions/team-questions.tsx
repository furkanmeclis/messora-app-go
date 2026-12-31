import { usePathname } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useMe } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { OraLive } from '@/features/assistant/ora-icon';
import { useT } from '@/i18n/i18n';
import { MAX_FONT_SCALE, systemType, useToast } from '@/ui/kit';

import { AfterAnswer, type Answered } from './after-answer';
import {
    useReadTeamQuestion,
    useTeamQuestions,
    useTeamQuestionsLive,
} from './api';
import { clockOffset, first, waiting, type TeamQuestion } from './logic';
import { QuestionCard } from './question-card';

/**
 * The AI's questions to the team, over every screen: a small button with
 * their number. It never opens by itself, so somebody who is typing goes on;
 * a tap opens the card.
 */
export function TeamQuestions() {
    const t = useT();
    const toast = useToast();
    const pathname = usePathname();
    const insets = useSafeAreaInsets();
    const { colors, spacing } = useTheme();
    const me = useMe().data?.user.id ?? '';
    const read = useReadTeamQuestion();
    const { data, dataUpdatedAt } = useTeamQuestions();
    const list = data ?? NONE;
    const [open, setOpen] = useState(false);
    const [answered, setAnswered] = useState<Answered | null>(null);
    // What the member typed, by question: nothing that happens drops it.
    const [drafts, setDrafts] = useState<Record<string, string>>({});
    const [now, setNow] = useState(() => Date.now());
    const settledHere = useRef(new Set<string>());
    useTeamQuestionsLive(list.length > 0);

    useEffect(() => {
        if (list.length === 0) return;
        const id = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(id);
    }, [list.length]);

    // Somebody else settled one the member saw: say who.
    const known = useRef<TeamQuestion[]>([]);
    useEffect(() => {
        const gone = known.current.filter(
            (q) =>
                !list.some((x) => x.id === q.id) &&
                !settledHere.current.has(q.id),
        );
        known.current = list;
        for (const q of gone)
            void read(q.id)
                .then((x) => {
                    if (x.answered_by && x.answered_by.id !== me)
                        toast.show(
                            t('teamQuestions.settledBy', {
                                name: x.answered_by.name,
                            }),
                            'success',
                        );
                    else if (x.status === 'handed_over')
                        toast.show(t('teamQuestions.handedOver'));
                })
                .catch(() => undefined);
        // Only a new answer of the server counts.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [list]);

    const at = list[0] ? now + clockOffset(list[0], dataUpdatedAt) : now;
    const there = waiting(list, at);
    const q = first(there, me, at);
    const close = useCallback(() => {
        setOpen(false);
        setAnswered(null);
    }, []);
    const thread = /^\/(inbox|assistant)\/[^/]+$/.test(pathname);
    return (
        <>
            {q ? (
                <Pressable
                    testID="team-questions-pill"
                    accessibilityRole="button"
                    accessibilityLabel={`${t('teamQuestions.title')}, ${t('teamQuestions.count', { count: there.length })}`}
                    onPress={() => setOpen(true)}
                    style={({ pressed }) => ({
                        position: 'absolute',
                        right: spacing.md,
                        // Above the tab bar; over a thread away from its composer.
                        ...(thread
                            ? { top: insets.top + 56 }
                            : { bottom: insets.bottom + 72 }),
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
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[systemType.subhead, { color: colors.text }]}
                    >
                        {t('teamQuestions.count', { count: there.length })}
                    </Text>
                </Pressable>
            ) : null}
            {open && answered ? (
                <AfterAnswer
                    key={`after-${answered.id}`}
                    answered={answered}
                    onDone={close}
                />
            ) : open && q ? (
                <QuestionCard
                    key={q.id}
                    q={q}
                    at={at}
                    me={me}
                    draft={drafts[q.id]}
                    onDraft={(text) =>
                        setDrafts((d) => ({ ...d, [q.id]: text }))
                    }
                    onClose={close}
                    onSettled={(a) => {
                        settledHere.current.add(q.id);
                        if (a) setAnswered(a);
                        else close();
                    }}
                />
            ) : null}
        </>
    );
}

const NONE: TeamQuestion[] = [];
