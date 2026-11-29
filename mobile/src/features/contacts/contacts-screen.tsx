import { useRouter } from 'expo-router';
import { UserPlus } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { useCan } from '@/api/use-api';
import { useLayout } from '@/design/layout';
import { useT } from '@/i18n/i18n';
import { IconButton, OfflineBanner, Screen, SplitView } from '@/ui';

import { ContactDetail, NoContactSelected } from './contact-detail';
import { ContactList } from './contact-list';

/**
 * The contacts tab. Phones show the list and push a contact's screen;
 * wide windows keep the list and the selected contact side by side.
 */
export function ContactsScreen({ initialId }: { initialId?: string }) {
    const t = useT();
    const router = useRouter();
    const can = useCan();
    const { split } = useLayout();
    const [selected, setSelected] = useState<string | undefined>(initialId);
    return (
        <Screen
            testID="contacts-screen"
            title={t('contacts.title')}
            scroll={false}
            actions={
                can('contacts.create') ? (
                    <IconButton
                        testID="contacts-add"
                        icon={UserPlus}
                        label={t('contacts.add')}
                        tone="primary"
                        onPress={() => router.push('/contacts/new' as never)}
                    />
                ) : null
            }
        >
            <OfflineBanner />
            <View style={{ flex: 1 }}>
                <SplitView
                    list={
                        <ContactList
                            selectedId={split ? selected : undefined}
                            onSelect={(c) =>
                                split
                                    ? setSelected(c.id)
                                    : router.push(`/contacts/${c.id}` as never)
                            }
                        />
                    }
                    detail={
                        selected ? (
                            <ContactDetail
                                key={selected}
                                id={selected}
                                onDeleted={() => setSelected(undefined)}
                            />
                        ) : (
                            <NoContactSelected />
                        )
                    }
                />
            </View>
        </Screen>
    );
}
