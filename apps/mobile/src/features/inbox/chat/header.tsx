import { Bot, EllipsisVertical, MoreHorizontal } from 'lucide-react-native';
import {
    Platform,
    Pressable,
    Text,
    View,
    useWindowDimensions,
} from 'react-native';

import type { Schemas } from '@/api/client';
import { useTheme } from '@/design/theme';
import { contactLabel } from '@/features/contacts/label';
import { useI18n } from '@/i18n/i18n';
import { ActionMenu, Avatar, systemType, type MenuItem } from '@/ui/kit';

import {
    formatDuration,
    windowState,
    windowTone,
    type WindowState,
} from '../format';
import { useNow } from './use-now';

type Conversation = Schemas['Conversation'];

/** The header's second line: the window countdown and who replies. */
export function chatSubtitle(
    c: Conversation,
    win: WindowState,
    t: ReturnType<typeof useI18n>['t'],
    intl: string,
): string {
    if (c.contact.opted_out) return t('inbox.chat.optedOut');
    const parts: string[] = [];
    if (win.open) {
        const time = formatDuration(win.msLeft, intl);
        parts.push(
            windowTone(win) === 'closing'
                ? t('inbox.chat.windowClosing', { time })
                : t('inbox.chat.windowLeft', { time }),
        );
    } else parts.push(t('inbox.chat.windowClosed'));
    if (c.owner_type === 'ai') parts.push(t('inbox.chat.aiReplying'));
    else if (c.assignee) parts.push(c.assignee.name);
    return parts.join(' · ');
}

/**
 * What an Android top app bar takes besides the title: the back arrow
 * (48 + 4 inset + 16 to the title) and one action (48 + 4 inset).
 */
const ANDROID_BAR_CHROME = 124;

/**
 * The conversation's title: avatar, name and the window countdown. A tap
 * opens the contact panel, as WhatsApp's header does.
 */
export function ChatTitle({
    c,
    onPress,
    inline,
}: {
    c: Conversation;
    onPress: () => void;
    /** Drawn by the screen (tablets) rather than the native header. */
    inline?: boolean;
}) {
    const { t, intl } = useI18n();
    const { colors } = useTheme();
    const { width } = useWindowDimensions();
    // Its own clock: only the title re-renders while the countdown runs.
    const now = useNow(15_000);
    const win = windowState(c, now);
    const name = contactLabel(t, c.contact);
    const tone = windowTone(win);
    const subtitle = chatSubtitle(c, win, t, intl);
    return (
        <Pressable
            testID="chat-title"
            role="button"
            accessibilityLabel={`${name}, ${subtitle}`}
            accessibilityHint={t('inbox.chat.headerHint')}
            onPress={onPress}
            style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                // iOS centres a custom title: as wide as the bar allows, so
                // it starts next to the back button like WhatsApp's. On
                // Android the title must leave room for the back arrow and
                // the menu, or a long name pushes the menu off the bar.
                width:
                    !inline && Platform.OS === 'ios' ? width - 150 : undefined,
                maxWidth:
                    !inline && Platform.OS === 'android'
                        ? width - ANDROID_BAR_CHROME
                        : undefined,
                flex: inline ? 1 : undefined,
            }}
        >
            <View>
                <Avatar name={name} size={36} />
                {c.owner_type === 'ai' ? (
                    <View
                        style={{
                            position: 'absolute',
                            right: -2,
                            bottom: -2,
                            width: 16,
                            height: 16,
                            borderRadius: 8,
                            backgroundColor: colors.ai,
                            alignItems: 'center',
                            justifyContent: 'center',
                            borderWidth: 1.5,
                            borderColor: colors.background,
                        }}
                    >
                        <Bot color={colors.onAi} size={9} />
                    </View>
                ) : null}
            </View>
            <View style={{ flexShrink: 1 }}>
                <Text
                    numberOfLines={1}
                    role="heading"
                    maxFontSizeMultiplier={1.3}
                    style={[systemType.headline, { color: colors.text }]}
                >
                    {name}
                </Text>
                <Text
                    testID="window-state"
                    numberOfLines={1}
                    maxFontSizeMultiplier={1.3}
                    style={[
                        systemType.caption,
                        {
                            color:
                                tone === 'closing'
                                    ? colors.warning
                                    : tone === 'closed'
                                      ? colors.textMuted
                                      : colors.success,
                        },
                    ]}
                >
                    {subtitle}
                </Text>
            </View>
        </Pressable>
    );
}

/** The header's "more" menu: the conversation's actions. */
export function ChatMenu({
    items,
    onSelect,
}: {
    items: MenuItem[];
    onSelect: (id: string) => void;
}) {
    const { t } = useI18n();
    const { colors } = useTheme();
    const Icon = Platform.OS === 'ios' ? MoreHorizontal : EllipsisVertical;
    return (
        <ActionMenu
            testID="conversation-actions"
            label={t('inbox.actions.title')}
            items={items}
            onSelect={onSelect}
        >
            <Icon color={colors.primary} size={22} />
        </ActionMenu>
    );
}
