import { TeamScreen } from '@/features/team/team-screen';
import { ModuleGate } from '@/navigation/use-modules';
import { ErrorBoundary } from '@/ui/error-boundary';

export default function TeamRoute() {
    return (
        <ErrorBoundary>
            <ModuleGate module="team">
                <TeamScreen />
            </ModuleGate>
        </ErrorBoundary>
    );
}
