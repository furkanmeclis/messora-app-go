import { useLocalSearchParams, useRouter } from 'expo-router';

import { NewTicketForm } from '@/features/support/new-ticket';
import { useT } from '@/i18n/i18n';
import { ModuleGate } from '@/navigation/use-modules';
import { Screen } from '@/ui';

/**
 * A new support ticket. `from` names the app screen the person was on
 * (sent as the ticket's page); other screens can link here with it.
 */
export default function NewTicketRoute() {
    const { from } = useLocalSearchParams<{ from?: string }>();
    const router = useRouter();
    const t = useT();
    const back = () =>
        router.canGoBack() ? router.back() : router.replace('/support');
    return (
        <ModuleGate module="support">
            <Screen title={t('support.newTicket')} onBack={back}>
                <NewTicketForm
                    fromRoute={from && from.startsWith('/') ? from : '/support'}
                    onCreated={(ticket) =>
                        router.replace(`/support/${ticket.id}` as never)
                    }
                />
            </Screen>
        </ModuleGate>
    );
}
