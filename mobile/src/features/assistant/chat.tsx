import * as Clipboard from 'expo-clipboard';
import {
    Ban,
    Check,
    CircleAlert,
    Clock,
    Copy,
    Loader,
    PencilLine,
    SendHorizontal,
    Sparkles,
    Square,
    Wrench,
    type LucideIcon,
} from 'lucide-react-native';
import { useRef, useState } from 'react';
import {
    FlatList,
    KeyboardAvoidingView,
    Platform,
    TextInput,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useMe } from '@/api/use-api';
import { useLayout } from '@/design/layout';
import { useTheme } from '@/design/theme';
import type { Palette } from '@/design/tokens';
import { useT } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/translate';
import {
    Banner,
    Button,
    IconButton,
    LoadingState,
    PressableScale,
    Text,
    useToast,
} from '@/ui';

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
    const { colors, spacing, radius } = useTheme();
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
    return (
        <View
            testID="assistant-tool"
            accessible={state !== 'pending'}
            accessibilityLabel={`${title}, ${status}${args ? `, ${args}` : ''}`}
            style={{
                borderWidth: 1,
                borderColor:
                    state === 'pending' ? colors.warning : colors.border,
                borderRadius: radius.lg,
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
                <Text variant="label" style={{ flex: 1 }} numberOfLines={2}>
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
            <Text variant="caption" color={look.tone}>
                {status}
            </Text>
            {args ? (
                <Text variant="caption" color="textMuted" numberOfLines={3}>
                    {args}
                </Text>
            ) : null}
            {state === 'error' && summary.message ? (
                <Text variant="caption" color="danger">
                    {summary.message}
                </Text>
            ) : null}
            {state === 'pending' && part.id ? (
                <View
                    testID="assistant-approval"
                    style={{ gap: spacing.sm, marginTop: spacing.xs }}
                >
                    <Text variant="bodyStrong">
                        {t('assistant.approval.title')}
                    </Text>
                    <Text variant="caption" color="textMuted">
                        {t('assistant.approval.body', { tool: title })}
                    </Text>
                    <View
                        style={{
                            flexDirection: 'row',
                            gap: spacing.sm,
                            flexWrap: 'wrap',
                        }}
                    >
                        <Button
                            testID="assistant-approve"
                            label={t('assistant.approval.approve')}
                            icon={Check}
                            disabled={busy}
                            onPress={() => onDecide(part.id!, true)}
                        />
                        <Button
                            testID="assistant-deny"
                            variant="secondary"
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
    const { colors, spacing, radius } = useTheme();
    const mine = message.role === 'user';
    if (mine)
        return (
            <View
                testID="assistant-user-message"
                style={{
                    alignSelf: 'flex-end',
                    maxWidth: '85%',
                    backgroundColor: colors.primary,
                    borderRadius: radius.xl,
                    borderBottomRightRadius: radius.sm,
                    paddingHorizontal: spacing.md,
                    paddingVertical: spacing.sm,
                }}
            >
                <Text selectable style={{ color: colors.onPrimary }}>
                    {messageText(message)}
                </Text>
            </View>
        );
    const text = messageText(message);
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
                <Text variant="caption" color="textMuted">
                    {t('assistant.title')}
                </Text>
            </View>
            {message.parts.length === 0 && streaming ? (
                <Text color="textMuted">{t('assistant.thinking')}</Text>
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
                <Text variant="caption" color="textMuted">
                    {t('assistant.status.cancelled')}
                </Text>
            ) : null}
            {message.status === 'error' && message.error_code ? (
                <Text variant="caption" color="danger">
                    {errorText(t, message.error_code)}
                </Text>
            ) : null}
            {!streaming && text ? (
                <IconButton
                    icon={Copy}
                    size={16}
                    tone="textMuted"
                    label={t('assistant.copy')}
                    onPress={() => {
                        void Clipboard.setStringAsync(text);
                        toast.show(t('assistant.copied'), 'success');
                    }}
                />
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
        <Banner
            testID="assistant-unavailable"
            tone="warning"
            title={t(`assistant.unavailable.${reason}.title` as MessageKey)}
            body={t(`assistant.unavailable.${reason}.body` as MessageKey)}
        />
    );
}

/**
 * A chat with the assistant: the messages (answers stream in), tool cards
 * with approve and deny for write tools, suggested first questions and
 * the composer. Without a thread id it starts a new chat on the first
 * question and reports the new id.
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
    const { colors, spacing, radius, typography } = useTheme();
    const insets = useSafeAreaInsets();
    const { split } = useLayout();
    const info = useAssistantInfo();
    const chat = useAssistantChat(threadId, onThreadCreated);
    const [text, setText] = useState('');
    const list = useRef<FlatList<AssistantMessage>>(null);
    const available = info.data?.available ?? false;
    const maxLen = info.data?.limits.max_message_length ?? 4000;
    const { maxScale, ...type } = typography.body;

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
                    borderRadius: radius.xxl,
                    backgroundColor: colors.primarySoft,
                    alignItems: 'center',
                    justifyContent: 'center',
                }}
            >
                <Sparkles color={colors.primary} size={26} />
            </View>
            <Text variant="heading">
                {t('assistant.welcome.title', { name: firstName })}
            </Text>
            <Text color="textMuted">{t('assistant.welcome.body')}</Text>
            {available
                ? suggestions.map((k) => (
                      <PressableScale
                          key={k}
                          testID={`assistant-suggestion-${k}`}
                          role="button"
                          accessibilityLabel={t(
                              `assistant.suggestions.${k}.prompt` as MessageKey,
                          )}
                          onPress={() =>
                              submit(
                                  t(
                                      `assistant.suggestions.${k}.prompt` as MessageKey,
                                  ),
                              )
                          }
                          style={{
                              minHeight: 44,
                              justifyContent: 'center',
                              borderWidth: 1,
                              borderColor: colors.border,
                              borderRadius: radius.lg,
                              backgroundColor: colors.surface,
                              padding: spacing.md,
                              gap: spacing.xxs,
                          }}
                      >
                          <Text variant="label">
                              {t(
                                  `assistant.suggestions.${k}.title` as MessageKey,
                              )}
                          </Text>
                          <Text variant="caption" color="textMuted">
                              {t(
                                  `assistant.suggestions.${k}.prompt` as MessageKey,
                              )}
                          </Text>
                      </PressableScale>
                  ))
                : null}
        </View>
    );

    return (
        <KeyboardAvoidingView
            testID="assistant-chat"
            style={{ flex: 1 }}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
            {info.data && !info.data.available ? (
                <View style={{ padding: spacing.md }}>
                    <Unavailable info={info.data} />
                </View>
            ) : null}
            {chat.loading ? (
                <LoadingState />
            ) : (
                <FlatList
                    ref={list}
                    data={messages}
                    keyExtractor={(m) => m.id}
                    contentContainerStyle={{
                        padding: spacing.lg,
                        gap: spacing.lg,
                        flexGrow: 1,
                    }}
                    ListEmptyComponent={welcome}
                    renderItem={({ item }) => (
                        <MessageView
                            message={item}
                            streaming={chat.live.streaming === item.id}
                            busy={chat.running}
                            onDecide={chat.decide}
                        />
                    )}
                    onContentSizeChange={() =>
                        messages.length
                            ? list.current?.scrollToEnd({ animated: false })
                            : undefined
                    }
                    keyboardDismissMode="interactive"
                    keyboardShouldPersistTaps="handled"
                />
            )}
            {chat.live.error ? (
                <View style={{ paddingHorizontal: spacing.md }}>
                    <Banner
                        testID="assistant-error"
                        tone="danger"
                        title={errorText(t, chat.live.error.code)}
                    />
                </View>
            ) : null}
            <View
                style={{
                    flexDirection: 'row',
                    alignItems: 'flex-end',
                    gap: spacing.xs,
                    padding: spacing.sm,
                    paddingBottom: split
                        ? spacing.sm
                        : Math.max(spacing.sm, insets.bottom),
                    borderTopWidth: 1,
                    borderTopColor: colors.border,
                    backgroundColor: colors.surface,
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
                    maxFontSizeMultiplier={maxScale}
                    selectionColor={colors.primary}
                    style={[
                        type,
                        {
                            flex: 1,
                            minHeight: 44,
                            maxHeight: 140,
                            color: colors.text,
                            backgroundColor: colors.surfaceSunken,
                            borderRadius: radius.lg,
                            paddingHorizontal: spacing.md,
                            paddingVertical: spacing.sm,
                        },
                    ]}
                />
                {chat.running ? (
                    <IconButton
                        testID="assistant-stop"
                        icon={Square}
                        label={t('assistant.stop')}
                        onPress={chat.stop}
                    />
                ) : (
                    <IconButton
                        testID="assistant-send"
                        icon={SendHorizontal}
                        label={t('assistant.send')}
                        filled
                        disabled={!available || !text.trim()}
                        onPress={() => submit()}
                    />
                )}
            </View>
            <Text
                variant="caption"
                color="textMuted"
                align="center"
                style={{
                    paddingHorizontal: spacing.md,
                    paddingBottom: spacing.xs,
                    backgroundColor: colors.surface,
                }}
            >
                {t('assistant.disclaimer')}
            </Text>
        </KeyboardAvoidingView>
    );
}
