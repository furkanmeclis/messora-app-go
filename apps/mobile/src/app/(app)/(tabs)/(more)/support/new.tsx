import { useLocalSearchParams, useRouter } from 'expo-router';

import { NewTicketForm } from '@/features/support/new-ticket';
import { ModuleGate } from '@/navigation/use-modules';

/**
 * A new support ticket. `from` names the app screen the person was on
 * (sent as the ticket's page); other screens can link here with it.
 */
export default function NewTicketRoute() {
    const { from } = useLocalSearchParams<{ from?: string }>();
    const router = useRouter();
    return (
        <ModuleGate module="support">
            <NewTicketForm
                fromRoute={from && from.startsWith('/') ? from : '/support'}
                onCreated={(ticket) =>
                    router.replace(`/support/${ticket.id}` as never)
                }
            />
        </ModuleGate>
    );
}
