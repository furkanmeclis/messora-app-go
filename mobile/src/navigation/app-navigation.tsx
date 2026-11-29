import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Lock, type LucideIcon } from 'lucide-react-native';
import { ScrollView, View } from 'react-native';

import { useHaptics } from '@/design/haptics';
import { useLayout } from '@/design/layout';
import { useTheme } from '@/design/theme';
import { useUnreadConversationCount } from '@/features/inbox/api';
import { useUnreadNotificationCount } from '@/features/notifications/api';
import { useT } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/translate';
import { Badge, PressableScale, Text } from '@/ui';

import { groups, moreTab, phoneTabFor, phoneTabs } from './modules';
import { useModules } from './use-modules';
import { WorkspaceSwitcher } from './workspace-switcher';

type Item = { key: string; icon: LucideIcon; title: MessageKey };

/**
 * The app's navigation for every window size: a bottom tab bar on phones,
 * an icon rail on medium widths and a sidebar with every module on tablets.
 * One navigator, so rotating keeps each screen's state.
 */
export function AppNavigation({
    state,
    navigateToTab,
    insets,
}: BottomTabBarProps) {
    const layout = useLayout();
    const t = useT();
    const haptics = useHaptics();
    const { colors, spacing, radius } = useTheme();
    const current = state.routes[state.index]?.name ?? '';
    const modules = useModules();
    const inboxUnread = useUnreadConversationCount();
    const notificationsUnread = useUnreadNotificationCount();
    const badgeFor = (key: string) =>
        key === 'inbox'
            ? inboxUnread
            : key === 'notifications'
              ? notificationsUnread
              : 0;
    const go = (name: string) => {
        const route = state.routes.find((r) => r.name === name);
        if (!route || name === current) return;
        haptics.selection();
        navigateToTab(route.key);
    };

    if (layout.navigation === 'tabs') {
        const items: Item[] = [...phoneTabs, moreTab];
        const active = phoneTabFor(current);
        return (
            <View
                role="tablist"
                accessibilityLabel={t('nav.primary')}
                style={{
                    flexDirection: 'row',
                    backgroundColor: colors.surface,
                    borderTopColor: colors.border,
                    borderTopWidth: 1,
                    paddingBottom: Math.max(insets.bottom, spacing.sm),
                    paddingTop: spacing.xs,
                    paddingLeft: insets.left,
                    paddingRight: insets.right,
                }}
            >
                {items.map((item, i) => (
                    <TabButton
                        key={item.key}
                        item={item}
                        focused={item.key === active}
                        badge={badgeFor(item.key)}
                        hint={t('nav.tabHint', {
                            index: i + 1,
                            count: items.length,
                        })}
                        onPress={() => go(item.key)}
                    />
                ))}
            </View>
        );
    }

    const rail = layout.navigation === 'rail';
    return (
        <View
            role="tablist"
            accessibilityLabel={t('nav.primary')}
            style={{
                width: rail ? 84 + insets.left : 264 + insets.left,
                backgroundColor: colors.surface,
                borderRightColor: colors.border,
                borderRightWidth: 1,
                paddingTop: insets.top + spacing.sm,
                paddingLeft: insets.left,
            }}
        >
            <View style={{ paddingHorizontal: spacing.sm }}>
                <WorkspaceSwitcher compact={rail} />
            </View>
            <ScrollView
                contentContainerStyle={{
                    padding: spacing.sm,
                    paddingBottom: insets.bottom + spacing.lg,
                    gap: spacing.xxs,
                }}
            >
                {groups.map((g) => (
                    <View
                        key={g.key}
                        style={{ marginTop: spacing.md, gap: spacing.xxs }}
                    >
                        {!rail ? (
                            <Text
                                variant="overline"
                                color="textMuted"
                                style={{
                                    paddingHorizontal: spacing.md,
                                    marginBottom: spacing.xs,
                                }}
                            >
                                {t(g.title)}
                            </Text>
                        ) : null}
                        {modules
                            .filter((m) => m.group === g.key)
                            .map((m) => {
                                const focused = m.key === current;
                                const Icon = m.icon;
                                return (
                                    <PressableScale
                                        key={m.key}
                                        testID={`nav-${m.key}`}
                                        role="tab"
                                        accessibilityLabel={
                                            m.locked
                                                ? `${t(m.title)}, ${t('gates.locked')}`
                                                : t(m.title)
                                        }
                                        accessibilityState={{
                                            selected: focused,
                                        }}
                                        pressedScale={0.98}
                                        onPress={() => go(m.key)}
                                        style={{
                                            flexDirection: rail
                                                ? 'column'
                                                : 'row',
                                            alignItems: 'center',
                                            gap: rail
                                                ? spacing.xxs
                                                : spacing.md,
                                            minHeight: 44,
                                            paddingHorizontal: rail
                                                ? spacing.xs
                                                : spacing.md,
                                            paddingVertical: rail
                                                ? spacing.sm
                                                : spacing.xs,
                                            borderRadius: radius.lg,
                                            backgroundColor: focused
                                                ? colors.primarySoft
                                                : 'transparent',
                                        }}
                                    >
                                        <Icon
                                            color={
                                                focused
                                                    ? colors.onPrimarySoft
                                                    : colors.textMuted
                                            }
                                            size={20}
                                            strokeWidth={focused ? 2.4 : 2}
                                        />
                                        <Text
                                            variant={rail ? 'caption' : 'label'}
                                            numberOfLines={1}
                                            maxFontSizeMultiplier={1.4}
                                            style={{
                                                color: focused
                                                    ? colors.onPrimarySoft
                                                    : colors.text,
                                                flexShrink: 1,
                                                flexGrow: rail ? 0 : 1,
                                            }}
                                        >
                                            {t(m.title)}
                                        </Text>
                                        {m.locked && !rail ? (
                                            <Lock
                                                color={colors.textMuted}
                                                size={14}
                                            />
                                        ) : null}
                                        {badgeFor(m.key) > 0 ? (
                                            <Badge
                                                tone="primary"
                                                count={badgeFor(m.key)}
                                            />
                                        ) : null}
                                    </PressableScale>
                                );
                            })}
                    </View>
                ))}
            </ScrollView>
        </View>
    );
}

