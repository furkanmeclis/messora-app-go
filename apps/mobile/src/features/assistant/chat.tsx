import { FlashList } from '@shopify/flash-list';
import * as Clipboard from 'expo-clipboard';
import {
    ArrowUp,
    Ban,
    Check,
    CircleAlert,
    Clock,
    Copy,
    Loader,
    PencilLine,
    Sparkles,
    Square,
    Wrench,
    type LucideIcon,
} from 'lucide-react-native';
import { createContext, forwardRef, useContext, useState } from 'react';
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
import { Note } from '@/features/automations/parts';
import { useT } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/translate';
import { OfflineBanner } from '@/ui/error-boundary';
import { MAX_FONT_SCALE, StateView, systemType, useToast } from '@/ui/kit';

import { useAssistantInfo } from './api';
import {
    argsSummary,
    KNOWN_ERRORS,
    messageText,
    resultSummary,
    suggestionsFor,
    type AssistantInfo,
    type AssistantMessage,
    type AssistantPart,
} from './logic';
import { Markdown } from './markdown';
import { useAssistantChat } from './use-chat';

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

/** A tool call: what runs, with which arguments, and how it went. */
export function ToolCard({
    part,
    busy,
    onDecide,
}: {
    part: AssistantPart;
    busy: boolean;
    onDecide: (callId: string, approve: boolean) => void;
}) {
    const t = useT();
    const { colors, spacing } = useTheme();
    const state = part.state ?? 'running';
    const look = STATE[state] ?? { icon: Wrench, tone: 'textMuted' };
    const Icon = look.icon;
    const title = part.title || part.name || 'tool';
    const summary = resultSummary(part);
    const args = argsSummary(part.args);
    const status =
        state === 'done' && summary.count !== undefined
            ? t('assistant.tool.items', { count: summary.count })
            : t(`assistant.tool.${state}` as MessageKey);
    const small = (color: string, lines?: number) => ({
        numberOfLines: lines,
        maxFontSizeMultiplier: MAX_FONT_SCALE,
        style: [systemType.footnote, { color }],
    });
    return (
        <View
            testID="assistant-tool"
            accessible={state !== 'pending'}
            accessibilityLabel={`${title}, ${status}${args ? `, ${args}` : ''}`}
            style={{
                borderWidth: state === 'pending' ? 1 : 0,
                borderColor: colors.warning,
                borderRadius: 14,
                backgroundColor: colors.surface,
                padding: spacing.md,
                gap: spacing.xs,
            }}
        >
            <View
                style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.xs,
                }}
            >
                <Icon color={colors[look.tone]} size={16} />
                <Text
                    numberOfLines={2}
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                        systemType.subhead,
                        { color: colors.text, fontWeight: '600', flex: 1 },
                    ]}
                >
                    {title}
                </Text>
                {part.write ? (
                    <PencilLine
                        color={colors.textMuted}
                        size={14}
                        accessibilityLabel={t('assistant.tool.write')}
                    />
                ) : null}
            </View>
            <Text {...small(colors[look.tone])}>{status}</Text>
            {args ? <Text {...small(colors.textMuted, 3)}>{args}</Text> : null}
            {state === 'error' && summary.message ? (
                <Text {...small(colors.danger)}>{summary.message}</Text>
            ) : null}
            {state === 'pending' && part.id ? (
                <View
                    testID="assistant-approval"
                    style={{ gap: spacing.sm, marginTop: spacing.xs }}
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
    streaming,
    busy,
    onDecide,
}: {
    message: AssistantMessage;
    streaming: boolean;
    busy: boolean;
    onDecide: (callId: string, approve: boolean) => void;
}) {
    const t = useT();
    const toast = useToast();
    const { colors, spacing } = useTheme();
    const mine = message.role === 'user';
    if (mine)
        return (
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
                    {messageText(message)}
                </Text>
            </View>
        );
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
                <Sparkles color={colors.primary} size={16} />
                <Text {...muted}>{t('assistant.title')}</Text>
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
                ) : p.text ? (
                    <Markdown key={i} text={p.text} />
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
    onThreadCreated,
}: {
    threadId?: string;
    onThreadCreated?: (id: string) => void;
}) {
    const t = useT();
    const me = useMe();
    const { colors, spacing } = useTheme();
    const info = useAssistantInfo();
    const chat = useAssistantChat(threadId, onThreadCreated);
    const [text, setText] = useState('');
    // The tab bar's (and home indicator's) inset under the composer,
    // measured from the native safe area, so the keyboard can cover it.
    const [outer, setOuter] = useState(0);
    const [inner, setInner] = useState(0);
    const bottom = Math.max(0, outer - inner);
    const available = info.data?.available ?? false;
    const maxLen = info.data?.limits.max_message_length ?? 4000;

    const submit = (value = text) => {
        const body = value.trim();
        if (!body || chat.running || !available) return;
        setText('');
        void chat.send(body);
    };

    const suggestions = info.data ? suggestionsFor(info.data.tools) : [];
    const firstName = me.data?.user.name?.split(' ')[0] ?? '';
    const messages = chat.live.messages;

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
                <Sparkles color={colors.primary} size={26} />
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
            {available
                ? suggestions.map((k) => {
                      const prompt = t(
                          `assistant.suggestions.${k}.prompt` as MessageKey,
                      );
                      return (
                          <Pressable
                              key={k}
                              testID={`assistant-suggestion-${k}`}
                              role="button"
                              accessibilityLabel={prompt}
                              onPress={() => submit(prompt)}
                              android_ripple={{ color: colors.border }}
                              style={({ pressed }) => ({
                                  minHeight: 44,
                                  justifyContent: 'center',
                                  borderRadius: 14,
                                  backgroundColor:
                                      pressed && Platform.OS === 'ios'
                                          ? colors.surfaceSunken
                                          : colors.surface,
                                  padding: spacing.md,
                                  gap: 2,
                              })}
                          >
                              <Text
                                  maxFontSizeMultiplier={MAX_FONT_SCALE}
                                  style={[
                                      systemType.subhead,
                                      {
                                          color: colors.text,
                                          fontWeight: '600',
                                      },
                                  ]}
                              >
                                  {t(
                                      `assistant.suggestions.${k}.title` as MessageKey,
                                  )}
                              </Text>
                              <Text
                                  maxFontSizeMultiplier={MAX_FONT_SCALE}
                                  style={[
                                      systemType.footnote,
                                      { color: colors.textMuted },
                                  ]}
                              >
                                  {prompt}
                              </Text>
                          </Pressable>
                      );
                  })
                : null}
        </View>
    );

    const thread = (
        <FlashList
            testID="assistant-thread"
            accessibilityLabel={t('assistant.title')}
            data={messages}
            keyExtractor={(m) => m.id}
            extraData={`${chat.live.streaming}-${chat.running}`}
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
            ListFooterComponent={<View style={{ height: spacing.md }} />}
            renderItem={({ item }) => (
                <MessageView
                    message={item}
                    streaming={chat.live.streaming === item.id}
                    busy={chat.running}
                    onDecide={chat.decide}
                />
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
                        <View
                            style={{
                                flexDirection: 'row',
                                alignItems: 'flex-end',
                                gap: spacing.sm,
                                paddingHorizontal: spacing.md,
                                paddingTop: spacing.sm,
                            }}
                        >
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
                                    disabled={!available || !text.trim()}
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
