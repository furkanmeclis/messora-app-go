import { Stack, useLocalSearchParams, useRouter } from 'expo-router';

import { useLayout } from '@/design/layout';
import { useContact } from '@/features/contacts/api';
import { ContactDetail } from '@/features/contacts/contact-detail';
import { ContactsScreen } from '@/features/contacts/contacts-screen';
import { displayName } from '@/features/contacts/helpers';
import { useT } from '@/i18n/i18n';

/** A contact: its own screen on phones, the split view on tablets. */
export default function ContactRoute() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const router = useRouter();
    const { split } = useLayout();
    const t = useT();
    const contact = useContact(split ? undefined : id);
    if (split) return <ContactsScreen initialId={id} />;
    const back = () =>
        router.canGoBack() ? router.back() : router.replace('/contacts');
    return (
        <>
            <Stack.Screen
                options={{
                    title: contact.data
                        ? displayName(t, contact.data)
                        : t('contacts.title'),
                }}
            />
            <ContactDetail id={id} onDeleted={back} />
        </>
    );
}
