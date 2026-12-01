import { Stack, useLocalSearchParams } from 'expo-router';

import { errorMessage } from '@/api/error-message';
import { useContact } from '@/features/contacts/api';
import { ContactFormScreen } from '@/features/contacts/contact-form';
import { useT } from '@/i18n/i18n';
import { StateView } from '@/ui/kit';

export default function EditContact() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const t = useT();
    const contact = useContact(id);
    if (contact.data) return <ContactFormScreen contact={contact.data} />;
    return (
        <>
            <Stack.Screen options={{ title: t('contacts.editTitle') }} />
            {contact.isPending ? (
                <StateView kind="loading" />
            ) : (
                <StateView
                    kind="error"
                    body={errorMessage(t, contact.error)}
                    onRetry={() => void contact.refetch()}
                />
            )}
        </>
    );
}
