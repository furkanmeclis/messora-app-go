import { useLocalSearchParams } from 'expo-router';

import { RoutinesScreen } from '@/features/routines/routines-screen';
import { ModuleGate } from '@/navigation/use-modules';
import { ErrorBoundary } from '@/ui/error-boundary';

/** What Ora does by itself; `?run=` opens one run (notifications). */
export default function RoutinesRoute() {
    const { run } = useLocalSearchParams<{ run?: string }>();
    return (
        <ErrorBoundary>
            <ModuleGate module="assistant">
                <RoutinesScreen
                    runId={typeof run === 'string' ? run : undefined}
                />
            </ModuleGate>
        </ErrorBoundary>
    );
}
