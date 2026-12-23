import { useLocalSearchParams } from 'expo-router';

import { TicketView } from '@/features/tickets/ticket-view';
import { ModuleGate } from '@/navigation/use-modules';

/** One ticket (from the list, a notification or a link). */
export default function TicketRoute() {
    const { id } = useLocalSearchParams<{ id: string }>();
    return (
        <ModuleGate module="tickets">
            <TicketView id={id} />
        </ModuleGate>
    );
}
