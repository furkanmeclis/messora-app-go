import { ChannelsScreen } from '@/features/channels/channels-screen';
import { ModuleGate } from '@/navigation/use-modules';
import { ErrorBoundary } from '@/ui/error-boundary';

export default function ChannelsRoute() {
    return (
        <ErrorBoundary>
            <ModuleGate module="channels">
                <ChannelsScreen />
            </ModuleGate>
        </ErrorBoundary>
    );
}
