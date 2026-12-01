import { Redirect, useLocalSearchParams } from 'expo-router';

import { useLayout } from '@/design/layout';
import { TicketView } from '@/features/support/ticket-view';
import { ModuleGate } from '@/navigation/use-modules';
import { ErrorBoundary } from '@/ui/error-boundary';

/**
 * A support ticket's thread, over the tabs like a conversation so its
 * composer sits on the keyboard and the screen's bottom edge. Wide windows
 * open the module with the ticket beside the list.
 */
export default function TicketRoute() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const { split } = useLayout();
    if (split)
        return <Redirect href={{ pathname: '/support', params: { c: id } }} />;
    return (
        <ErrorBoundary>
            <ModuleGate module="support">
                <TicketView id={id} />
            </ModuleGate>
        </ErrorBoundary>
    );
}
