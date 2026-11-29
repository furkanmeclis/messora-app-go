import { useLocalSearchParams, useRouter } from 'expo-router';

import { useLayout } from '@/design/layout';
import { ContactDetail } from '@/features/contacts/contact-detail';
import { ContactsScreen } from '@/features/contacts/contacts-screen';
import { useT } from '@/i18n/i18n';
import { OfflineBanner, Screen } from '@/ui';

/** A contact: its own screen on phones, the split view on tablets. */
export default function ContactRoute() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const router = useRouter();
    const { split } = useLayout();
    const t = useT();
    if (split) return <ContactsScreen initialId={id} />;
    const back = () =>
        router.canGoBack() ? router.back() : router.replace('/contacts');
    return (
        <Screen title={t('contacts.title')} onBack={back} scroll={false}>
            <OfflineBanner />
            <ContactDetail id={id} onDeleted={back} />
        </Screen>
    );
}
