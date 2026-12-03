import { beforeUppercase } from '@/i18n/text';
import { ActivityIndicator, Text, View } from 'react-native';

import { ApiError } from '@/api/errors';
import { errorMessage } from '@/api/error-message';
import { useTheme } from '@/design/theme';
import { useFeature } from '@/features/gates/locked';
import { useI18n } from '@/i18n/i18n';
import { MAX_FONT_SCALE, SheetRow, systemType, useToast } from '@/ui/kit';

import { useSetConversationAIMode, type ConversationAIMode } from './api';

export const AI_MODES: readonly ConversationAIMode[] = [
    'off',
    'suggest',
    'auto_reply',
    'awaiting_approval',
];

/**
 * The AI mode of one conversation (PUT /conversations/{id}/ai-mode): off,
 * suggested replies, automatic answers, or answers a teammate approves.
 * Meant for the conversation's action sheet; renders nothing without the
 * ai_agents plan feature or the conversations.assign permission check the
 * caller makes. `409 AI_UNAVAILABLE` is explained in place.
 */
export function ConversationAIModePicker({
    conversationId,
    mode,
    onChanged,
}: {
    conversationId: string;
    mode: ConversationAIMode;
    onChanged?: (mode: ConversationAIMode) => void;
}) {
    const { t, locale } = useI18n();
    const toast = useToast();
    const { colors, spacing } = useTheme();
    const has = useFeature('ai_agents');
    const set = useSetConversationAIMode(conversationId);
    if (!has) return null;
    const pending = set.isPending ? set.variables : undefined;
    return (
        <View
            testID="conversation-ai-mode"
            role="radiogroup"
            style={{ gap: spacing.xs }}
        >
            <Text
                role="heading"
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[
                    systemType.footnote,
                    {
                        color: colors.textMuted,
                        textTransform: 'uppercase',
                        paddingHorizontal: spacing.lg,
                    },
                ]}
            >
                {beforeUppercase(t('agents.conversation.title'), locale)}
            </Text>
            {AI_MODES.map((m) => (
                <SheetRow
                    key={m}
                    testID={`ai-mode-${m}`}
                    title={t(`agents.conversation.modes.${m}`)}
                    subtitle={t(`agents.conversation.hints.${m}`)}
                    checked={m === mode}
                    onPress={() =>
                        m !== mode &&
                        !set.isPending &&
                        set.mutate(m, {
                            onSuccess: () => {
                                toast.show(
                                    t('agents.conversation.changed'),
                                    'success',
                                );
                                onChanged?.(m);
                            },
                            onError: (e) =>
                                toast.show(
                                    e instanceof ApiError &&
                                        e.code === 'AI_UNAVAILABLE'
                                        ? t('agents.conversation.unavailable')
                                        : errorMessage(t, e),
                                    'error',
                                ),
                        })
                    }
                    trailing={
                        pending === m ? (
                            <ActivityIndicator color={colors.primary} />
                        ) : undefined
                    }
                />
            ))}
        </View>
    );
}
