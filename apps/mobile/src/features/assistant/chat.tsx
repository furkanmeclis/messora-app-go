import { FlashList } from '@shopify/flash-list';
import * as Clipboard from 'expo-clipboard';
import { CircleAlert, Copy } from 'lucide-react-native';
import {
    createContext,
    forwardRef,
    useContext,
    useEffect,
    useRef,
    useState,
} from 'react';
import {
    Platform,
    Pressable,
    Text,
    View,
    type ScrollViewProps,
} from 'react-native';
import {
    KeyboardChatScrollView,
    KeyboardGestureArea,
    type KeyboardChatScrollViewRef,
} from 'react-native-keyboard-controller';

import { useMe } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import {
    MyQuestion,
    useQuestionsOfChat,
} from '@/features/colleague-questions/my-questions';
import { assistantWorked, FeedbackInChat } from '@/features/feedback/in-chat';
import { useI18n, useT } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/translate';
import { OfflineBanner } from '@/ui/error-boundary';
import {
    MAX_FONT_SCALE,
    Notice,
    StateView,
    systemType,
    useToast,
} from '@/ui/kit';
import { MarkdownView } from '@/ui/markdown';

import { useAssistantInfo } from './api';
import { blocksOf } from './approval';
import { ApprovalCard } from './approval-card';
import { Composer, FloatingLayer } from './composer';
import { PreparedFile, SentFiles } from './files';
import { takeFirst } from './first-message';
import {
    KNOWN_ERRORS,
    messageText,
    firstSix,
    suggestionsFor,
    type AssistantFile,
    type AssistantInfo,
    type AssistantMessage,
    type AssistantPart,
    type SuggestionKey,
} from './logic';
import { OraLive } from './ora-icon';
import { chatFacts, NO_FACTS, oraState, type OraState } from './ora-state';
import { QuestionPart } from './question';
import { DecidedRow, Steps } from './steps';
import { suggestionPrompt, Suggestions } from './suggestions';
import { useAssistantChat } from './use-chat';
import { ChartPart, TablePart } from './views';

function MessageView({
    message,
    ora,
    streaming,
    busy,
    onDecide,
    onAnswer,
}: {
    message: AssistantMessage;
    /** What Ora does now, on the newest answer. */
    ora?: OraState;
    streaming: boolean;
    busy: boolean;
    onDecide: (callId: string, approve: boolean) => void;
    onAnswer: (questionId: string, optionIds: string[], other: string) => void;
}) {
    const { t, intl } = useI18n();
    const toast = useToast();
    const { colors, spacing } = useTheme();
    const mine = message.role === 'user';
    if (mine) {
        const files = message.parts.flatMap((p) => (p.file ? [p.file] : []));
        const said = messageText(message);
        const bubble = said ? (
            <View
                testID="assistant-user-message"
                style={{
                    alignSelf: 'flex-end',
                    maxWidth: '85%',
                    backgroundColor: colors.primary,
                    borderRadius: 18,
                    borderBottomRightRadius: 6,
                    paddingHorizontal: 14,
                    paddingVertical: 8,
                }}
            >
                <Text
                    selectable
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[systemType.body, { color: colors.onPrimary }]}
                >
                    {said}
                </Text>
            </View>
        ) : null;
        return (
            <View style={{ gap: spacing.xs }}>
                <SentFiles files={files} />
                {bubble}
            </View>
        );
    }
    const text = messageText(message);
    const credits = message.usage?.credits ?? 0;
    const muted = {
        maxFontSizeMultiplier: MAX_FONT_SCALE,
        style: [systemType.footnote, { color: colors.textMuted }],
    };
    return (
        <View
            testID="assistant-answer"
            style={{ gap: spacing.sm, maxWidth: 720 }}
            accessibilityLiveRegion={streaming ? 'polite' : 'none'}
        >
            <View
                style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.xs,
                }}
            >
                <OraLive state={ora ?? 'idle'} size={22} />
                <Text
                    testID="assistant-ora"
                    accessibilityLabel={
                        ora && ora !== 'idle'
                            ? `${t('assistant.title')}, ${t(`assistant.state.${ora}`, { count: 1 })}`
                            : t('assistant.title')
                    }
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                        systemType.subhead,
                        { color: colors.text, fontWeight: '600' },
                    ]}
                >
                    {t('assistant.title')}
                </Text>
            </View>
            {message.parts.length === 0 && streaming ? (
                <Text {...muted}>{t('assistant.thinking')}</Text>
            ) : null}
            {blocksOf(message.parts).map((b) =>
                b.kind === 'steps' ? (
                    <Steps key={b.key} parts={b.parts} />
                ) : (
                    <PartView
                        key={b.key}
                        part={b.part}
                        busy={busy}
                        onDecide={onDecide}
                        onAnswer={onAnswer}
                    />
                ),
            )}
            {message.status === 'cancelled' ? (
                <Text {...muted}>{t('assistant.status.cancelled')}</Text>
            ) : null}
            {message.status === 'error' && message.error_code ? (
                <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[systemType.footnote, { color: colors.danger }]}
                >
                    {errorText(t, message.error_code)}
                </Text>
            ) : null}
            {!streaming && (text || credits > 0) ? (
                <View
                    style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: spacing.sm,
                        minHeight: 32,
                    }}
                >
                    {text ? (
                        <Pressable
                            role="button"
                            accessibilityLabel={t('assistant.copy')}
                            hitSlop={8}
                            onPress={() => {
                                void Clipboard.setStringAsync(text);
                                toast.show(t('assistant.copied'), 'success');
                            }}
                            style={{
                                width: 28,
                                height: 32,
                                justifyContent: 'center',
                            }}
                        >
                            <Copy color={colors.textMuted} size={16} />
                        </Pressable>
                    ) : null}
                    {credits > 0 ? (
                        <Text testID="assistant-credits" {...muted}>
                            {t('assistant.credits', {
                                credits: new Intl.NumberFormat(intl, {
                                    maximumFractionDigits: credits < 10 ? 1 : 0,
                                }).format(credits),
                            })}
                        </Text>
                    ) : null}
                </View>
            ) : null}
        </View>
    );
}

