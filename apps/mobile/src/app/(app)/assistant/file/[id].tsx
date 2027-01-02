import { useLocalSearchParams } from 'expo-router';

import { FilePreview } from '@/features/assistant/preview';
import { ModuleGate } from '@/navigation/use-modules';
import { ErrorBoundary } from '@/ui/error-boundary';

/** A file Ora prepared, to look at before it is downloaded. */
export default function AssistantFileRoute() {
    const { id } = useLocalSearchParams<{ id: string }>();
    return (
        <ErrorBoundary>
            <ModuleGate module="assistant">
                <FilePreview id={id} />
            </ModuleGate>
        </ErrorBoundary>
    );
}