function TabButton({
    item,
    focused,
    hint,
    badge = 0,
    onPress,
}: {
    item: Item;
    focused: boolean;
    hint: string;
    badge?: number;
    onPress: () => void;
}) {
    const t = useT();
    const { colors, spacing, radius } = useTheme();
    const Icon = item.icon;
    return (
        <PressableScale
            testID={`tab-${item.key}`}
            role="tab"
            accessibilityLabel={
                badge > 0 ? `${t(item.title)}, ${badge}` : t(item.title)
            }
            accessibilityHint={hint}
            accessibilityState={{ selected: focused }}
            onPress={onPress}
            style={{
                flex: 1,
                alignItems: 'center',
                gap: 2,
                minHeight: 48,
                justifyContent: 'center',
            }}
        >
            <View
                style={{
                    paddingHorizontal: spacing.lg,
                    paddingVertical: spacing.xxs + 1,
                    borderRadius: radius.full,
                    backgroundColor: focused
                        ? colors.primarySoft
                        : 'transparent',
                }}
            >
                <Icon
                    color={focused ? colors.onPrimarySoft : colors.textMuted}
                    size={22}
                    strokeWidth={focused ? 2.4 : 2}
                />
                {badge > 0 ? (
                    <View style={{ position: 'absolute', top: -4, right: 4 }}>
                        <Badge tone="danger" count={badge} />
                    </View>
                ) : null}
            </View>
            <Text
                variant="caption"
                numberOfLines={1}
                maxFontSizeMultiplier={1.3}
                style={{
                    color: focused ? colors.text : colors.textMuted,
                    fontFamily: focused
                        ? 'Inter_600SemiBold'
                        : 'Inter_500Medium',
                }}
            >
                {t(item.title)}
            </Text>
        </PressableScale>
    );
}
