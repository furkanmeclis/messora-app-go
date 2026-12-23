import { TicketsScreen } from '@/features/tickets/tickets-screen';
import { ModuleGate } from '@/navigation/use-modules';

export default function TicketsRoute() {
    return (
        <ModuleGate module="tickets">
            <TicketsScreen />
        </ModuleGate>
    );
}
