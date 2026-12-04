import { AiAppsScreen } from '@/features/ai-apps/ai-apps-screen';
import { ModuleGate } from '@/navigation/use-modules';
import { ErrorBoundary } from '@/ui/error-boundary';

export default function AiAppsRoute() {
    return (
        <ErrorBoundary>
            <ModuleGate module="ai-apps">
                <AiAppsScreen />
            </ModuleGate>
        </ErrorBoundary>
    );
}
