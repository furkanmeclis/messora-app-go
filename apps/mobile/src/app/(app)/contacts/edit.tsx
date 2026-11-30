import { useLocalSearchParams, useRouter } from 'expo-router';

import { errorMessage } from '@/api/error-message';
import { useContact } from '@/features/contacts/api';
import { ContactFormScreen } from '@/features/contacts/contact-form';
import { useT } from '@/i18n/i18n';
import { ErrorState, LoadingState, Screen } from '@/ui';

export default function EditContact() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const router = useRouter();
    const t = useT();
    const contact = useContact(id);
    if (contact.data) return <ContactFormScreen contact={contact.data} />;
    return (
        <Screen title={t('contacts.editTitle')} onBack={() => router.back()}>
            {contact.isPending ? (
                <LoadingState />
            ) : (
                <ErrorState
                    body={errorMessage(t, contact.error)}
                    onRetry={() => void contact.refetch()}
                />
            )}
        </Screen>
    );
}