/** One part of an answer that is not a step of reading. */
function PartView({
    part: p,
    busy,
    onDecide,
    onAnswer,
}: {
    part: AssistantPart;
    busy: boolean;
    onDecide: (callId: string, approve: boolean) => void;
    onAnswer: (questionId: string, optionIds: string[], other: string) => void;
}) {
    if (p.type === 'tool')
        return p.state === 'pending' ? (
            <ApprovalCard part={p} busy={busy} onDecide={onDecide} />
        ) : (
            <DecidedRow part={p} />
        );
    if (p.type === 'chart' && p.chart) return <ChartPart chart={p.chart} />;
    if (p.type === 'table' && p.table) return <TablePart table={p.table} />;
    if (p.type === 'question' && p.question)
        return (
            <QuestionPart
                question={p.question}
                busy={busy}
                onAnswer={(ids, other) => onAnswer(p.id ?? '', ids, other)}
            />
        );
    if (p.type === 'file' && p.file) return <PreparedFile file={p.file} />;
    return p.text ? <MarkdownView source={p.text} /> : null;
}

function errorText(t: ReturnType<typeof useT>, code: string): string {
    return KNOWN_ERRORS.has(code)
        ? t(`assistant.errors.${code}` as MessageKey)
        : t('assistant.errors.generic');
}

/** Why the assistant cannot answer, without any purchase link. */
export function Unavailable({ info }: { info: AssistantInfo }) {
    const t = useT();
    const reason = info.reason ?? 'not_configured';
    return (
        <Notice
            testID="assistant-unavailable"
            tone="warning"
            icon={CircleAlert}
            title={t(`assistant.unavailable.${reason}.title` as MessageKey)}
            body={t(`assistant.unavailable.${reason}.body` as MessageKey)}
        />
    );
}

// The thread's scroll view lifts the answers with the keyboard (and follows
// the interactive swipe-down on iOS), as in the inbox's chat.
const ChatOffset = createContext(0);
const ChatScrollView = forwardRef<KeyboardChatScrollViewRef, ScrollViewProps>(
    function ChatScrollView(props, ref) {
        const offset = useContext(ChatOffset);
        return (
            <KeyboardChatScrollView
                ref={ref}
                {...props}
                offset={offset}
                keyboardLiftBehavior="always"
            />
        );
    },
);

/**
 * A chat with the assistant, laid out like the inbox's chat: the answers
 * on a FlashList that starts at the bottom and follows the stream, cards
 * with approve and deny for changes, suggested first questions, and the
 * message field floating over the answers and riding the keyboard. The list
 * goes on under the field and ends above it.
 * Without a thread id it starts a new chat on the first question and
 * reports the new id.
 */
