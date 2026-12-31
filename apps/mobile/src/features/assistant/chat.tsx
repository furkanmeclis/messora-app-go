import { FlashList } from '@shopify/flash-list';
import * as Clipboard from 'expo-clipboard';
import { useRouter } from 'expo-router';
import {
    ArrowUp,
    Ban,
    BookUser,
    Bot,
    Check,
    CircleAlert,
    Clock,
    Copy,
    Inbox,
    LayoutTemplate,
    LifeBuoy,
    Loader,
    Megaphone,
    Paperclip,
    Puzzle,
    Square,
    Wrench,
    type LucideIcon,
} from 'lucide-react-native';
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
    TextInput,
    View,
    type ScrollViewProps,
} from 'react-native';
import {
    KeyboardChatScrollView,
    KeyboardGestureArea,
    KeyboardStickyView,
    type KeyboardChatScrollViewRef,
} from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useMe } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import type { Palette } from '@/design/tokens';
import { stepLabel, triggerLabel } from '@/features/automations/format';
import { Note } from '@/features/automations/parts';
import { money } from '@/features/campaigns/model';
import {
    MyQuestion,
    useQuestionsOfChat,
} from '@/features/colleague-questions/my-questions';
import { useI18n, useT } from '@/i18n/i18n';
import type { FileSource } from '@/features/library/pick-file';
import type { MessageKey } from '@/i18n/translate';
import { OfflineBanner } from '@/ui/error-boundary';
import {
    ActionMenu,
    BoxRow,
    BoxRows,
    GroupBox,
    MAX_FONT_SCALE,
    SheetIcon,
    StateView,
    systemType,
    useToast,
    type IconTone,
} from '@/ui/kit';
import { MarkdownView } from '@/ui/markdown';

import { assistantWorked, FeedbackInChat } from '@/features/feedback/in-chat';
import { useAssistantInfo } from './api';
import { GivenFiles, PreparedFile, SentFiles, useGivenFiles } from './files';
import {
    KNOWN_ERRORS,
    messageText,
    suggestionsFor,
    type AssistantInfo,
    type AssistantMessage,
    type AssistantPart,
    type SuggestionKey,
} from './logic';
import { OraLive } from './ora-icon';
import { chatFacts, NO_FACTS, oraState, type OraState } from './ora-state';
import { approvalFacts, stepProblem, toolTitle } from './facts';
import { QuestionPart } from './question';
import { privacyLines, toolIcon } from './tools';
import { useAssistantChat } from './use-chat';
import { ChartPart, TablePart } from './views';

const STATE: Record<string, { icon: LucideIcon; tone: keyof Palette }> = {
    running: { icon: Loader, tone: 'primary' },
    done: { icon: Check, tone: 'success' },
    error: { icon: CircleAlert, tone: 'danger' },
    pending: { icon: Clock, tone: 'warning' },
    denied: { icon: Ban, tone: 'textMuted' },
    cancelled: { icon: Ban, tone: 'textMuted' },
};

/** A capsule button for a tool's approval (React Native, inside a list). */
function PillButton({
    label,
    onPress,
    filled,
    disabled,
    icon: Icon,
    testID,
}: {
    label: string;
    onPress: () => void;
    filled?: boolean;
    disabled?: boolean;
    icon?: LucideIcon;
    testID?: string;
}) {
    const { colors } = useTheme();
    const fg = filled ? colors.onPrimary : colors.primary;
    return (
        <Pressable
            testID={testID}
            role="button"
            accessibilityLabel={label}
            accessibilityState={{ disabled: Boolean(disabled) }}
            disabled={disabled}
            onPress={onPress}
            style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                minHeight: 40,
                paddingHorizontal: 16,
                borderRadius: 20,
                backgroundColor: filled ? colors.primary : colors.primarySoft,
                opacity: disabled ? 0.45 : pressed ? 0.8 : 1,
            })}
        >
            {Icon ? <Icon color={fg} size={16} /> : null}
            <Text
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[systemType.subhead, { color: fg, fontWeight: '600' }]}
            >
                {label}
            </Text>
        </Pressable>
    );
}

const CARD_TONE: Record<string, IconTone> = {
    running: 'primary',
    done: 'success',
    error: 'danger',
    pending: 'warning',
};

