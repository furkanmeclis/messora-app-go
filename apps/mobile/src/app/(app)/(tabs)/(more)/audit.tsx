import { AuditScreen } from '@/features/audit/audit-screen';
import { ModuleGate } from '@/navigation/use-modules';
import { ErrorBoundary } from '@/ui/error-boundary';

export default function AuditRoute() {
    return (
        <ErrorBoundary>
            <ModuleGate module="audit">
                <AuditScreen />
            </ModuleGate>
        </ErrorBoundary>
    );
}
