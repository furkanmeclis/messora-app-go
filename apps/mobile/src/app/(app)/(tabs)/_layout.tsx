import { NativeTabs } from 'expo-router/native-tabs';

import { useTheme } from '@/design/theme';
import { useUnreadConversationCount } from '@/features/inbox/api';
import { useUnreadNotificationCount } from '@/features/notifications/api';
import { useT } from '@/i18n/i18n';
import { tabBadge } from '@/navigation/app-routes';
import { IPAD_SIDEBAR, useSidebarPaint } from '@/navigation/ipad-sidebar';
import { useTabBarHidden } from '@/navigation/tab-bar';

export const unstable_settings = { anchor: 'inbox' };

/**
 * The app's native tab bar: UITabBarController on iOS (Liquid Glass on
 * iOS 26, a sidebar on iPad), Material 3 bottom navigation on Android.
 * Every other module lives in the More tab's stack ("(more)").
 */
export default function TabsLayout() {
    const t = useT();
    const { colors } = useTheme();
    const inbox = useUnreadConversationCount();
    const notifications = useUnreadNotificationCount();
    const hidden = useTabBarHidden();
    useSidebarPaint();
    return (
        <NativeTabs
            hidden={hidden}
            tintColor={colors.primary}
            backgroundColor={colors.surface}
            indicatorColor={colors.primarySoft}
            badgeBackgroundColor={colors.primary}
            labelVisibilityMode="labeled"
            minimizeBehavior="onScrollDown"
            sidebarAdaptable={IPAD_SIDEBAR}
        >
            <NativeTabs.Trigger name="inbox">
                <NativeTabs.Trigger.Label>
                    {t('nav.inbox')}
                </NativeTabs.Trigger.Label>
                <NativeTabs.Trigger.Icon
                    sf={{ default: 'tray', selected: 'tray.fill' }}
                    md="inbox"
                />
                <NativeTabs.Trigger.Badge hidden={!tabBadge(inbox)}>
                    {tabBadge(inbox)}
                </NativeTabs.Trigger.Badge>
            </NativeTabs.Trigger>
            <NativeTabs.Trigger name="contacts">
                <NativeTabs.Trigger.Label>
                    {t('nav.contacts')}
                </NativeTabs.Trigger.Label>
                <NativeTabs.Trigger.Icon
                    sf={{
                        default: 'person.crop.circle',
                        selected: 'person.crop.circle.fill',
                    }}
                    md="contacts"
                />
            </NativeTabs.Trigger>
            <NativeTabs.Trigger name="notifications">
                <NativeTabs.Trigger.Label>
                    {t('nav.notifications')}
                </NativeTabs.Trigger.Label>
                <NativeTabs.Trigger.Icon
                    sf={{ default: 'bell', selected: 'bell.fill' }}
                    md="notifications"
                />
                <NativeTabs.Trigger.Badge hidden={!tabBadge(notifications)}>
                    {tabBadge(notifications)}
                </NativeTabs.Trigger.Badge>
            </NativeTabs.Trigger>
            <NativeTabs.Trigger name="search">
                <NativeTabs.Trigger.Label>
                    {t('nav.search')}
                </NativeTabs.Trigger.Label>
                <NativeTabs.Trigger.Icon sf="magnifyingglass" md="search" />
            </NativeTabs.Trigger>
            <NativeTabs.Trigger name="(more)">
                <NativeTabs.Trigger.Label>
                    {t('nav.more')}
                </NativeTabs.Trigger.Label>
                <NativeTabs.Trigger.Icon
                    sf={{
                        default: 'ellipsis.circle',
                        selected: 'ellipsis.circle.fill',
                    }}
                    md="more_horiz"
                />
            </NativeTabs.Trigger>
        </NativeTabs>
    );
}