/**
 * A step in the reader's words: what it does and how it went. One that
 * changes data waits here with everything it would do until the member
 * decides.
 */
export function ToolCard({
    part,
    busy,
    onDecide,
}: {
    part: AssistantPart;
    busy: boolean;
    onDecide: (callId: string, approve: boolean) => void;
}) {
    const { t, intl } = useI18n();
    const { colors, spacing } = useTheme();
    const router = useRouter();
    const state = part.state ?? 'running';
    const pending = state === 'pending';
    const look = STATE[state] ?? { icon: Wrench, tone: 'textMuted' };
    const title = toolTitle(t, part);
    const count = part.summary?.count;
    const facts = pending
        ? approvalFacts(
              {
                  t,
                  date: (iso) =>
                      new Intl.DateTimeFormat(intl, {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                      }).format(new Date(iso)),
                  step: (type) => stepLabel(t, type),
                  trigger: (type) => triggerLabel(t, type),
                  records: part.records,
                  people: part.people,
                  cost: part.cost,
                  credits: part.credits,
                  money: (amount, currency) => money(amount, currency, intl),
              },
              part.name ?? '',
              part.args,
          )
        : [];
    const status =
        state === 'done' && count !== undefined
            ? t('assistant.tool.items', { count })
            : t(`assistant.tool.${state}` as MessageKey);
    const problem =
        state === 'error' ? stepProblem(t, part.summary?.code) : null;
    const small = (color: string, lines?: number) => ({
        numberOfLines: lines,
        maxFontSizeMultiplier: MAX_FONT_SCALE,
        style: [systemType.footnote, { color }],
    });
    const StateIcon = look.icon;
    return (
        <View
            testID="assistant-tool"
            style={{
                borderWidth: 1,
                borderColor: pending ? colors.warning : colors.border,
                borderRadius: 16,
                backgroundColor: colors.surface,
                overflow: 'hidden',
            }}
        >
            <View
                testID="assistant-tool-head"
                accessible
                accessibilityLabel={[
                    title,
                    status,
                    pending && part.write ? t('assistant.tool.write') : '',
                    problem ?? '',
                ]
                    .filter(Boolean)
                    .join(', ')}
                style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.md,
                    minHeight: 56,
                    paddingHorizontal: spacing.md,
                    paddingVertical: spacing.sm,
                }}
            >
                <SheetIcon
                    icon={toolIcon(part.name)}
                    tone={CARD_TONE[state] ?? 'neutral'}
                />
                <View style={{ flex: 1, gap: 2 }}>
                    <Text
                        numberOfLines={2}
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.subhead,
                            { color: colors.text, fontWeight: '600' },
                        ]}
                    >
                        {title}
                    </Text>
                    <View
                        style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 4,
                        }}
                    >
                        <StateIcon color={colors[look.tone]} size={13} />
                        <Text {...small(colors[look.tone])}>{status}</Text>
                    </View>
                    {problem ? (
                        <Text {...small(colors.danger)}>{problem}</Text>
                    ) : null}
                </View>
            </View>
            {facts.length > 0 ? (
                <View
                    testID="assistant-tool-details"
                    style={{
                        gap: spacing.sm,
                        paddingHorizontal: spacing.md,
                        paddingBottom: spacing.md,
                    }}
                >
                    {facts.map((f, i) => (
                        <View key={i} accessible style={{ gap: 1 }}>
                            <Text
                                maxFontSizeMultiplier={MAX_FONT_SCALE}
                                style={[
                                    systemType.caption,
                                    { color: colors.textMuted },
                                ]}
                            >
                                {f.label}
                            </Text>
                            <Text
                                selectable
                                maxFontSizeMultiplier={MAX_FONT_SCALE}
                                style={[
                                    systemType.subhead,
                                    { color: colors.text },
                                ]}
                            >
                                {f.value}
                            </Text>
                        </View>
                    ))}
                </View>
            ) : null}
            {pending && part.id ? (
                <View
                    testID="assistant-approval"
                    style={{
                        gap: spacing.sm,
                        padding: spacing.md,
                        borderTopWidth: 1,
                        borderTopColor: colors.border,
                    }}
                >
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[systemType.bodyStrong, { color: colors.text }]}
                    >
                        {t('assistant.approval.title')}
                    </Text>
                    <Text {...small(colors.textMuted)}>
                        {t('assistant.approval.body', { tool: title })}
                    </Text>
                    {part.extension ? (
                        <View
                            testID="assistant-extension-privacy"
                            accessible
                            style={{ gap: 2 }}
                        >
                            {privacyLines(t, part.extension).map((l, i) => (
                                <Text
                                    key={i}
                                    selectable
                                    {...small(
                                        i === 0
                                            ? colors.text
                                            : colors.textMuted,
                                    )}
                                >
                                    {l}
                                </Text>
                            ))}
                            <Pressable
                                testID="assistant-extension-privacy-link"
                                role="link"
                                hitSlop={8}
                                onPress={() =>
                                    router.push({
                                        pathname: '/market/[key]',
                                        params: { key: part.extension!.key },
                                    } as never)
                                }
                            >
                                <Text {...small(colors.primary)}>
                                    {t('assistant.approval.privacyFull')}
                                </Text>
                            </Pressable>
                        </View>
                    ) : null}
                    <View
                        style={{
                            flexDirection: 'row',
                            gap: spacing.sm,
                            flexWrap: 'wrap',
                        }}
                    >
                        <PillButton
                            testID="assistant-approve"
                            label={t('assistant.approval.approve')}
                            icon={Check}
                            filled
                            disabled={busy}
                            onPress={() => onDecide(part.id!, true)}
                        />
                        <PillButton
                            testID="assistant-deny"
                            label={t('assistant.approval.deny')}
                            disabled={busy}
                            onPress={() => onDecide(part.id!, false)}
                        />
                    </View>
                </View>
            ) : null}
        </View>
    );
}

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
    const t = useT();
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
                <OraLive state={ora ?? 'idle'} size={18} />
                <Text testID="assistant-ora" {...muted}>
                    {ora && ora !== 'idle'
                        ? `${t('assistant.title')} · ${t(`assistant.state.${ora}`, { count: 1 })}`
                        : t('assistant.title')}
                </Text>
            </View>
            {message.parts.length === 0 && streaming ? (
                <Text {...muted}>{t('assistant.thinking')}</Text>
            ) : null}
            {message.parts.map((p, i) =>
                p.type === 'tool' ? (
                    <ToolCard
                        key={p.id ?? i}
                        part={p}
                        busy={busy}
                        onDecide={onDecide}
                    />
                ) : p.type === 'chart' && p.chart ? (
                    <ChartPart key={p.id ?? i} chart={p.chart} />
                ) : p.type === 'table' && p.table ? (
                    <TablePart key={p.id ?? i} table={p.table} />
                ) : p.type === 'question' && p.question ? (
                    <QuestionPart
                        key={p.id ?? i}
                        question={p.question}
                        busy={busy}
                        onAnswer={(ids, other) =>
                            onAnswer(p.id ?? '', ids, other)
                        }
                    />
                ) : p.type === 'file' && p.file ? (
                    <PreparedFile key={p.id ?? i} file={p.file} />
                ) : p.text ? (
                    <MarkdownView key={i} source={p.text} />
                ) : null,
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
            {!streaming && text ? (
                <Pressable
                    role="button"
                    accessibilityLabel={t('assistant.copy')}
                    hitSlop={8}
                    onPress={() => {
                        void Clipboard.setStringAsync(text);
                        toast.show(t('assistant.copied'), 'success');
                    }}
                    style={{
                        width: 32,
                        height: 32,
                        alignItems: 'center',
                        justifyContent: 'center',
                    }}
                >
                    <Copy color={colors.textMuted} size={16} />
                </Pressable>
            ) : null}
        </View>
    );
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
        <Note
            testID="assistant-unavailable"
            tone="warning"
            icon={CircleAlert}
            title={t(`assistant.unavailable.${reason}.title` as MessageKey)}
            body={t(`assistant.unavailable.${reason}.body` as MessageKey)}
        />
    );
}

