import { AgentsScreen } from '@/features/agents/agents-screen';
import { ModuleGate } from '@/navigation/use-modules';

export default function AgentsRoute() {
    return (
        <ModuleGate module="agents">
            <AgentsScreen />
        </ModuleGate>
    );
}
