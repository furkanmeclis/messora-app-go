import { Stack, useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Bell, MessagesSquare, SquarePen } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { useApi } from '@/api/use-api';
import { useLayout } from '@/design/layout';
import { useTheme } from '@/design/theme';
import { useDepartmentsMode } from '@/features/departments/api';
import { StatusButton } from '@/features/departments/status-sheet';
import { useUnreadNotificationCount } from '@/features/notifications/api';
import { browserUrl, type Target } from '@/features/search/search-logic';
import { useDebounced } from '@/features/search/use-search';
import { useI18n } from '@/i18n/i18n';
import { tabBadge } from '@/navigation/app-routes';
import { useOraTab } from '@/navigation/use-modules';
import {
    HeaderButton,
    StateView,
    searchBarOptions,
    tabTitleOptions,
} from '@/ui/kit';

import { ConversationList } from './conversation-list';
import { ConversationView } from './conversation-view';
import { InboxSearch } from './inbox-search';
import type { InboxChip } from './list-logic';
import { WaitingStrip } from './waiting-strip';

/** The notifications, where Ora has their tab: a bell with the unread. */
function NotificationsBell() {
    const { t } = useI18n();
    const router = useRouter();
    const unread = useUnreadNotificationCount();
    return (
        <HeaderButton
            testID="inbox-notifications"
            icon={Bell}
            label={
                unread > 0
                    ? `${t('nav.notifications')}, ${t('notifications.unreadCount', { count: unread })}`
                    : t('nav.notifications')
            }
            badge={tabBadge(unread)}
            onPress={() => router.push('/notifications')}
        />
    );
}

/**
 * The inbox: a native large title with a search bar (the global search,
 * narrowed to conversations) and the new conversation action, then the
 * strip that says how many things wait (opening the overview) and the list. Phones open a conversation over the
 * tabs; wide windows show the list and the conversation side by side
 * (rotating keeps the selection).
 */
export function InboxScreen({
    initialId,
    initialChip,
}: {
    initialId?: string;
    /** The chip a link opens the list with. */
    initialChip?: InboxChip;
}) {
    const { t } = useI18n();
    const router = useRouter();
    const { ws } = useApi();
    const { split, listWidth } = useLayout();
    const { colors } = useTheme();
    const [selected, setSelected] = useState<string | undefined>(initialId);
    // A deep link selects its conversation (tablets).
    const [linked, setLinked] = useState(initialId);
    if (initialId !== linked) {
        setLinked(initialId);
        if (initialId) setSelected(initialId);
    }
    const [q, setQ] = useState('');
    const debounced = useDebounced(q);
    const current = selected ?? initialId;
    const mode = useDepartmentsMode();
    const ora = useOraTab();

    const all = (
        <ConversationList
            selectedId={split ? current : undefined}
            initialChip={initialChip}
            query={debounced}
            top={<WaitingStrip />}
            onSelect={(c) => {
                if (split) setSelected(c.id);
                else router.push(`/inbox/${c.id}`);
            }}
            onInfo={(c) =>
                router.push({ pathname: '/inbox/info', params: { id: c.id } })
            }
        />
    );

    const open = (target: Target) => {
        if (target.kind !== 'native') {
            void WebBrowser.openBrowserAsync(browserUrl(ws.origin, target));
            return;
        }
        // Beside the list, a found conversation opens in its place.
        const id = /^\/inbox\/([0-9a-f-]{36})$/.exec(target.href)?.[1];
        if (split && id) setSelected(id);
        else router.push(target.href as never, { withAnchor: true });
    };
    const list = q.trim() ? (
        <InboxSearch text={q} query={debounced} onOpen={open} fallback={all} />
    ) : (
        all
    );

    return (
        <View testID="inbox-screen" style={{ flex: 1 }}>
            <Stack.Screen
                options={{
                    ...tabTitleOptions(t('inbox.title')),
                    headerSearchBarOptions: searchBarOptions({
                        placeholder: t('inbox.filters.searchPlaceholder'),
                        onChange: setQ,
                    }),
                    headerLeft: () => <StatusButton assigns={mode !== null} />,
                    headerRight: () => (
                        <View style={{ flexDirection: 'row', gap: 4 }}>
                            {ora ? <NotificationsBell /> : null}
                            <HeaderButton
                                testID="inbox-new"
                                icon={SquarePen}
                                label={t('inbox.new.title')}
                                onPress={() => router.push('/contacts')}
                            />
                        </View>
                    ),
                }}
            />
            {split ? (
                <View style={{ flex: 1, flexDirection: 'row' }}>
                    <View
                        testID="split-list"
                        style={{
                            width: listWidth,
                            borderRightWidth: 1,
                            borderRightColor: colors.border,
                        }}
                    >
                        {list}
                    </View>
                    <View testID="split-detail" style={{ flex: 1 }}>
                        {current ? (
                            <ConversationView key={current} id={current} />
                        ) : (
                            <StateView
                                kind="empty"
                                icon={MessagesSquare}
                                title={t('states.selectItem')}
                            />
                        )}
                    </View>
                </View>
            ) : (
                list
            )}
        </View>
    );
}