const SUGGESTION_ICONS: Record<SuggestionKey, LucideIcon> = {
    unread: Inbox,
    contacts: BookUser,
    templates: LayoutTemplate,
    campaigns: Megaphone,
    extensions: Puzzle,
    installedExtensions: Puzzle,
    aiProfiles: Bot,
    aiProfileHandoff: Bot,
    supportTickets: LifeBuoy,
    supportWaiting: LifeBuoy,
};

export const suggestionPrompt = (
    t: ReturnType<typeof useT>,
    key: SuggestionKey,
) => t(`assistant.suggestions.${key}.prompt`);

/** First questions to start with, as rows (here and above the chats). */
export function Suggestions({
    keys,
    onPick,
}: {
    keys: SuggestionKey[];
    onPick: (key: SuggestionKey) => void;
}) {
    const t = useT();
    if (keys.length === 0) return null;
    return (
        <GroupBox padded={false}>
            <BoxRows>
                {keys.map((k) => (
                    <BoxRow
                        key={k}
                        testID={`assistant-suggestion-${k}`}
                        leading={<SheetIcon icon={SUGGESTION_ICONS[k]} />}
                        title={t(`assistant.suggestions.${k}.title`)}
                        note={suggestionPrompt(t, k)}
                        onPress={() => onPick(k)}
                    />
                ))}
            </BoxRows>
        </GroupBox>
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
 * on a FlashList that starts at the bottom and follows the stream, tool
 * cards with approve and deny for write tools, suggested first questions,
 * and the composer riding the keyboard. The tab bar stays under it (the
 * More tab), so the composer sits on the safe area the tab bar leaves.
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
    const [text, setText] = useState('');
    // Feedback may be asked for once Ora finished something, never
    // over a message that is being written.
    const chat = useAssistantChat(threadId, onThreadCreated, () => {
        if (!text.trim()) assistantWorked();
    });
    // The tab bar's (and home indicator's) inset under the composer,
    // measured from the native safe area, so the keyboard can cover it.
    const [outer, setOuter] = useState(0);
    const [inner, setInner] = useState(0);
    const bottom = Math.max(0, outer - inner);
    const available = info.data?.available ?? false;
    const maxLen = info.data?.limits.max_message_length ?? 4000;

    const given = useGivenFiles(info.data);
    const takesFiles = available && (info.data?.limits.max_files ?? 0) > 0;

    const submit = () => {
        const body = text.trim();
        if ((!body && !given.sendable) || given.busy) return;
        if (chat.running || !available) return;
        setText('');
        void chat.send(body, given.take());
    };
    // A suggestion leaves what is being written, and its files, alone.
    const suggest = (value: string) => {
        if (!chat.running && available) void chat.send(value);
    };

    const asked = useRef(false);
    const { send } = chat;
    useEffect(() => {
        if (!ask || !available || asked.current) return;
        asked.current = true;
        void send(suggestionPrompt(t, ask));
    }, [ask, available, send, t]);

    const suggestions = info.data ? suggestionsFor(info.data.tools) : [];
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
        <View style={{ gap: spacing.md, paddingVertical: spacing.xl }}>
            <View
                style={{
                    width: 56,
                    height: 56,
                    borderRadius: 28,
                    backgroundColor: colors.primarySoft,
                    alignItems: 'center',
                    justifyContent: 'center',
                }}
            >
                <OraLive state={state} size={30} />
            </View>
            <Text
                role="heading"
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[systemType.title, { color: colors.text }]}
            >
                {t('assistant.welcome.title', { name: firstName })}
            </Text>
            <Text
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[systemType.subhead, { color: colors.textMuted }]}
            >
                {t('assistant.welcome.body')}
            </Text>
            {available ? (
                <Suggestions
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
            }}
            ItemSeparatorComponent={() => <View style={{ height: 16 }} />}
            ListEmptyComponent={welcome}
            ListFooterComponent={
                <View style={{ paddingBottom: spacing.md }}>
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
                    <ChatOffset.Provider value={bottom}>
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
                {chat.live.error ? (
                    <View style={{ paddingHorizontal: spacing.md }}>
                        <Note
                            testID="assistant-error"
                            tone="danger"
                            icon={CircleAlert}
                            title={errorText(t, chat.live.error.code)}
                        />
                    </View>
                ) : null}
            </View>
            <KeyboardStickyView offset={{ closed: 0, opened: bottom }}>
                <SafeAreaView
                    edges={['bottom']}
                    onLayout={(e) => setOuter(e.nativeEvent.layout.height)}
                    style={{
                        backgroundColor: colors.background,
                        borderTopWidth: Platform.OS === 'ios' ? 0.5 : 1,
                        borderTopColor: colors.border,
                    }}
                >
                    <View
                        onLayout={(e) => setInner(e.nativeEvent.layout.height)}
                    >
                        <GivenFiles
                            files={given.files}
                            blind={given.blind}
                            onRemove={given.remove}
                        />
                        <View
                            style={{
                                flexDirection: 'row',
                                alignItems: 'flex-end',
                                gap: spacing.sm,
                                paddingHorizontal: spacing.md,
                                paddingTop: spacing.sm,
                            }}
                        >
                            {takesFiles ? (
                                <ActionMenu
                                    testID="assistant-attach"
                                    label={t('assistant.files.add')}
                                    title={t('assistant.files.add')}
                                    items={[
                                        {
                                            id: 'camera',
                                            title: t('library.fromCamera'),
                                            icon: 'camera',
                                        },
                                        {
                                            id: 'photos',
                                            title: t('library.fromPhotos'),
                                            icon: 'photo.on.rectangle',
                                        },
                                        {
                                            id: 'files',
                                            title: t('library.fromFiles'),
                                            icon: 'folder',
                                        },
                                    ]}
                                    onSelect={(id) =>
                                        void given.pick(id as FileSource)
                                    }
                                >
                                    <View
                                        style={{
                                            width: 40,
                                            height: 40,
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                        }}
                                    >
                                        <Paperclip
                                            color={colors.primary}
                                            size={22}
                                        />
                                    </View>
                                </ActionMenu>
                            ) : null}
                            <TextInput
                                testID="assistant-input"
                                value={text}
                                onChangeText={setText}
                                placeholder={t('assistant.placeholder')}
                                placeholderTextColor={colors.textMuted}
                                accessibilityLabel={t('assistant.placeholder')}
                                editable={available}
                                multiline
                                maxLength={maxLen}
                                maxFontSizeMultiplier={MAX_FONT_SCALE}
                                selectionColor={colors.primary}
                                cursorColor={colors.primary}
                                style={[
                                    systemType.body,
                                    {
                                        flex: 1,
                                        minHeight: 40,
                                        maxHeight: 140,
                                        color: colors.text,
                                        backgroundColor: colors.surfaceSunken,
                                        borderRadius: 20,
                                        paddingHorizontal: 14,
                                        paddingTop: 9,
                                        paddingBottom: 9,
                                    },
                                ]}
                            />
                            {chat.running ? (
                                <RoundButton
                                    testID="assistant-stop"
                                    icon={Square}
                                    label={t('assistant.stop')}
                                    onPress={chat.stop}
                                />
                            ) : (
                                <RoundButton
                                    testID="assistant-send"
                                    icon={ArrowUp}
                                    label={t('assistant.send')}
                                    disabled={
                                        !available ||
                                        given.busy ||
                                        (!text.trim() && !given.sendable)
                                    }
                                    onPress={() => submit()}
                                />
                            )}
                        </View>
                        <Text
                            maxFontSizeMultiplier={MAX_FONT_SCALE}
                            style={[
                                systemType.caption2,
                                {
                                    color: colors.textMuted,
                                    textAlign: 'center',
                                    paddingHorizontal: spacing.md,
                                    paddingVertical: spacing.xs,
                                },
                            ]}
                        >
                            {t('assistant.disclaimer')}
                        </Text>
                    </View>
                </SafeAreaView>
            </KeyboardStickyView>
        </View>
    );
}

/** The composer's round send or stop button in the brand colour. */
function RoundButton({
    icon: Icon,
    label,
    onPress,
    disabled,
    testID,
}: {
    icon: LucideIcon;
    label: string;
    onPress: () => void;
    disabled?: boolean;
    testID?: string;
}) {
    const { colors } = useTheme();
    return (
        <Pressable
            testID={testID}
            role="button"
            accessibilityLabel={label}
            accessibilityState={{ disabled: Boolean(disabled) }}
            disabled={disabled}
            onPress={onPress}
            hitSlop={6}
            style={({ pressed }) => ({
                width: 40,
                height: 40,
                borderRadius: 20,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: disabled
                    ? colors.surfaceSunken
                    : colors.primary,
                opacity: pressed ? 0.8 : 1,
            })}
        >
            <Icon
                color={disabled ? colors.textMuted : colors.onPrimary}
                size={20}
                fill={Icon === Square ? colors.onPrimary : 'none'}
            />
        </Pressable>
    );
}
