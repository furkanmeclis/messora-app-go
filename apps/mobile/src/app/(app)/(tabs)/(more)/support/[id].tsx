import { useLocalSearchParams } from 'expo-router';

import { useLayout } from '@/design/layout';
import { SupportScreen } from '@/features/support/support-screen';
import { TicketView } from '@/features/support/ticket-view';
import { ModuleGate } from '@/navigation/use-modules';

/** A support ticket: its own chat on phones, the split view on tablets. */
export default function TicketRoute() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const { split } = useLayout();
    if (split) return <SupportScreen initialId={id} />;
    return (
        <ModuleGate module="support">
            <TicketView id={id} />
        </ModuleGate>
    );
}
