import { Stack, useRouter } from 'expo-router';
import { UserPlus } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, View } from 'react-native';

import { useCan } from '@/api/use-api';
import { useLayout } from '@/design/layout';
import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import { HeaderButton, searchBarOptions } from '@/ui/kit';

import { ContactDetail, NoContactSelected } from './contact-detail';
import { ContactList } from './contact-list';
import { useDebounced } from './parts';

/**
 * The contacts tab: a native large title with a search bar and the add
 * action, then the list. Phones push a contact's screen; wide windows keep
 * the list and the selected contact side by side.
 */
export function ContactsScreen({ initialId }: { initialId?: string }) {
    const t = useT();
    const router = useRouter();
    const can = useCan();
    const { split, listWidth } = useLayout();
    const { colors } = useTheme();
    const [selected, setSelected] = useState<string | undefined>(initialId);
    const [q, setQ] = useState('');
    const query = useDebounced(q.trim(), 300);

    const list = (
        <ContactList
            query={query}
            selectedId={split ? selected : undefined}
            onSelect={(c) =>
                split
                    ? setSelected(c.id)
                    : router.push(`/contacts/${c.id}` as never)
            }
        />
    );

    return (
        <View testID="contacts-screen" style={{ flex: 1 }}>
            <Stack.Screen
                options={{
                    title: t('contacts.title'),
                    headerLargeTitle: Platform.OS === 'ios',
                    headerSearchBarOptions: searchBarOptions({
                        placeholder: t('contacts.searchPlaceholder'),
                        onChange: setQ,
                    }),
                    headerRight: can('contacts.create')
                        ? () => (
                              <HeaderButton
                                  testID="contacts-add"
                                  icon={UserPlus}
                                  label={t('contacts.add')}
                                  onPress={() =>
                                      router.push('/contacts/new' as never)
                                  }
                              />
                          )
                        : undefined,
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
                        {selected ? (
                            <ContactDetail
                                key={selected}
                                id={selected}
                                onDeleted={() => setSelected(undefined)}
                            />
                        ) : (
                            <NoContactSelected />
                        )}
                    </View>
                </View>
            ) : (
                list
            )}
        </View>
    );
}
