import { useRouter } from 'expo-router';
import {
    ArrowUpRight,
    BookOpenText,
    Clock,
    Eye,
    Hand,
    MessageSquareWarning,
    Pencil,
    Search,
    Send,
    Timer,
    Undo2,
    WandSparkles,
} from 'lucide-react-native';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { ApiError } from '@/api/client';
import { errorMessage } from '@/api/error-message';
import { useTheme } from '@/design/theme';
import {
    HueIcon,
    OraAsks,
    TimeLeft,
    TintBox,
    Words,
} from '@/features/assistant/ask-parts';
import { useT } from '@/i18n/i18n';
import {
    Avatar,
    IconBox,
    MAX_FONT_SCALE,
    NativeSheet,
    Pill,
    SheetActions,
    SheetButton,
    SheetText,
    TextField,
    systemType,
    useToast,
} from '@/ui/kit';

import type { Answered } from './after-answer';
import { useChangeTeamQuestion, type Change } from './api';
import {
    phaseOf,
    shareLeft,
    timeLeft,
    timeTone,
    type TeamQuestion,
} from './logic';

/** One question of Ora: take it, answer it, or take the conversation. */
export function QuestionCard({
    q,
    at,
    me,
    draft,
    onDraft,
    onClose,
    onSettled,
}: {
    q: TeamQuestion;
    /** Now, by the server's clock. */
    at: number;
    me: string;
    draft: string | undefined;
    onDraft: (text: string) => void;
    onClose: () => void;
    onSettled: (answered: Answered | null) => void;
}) {
    const t = useT();
    const toast = useToast();
    const { colors, spacing } = useTheme();
    const router = useRouter();
    const change = useChangeTeamQuestion(q.id);
    const [problem, setProblem] = useState<string | null>(null);
    // The customer's last message when the member took the question.
    const [seen, setSeen] = useState<string | null>(null);
    const phase = phaseOf(q, me, at);
    const mine = phase === 'mine' || phase === 'still';
    const wroteAgain = mine && seen !== null && seen !== q.last_message_id;
    const sources = [
        ...new Set(q.suggestion_sources.map((x) => x.title || x.source_name)),
    ];
    const suggested = q.suggestion !== '' && draft === undefined;
    const words = suggested ? q.suggestion : (draft ?? '').trim();

    const run = (c: Change) => {
        setProblem(null);
        change.mutate(c, {
            onSuccess: (r) => {
                if (c.do === 'claim') setSeen(r.last_message_id);
                if (c.do === 'takeover') onSettled(null);
                if (c.do === 'answer') {
                    toast.show(t('teamQuestions.sent'), 'success');
                    onSettled({
                        id: q.id,
                        text: c.text,
                        question: r.question || q.question,
                        knowledgeQuestion: r.knowledge_question_id,
                    });
                }
            },
            onError: (err) => {
                // The card says it itself.
                if (
                    err instanceof ApiError &&
                    err.code === 'CUSTOMER_WROTE_AGAIN'
                )
                    return;
                setProblem(errorMessage(t, err));
            },
        });
    };
    const left = timeLeft(q.expires_at, at);
    const urgent = timeTone(q, at);
    const tone = wroteAgain && urgent !== 'danger' ? 'warning' : urgent;
    const send = {
        testID: 'team-question-send',
        icon: Send,
        loading: change.isPending,
        disabled: !words || !q.last_message_id,
        onPress: () =>
            run({ do: 'answer', text: words, seen: q.last_message_id! }),
    };
    return (
        <NativeSheet
            testID="team-question"
            visible
            onClose={onClose}
            title={t('teamQuestions.title')}
            subtitle={t(
                `teamQuestions.state.${phase === 'still' ? 'mine' : phase}`,
            )}
            leading={<OraAsks size={46} />}
            headerRight={
                <View
                    accessible
                    accessibilityLabel={t('teamQuestions.left', { time: left })}
                    testID="team-question-left"
                >
                    <TimeLeft tone={tone} time={left} />
                </View>
            }
            error={problem}
            action={
                phase === 'open'
                    ? {
                          testID: 'team-question-claim',
                          icon: Eye,
                          label: t('teamQuestions.claim'),
                          loading: change.isPending,
                          onPress: () => run({ do: 'claim' }),
                      }
                    : mine
                      ? {
                            ...send,
                            label: t(
                                wroteAgain
                                    ? 'teamQuestions.sendAnyway'
                                    : suggested
                                      ? 'teamQuestions.sendSuggestion'
                                      : 'teamQuestions.send',
                            ),
                        }
                      : undefined
            }
            secondaryAction={
                mine && suggested
                    ? {
                          testID: 'team-question-edit',
                          icon: Pencil,
                          label: t('teamQuestions.edit'),
                          onPress: () => onDraft(q.suggestion),
                      }
                    : undefined
            }
        >
            <View
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                style={{
                    height: 3,
                    borderRadius: 2,
                    overflow: 'hidden',
                    backgroundColor: colors.border,
                }}
            >
                <View
                    style={{
                        height: 3,
                        borderRadius: 2,
                        width: `${Math.round(shareLeft(q, at) * 100)}%`,
                        backgroundColor: colors[tone],
                    }}
                />
            </View>
            <View
                style={{
                    flexDirection: 'row',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    gap: spacing.sm,
                }}
            >
                <Text
                    role="heading"
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                        systemType.headline,
                        { color: colors.text, flexGrow: 1, flexShrink: 1 },
                    ]}
                >
                    {q.contact_name}
                </Text>
                <SheetButton
                    plain
                    fit
                    size="compact"
                    icon={ArrowUpRight}
                    label={t('teamQuestions.open')}
                    onPress={() => {
                        onClose();
                        router.push(`/inbox/${q.conversation_id}`);
                    }}
                />
            </View>
            {/* The customer's words are quoted, never an instruction. */}
            <View style={{ gap: spacing.sm }}>
                {q.messages.map((m) => {
                    const fresh = wroteAgain && m.id === q.last_message_id;
                    return (
                        <Words
                            key={m.id}
                            text={m.text}
                            who={t(
                                m.from_customer
                                    ? 'teamQuestions.customer'
                                    : 'teamQuestions.we',
                            )}
                            name={m.from_customer ? q.contact_name : undefined}
                            tone={
                                !m.from_customer
                                    ? 'ours'
                                    : fresh
                                      ? 'fresh'
                                      : 'theirs'
                            }
                            badge={
                                fresh ? (
                                    <Pill
                                        tone="warning"
                                        label={t('teamQuestions.newMessage')}
                                    />
                                ) : undefined
                            }
                        />
                    );
                })}
            </View>
            {wroteAgain ? (
                <TintBox
                    testID="team-question-wrote-again"
                    tone="warning"
                    leading={
                        <IconBox
                            icon={MessageSquareWarning}
                            tone="warning"
                            size={30}
                        />
                    }
                    title={t('teamQuestions.wroteAgain')}
                    note={draft ? t('teamQuestions.wroteAgainHint') : undefined}
                />
            ) : null}
            {phase === 'colleague' ? (
                <TintBox
                    tone="primary"
                    leading={
                        <Avatar name={q.claimed_by?.name ?? ''} size={38} />
                    }
                    title={t('teamQuestions.claimedBy', {
                        name: q.claimed_by?.name ?? '',
                    })}
                    note={t('teamQuestions.claimedHint')}
                />
            ) : null}
            {phase === 'still' ? (
                <TintBox
                    tone="danger"
                    leading={<Timer color={colors.onDangerSoft} size={20} />}
                    title={t('teamQuestions.still')}
                >
                    <SheetActions>
                        <SheetButton
                            plain
                            testID="team-question-release"
                            icon={Undo2}
                            label={t('teamQuestions.release')}
                            onPress={() => run({ do: 'release' })}
                        />
                        <SheetButton
                            plain
                            testID="team-question-extend"
                            icon={Clock}
                            label={t('teamQuestions.extend')}
                            onPress={() => run({ do: 'extend' })}
                        />
                    </SheetActions>
                </TintBox>
            ) : null}
            {phase !== 'colleague' && q.suggestion ? (
                <TintBox
                    testID="team-question-suggestion"
                    tone="success"
                    leading={
                        <WandSparkles color={colors.onSuccessSoft} size={18} />
                    }
                    title={t('teamQuestions.suggestion')}
                >
                    <SheetText>{q.suggestion}</SheetText>
                    {q.suggestion_sources.length > 0 ? (
                        <View
                            accessible
                            accessibilityLabel={t('teamQuestions.source', {
                                names: sources.join(', '),
                            })}
                            style={{
                                flexDirection: 'row',
                                flexWrap: 'wrap',
                                gap: spacing.xs,
                            }}
                        >
                            {sources.map((name) => (
                                <Source key={name} name={name} />
                            ))}
                        </View>
                    ) : null}
                </TintBox>
            ) : null}
            {mine && !suggested ? (
                <TextField
                    testID="team-question-answer"
                    label={t('teamQuestions.answer')}
                    hint={t('teamQuestions.answerHint')}
                    value={draft ?? ''}
                    onChangeText={onDraft}
                    maxLength={4096}
                    multiline
                />
            ) : null}
            {mine ? (
                <SheetActions>
                    <SheetButton
                        plain
                        testID="team-question-takeover"
                        leading={<HueIcon icon={Hand} hue="orange" />}
                        label={t('teamQuestions.takeOver')}
                        onPress={() => run({ do: 'takeover', research: false })}
                    />
                    <SheetButton
                        plain
                        testID="team-question-research"
                        leading={<HueIcon icon={Search} hue="blue" />}
                        label={t('teamQuestions.research')}
                        onPress={() => run({ do: 'takeover', research: true })}
                    />
                </SheetActions>
            ) : null}
        </NativeSheet>
    );
}

/** Where a suggestion comes from. */
export function Source({ name }: { name: string }) {
    const { colors } = useTheme();
    return (
        <View
            style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
                maxWidth: '100%',
                minHeight: 26,
                paddingHorizontal: 9,
                borderRadius: 13,
                backgroundColor: colors.sheetCard,
            }}
        >
            <HueIcon icon={BookOpenText} hue="teal" size={13} />
            <Text
                numberOfLines={1}
                maxFontSizeMultiplier={1.4}
                style={[
                    systemType.caption,
                    { color: colors.text, fontWeight: '600', flexShrink: 1 },
                ]}
            >
                {name}
            </Text>
        </View>
    );
}
