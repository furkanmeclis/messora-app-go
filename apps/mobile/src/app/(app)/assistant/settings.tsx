import { PersonalScreen } from '@/features/routines/personal-screen';
import { ModuleGate } from '@/navigation/use-modules';
import { ErrorBoundary } from '@/ui/error-boundary';

/** The member's own: Ora's memory and the greeting. */
export default function OraSettingsRoute() {
    return (
        <ErrorBoundary>
            <ModuleGate module="assistant">
                <PersonalScreen />
            </ModuleGate>
        </ErrorBoundary>
    );
}
