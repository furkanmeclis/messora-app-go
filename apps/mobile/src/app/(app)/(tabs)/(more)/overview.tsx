import { DashboardScreen } from '@/features/dashboard/dashboard-screen';
import { ModuleGate } from '@/navigation/use-modules';
import { ErrorBoundary } from '@/ui/error-boundary';

export default function OverviewRoute() {
    return (
        <ErrorBoundary>
            <ModuleGate module="overview">
                <DashboardScreen />
            </ModuleGate>
        </ErrorBoundary>
    );
}