export function AssistantChat({
    threadId,
    ask,
    onThreadCreated,
}: {
    threadId?: string;
    /** Asks this suggested question as soon as the assistant can answer. */
    ask?: SuggestionKey;
    onThreadCreated?: (id: string) => void;
}) {
    const t = useT();
    const me = useMe();
    const { colors, spacing } = useTheme();
    const info = useAssistantInfo();
    // Feedback may be asked for once Ora finished something, never
    // over a message that is being written.
    const draft = useRef('');
    const chat = useAssistantChat(threadId, onThreadCreated, () => {
        if (!draft.current.trim()) assistantWorked();
    });
    // What floats over the list: its height, and the safe area in it, which
    // the keyboard covers.
    const [floating, setFloating] = useState({ height: 120, inset: 0 });
    const available = info.data?.available ?? false;
    // What is being written, and its files, stay as they are.
    const suggest = (value: string) => {
        if (!chat.running && available) void chat.send(value);
    };

    const asked = useRef(false);
    const { send } = chat;
    useEffect(() => {
        if (!available || asked.current) return;
        asked.current = true;
        if (ask) void send(suggestionPrompt(t, ask));
        else if (!threadId) {
            // Written on Ora's tab.
            const first = takeFirst();
            if (first) void send(first.text, first.files);
        }
    }, [ask, available, send, t, threadId]);

    const suggestions = info.data
        ? firstSix(suggestionsFor(info.data.tools))
        : [];
    const firstName = me.data?.user.name?.split(' ')[0] ?? '';
    const messages = chat.live.messages;
    const questions = useQuestionsOfChat(threadId, messages, chat.running);
    const questionsKey = [...questions.values()]
        .flat()
        .map((q) => q.id + q.status)
        .join();
    const newest = messages.findLast((m) => m.role === 'assistant')?.id;
    const state = oraState({
        ...NO_FACTS,
        ...chatFacts({
            available: info.data ? info.data.available : null,
            running: chat.running,
            error: chat.live.error?.code ?? null,
            messages,
        }),
        done: chat.done,
    });

    const welcome = (
        <View style={{ gap: spacing.xl, paddingTop: spacing.xl }}>
            <View style={{ alignItems: 'center', gap: spacing.sm }}>
                <OraLive state={state} size={60} />
                <Text
                    role="heading"
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                        systemType.title,
                        { color: colors.text, textAlign: 'center' },
                    ]}
                >
                    {t('assistant.welcome.title', { name: firstName })}
                </Text>
                <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                        systemType.subhead,
                        {
                            color: colors.textMuted,
                            textAlign: 'center',
                            maxWidth: 340,
                        },
                    ]}
                >
                    {t('assistant.welcome.body')}
                </Text>
            </View>
            {available ? (
                <Suggestions
                    opened
                    keys={suggestions}
                    onPick={(k) => suggest(suggestionPrompt(t, k))}
                />
            ) : null}
        </View>
    );

    const thread = (
        <FlashList
            testID="assistant-thread"
            accessibilityLabel={t('assistant.title')}
            data={messages}
            keyExtractor={(m) => m.id}
            extraData={`${chat.live.streaming}-${chat.running}-${state}-${questionsKey}`}
            renderScrollComponent={ChatScrollView}
            maintainVisibleContentPosition={{
                startRenderingFromBottom: true,
                autoscrollToBottomThreshold: 0.2,
                animateAutoScrollToBottom: true,
            }}
            contentContainerStyle={{
                paddingHorizontal: spacing.lg,
                paddingTop: spacing.md,
                paddingBottom: floating.height + spacing.md,
            }}
            ItemSeparatorComponent={() => <View style={{ height: 16 }} />}
            ListEmptyComponent={welcome}
            ListFooterComponent={
                <View>
                    {messages.length && !chat.running ? (
                        <FeedbackInChat />
                    ) : null}
                </View>
            }
            renderItem={({ item }) => (
                <View>
                    <MessageView
                        message={item}
                        ora={item.id === newest ? state : undefined}
                        streaming={chat.live.streaming === item.id}
                        busy={chat.running}
                        onDecide={chat.decide}
                        onAnswer={chat.answer}
                    />
                    {questions.get(item.id)?.map((q) => (
                        <MyQuestion key={q.id} q={q} />
                    ))}
                </View>
            )}
            keyboardDismissMode="interactive"
            keyboardShouldPersistTaps="handled"
        />
    );

    return (
        <View
            testID="assistant-chat"
            style={{ flex: 1, backgroundColor: colors.background }}
        >
            <View style={{ flex: 1 }}>
                <OfflineBanner />
                {info.data && !info.data.available ? (
                    <View style={{ padding: spacing.md }}>
                        <Unavailable info={info.data} />
                    </View>
                ) : null}
                {chat.loading ? (
                    <StateView kind="loading" />
                ) : (
                    <ChatOffset.Provider value={floating.inset}>
                        {Platform.OS === 'android' ? (
                            <KeyboardGestureArea
                                interpolator="ios"
                                offset={60}
                                style={{ flex: 1 }}
                            >
                                {thread}
                            </KeyboardGestureArea>
                        ) : (
                            thread
                        )}
                    </ChatOffset.Provider>
                )}
            </View>
            <FloatingLayer onSize={setFloating}>
                {chat.live.error ? (
                    <View
                        style={{
                            paddingHorizontal: spacing.lg,
                            paddingBottom: spacing.sm,
                        }}
                    >
                        <Notice
                            testID="assistant-error"
                            tone="danger"
                            title={errorText(t, chat.live.error.code)}
                        />
                    </View>
                ) : null}
                <Composer
                    info={info.data}
                    running={chat.running}
                    onDraft={(v) => {
                        draft.current = v;
                    }}
                    onSend={(body, files: AssistantFile[]) =>
                        void chat.send(body, files)
                    }
                    onStop={chat.stop}
                />
            </FloatingLayer>
        </View>
    );
}
