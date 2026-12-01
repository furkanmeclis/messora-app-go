import { useLocalSearchParams } from 'expo-router';

import { AssistantScreen } from '@/features/assistant/assistant-screen';
import { ModuleGate } from '@/navigation/use-modules';

/** The assistant; `?c=` selects a chat beside the list on tablets. */
export default function AssistantRoute() {
    const { c } = useLocalSearchParams<{ c?: string }>();
    return (
        <ModuleGate module="assistant">
            <AssistantScreen
                initialId={typeof c === 'string' ? c : undefined}
            />
        </ModuleGate>
    );
}
