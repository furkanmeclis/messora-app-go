import { AutomationsScreen } from '@/features/automations/automations-screen';
import { ModuleGate } from '@/navigation/use-modules';

export default function AutomationsRoute() {
    return (
        <ModuleGate module="automations">
            <AutomationsScreen />
        </ModuleGate>
    );
}
