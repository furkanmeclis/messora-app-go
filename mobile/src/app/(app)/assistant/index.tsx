import { AssistantScreen } from '@/features/assistant/assistant-screen';
import { ModuleGate } from '@/navigation/use-modules';

export default function AssistantRoute() {
    return (
        <ModuleGate module="assistant">
            <AssistantScreen />
        </ModuleGate>
    );
}
