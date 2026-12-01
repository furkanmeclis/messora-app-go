import { Stack, useRouter } from 'expo-router';
import { MessagesSquare, SquarePen } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, View } from 'react-native';

import { useLayout } from '@/design/layout';
import { useDebounced } from '@/features/contacts/parts';
import { useTheme } from '@/design/theme';
import { useI18n } from '@/i18n/i18n';
import { HeaderButton, StateView, searchBarOptions } from '@/ui/kit';

import { ConversationList } from './conversation-list';
import { ConversationView } from './conversation-view';

/**
 * The inbox: a native large title with a search bar and the new
 * conversation action, then the list. Phones open a conversation over the
 * tabs; wide windows show the list and the conversation side by side
 * (rotating keeps the selection).
 */
export function InboxScreen({ initialId }: { initialId?: string }) {
    const { t } = useI18n();
    const router = useRouter();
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
    const debounced = useDebounced(q, 300);
    const current = selected ?? initialId;

    const list = (
        <ConversationList
            selectedId={split ? current : undefined}
            query={debounced}
            onSelect={(c) => {
                if (split) setSelected(c.id);
                else router.push(`/inbox/${c.id}`);
            }}
            onInfo={(c) =>
                router.push({ pathname: '/inbox/info', params: { id: c.id } })
            }
        />
    );

    return (
        <View testID="inbox-screen" style={{ flex: 1 }}>
            <Stack.Screen
                options={{
                    title: t('inbox.title'),
                    headerLargeTitle: Platform.OS === 'ios',
                    headerSearchBarOptions: searchBarOptions({
                        placeholder: t('inbox.filters.searchPlaceholder'),
                        onChange: setQ,
                    }),
                    headerRight: () => (
                        <HeaderButton
                            testID="inbox-new"
                            icon={SquarePen}
                            label={t('inbox.new.title')}
                            onPress={() => router.push('/contacts')}
                        />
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
