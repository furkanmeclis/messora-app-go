import { MarketScreen } from '@/features/market/market-screen';
import { ModuleGate } from '@/navigation/use-modules';
import { ErrorBoundary } from '@/ui/error-boundary';

export default function MarketRoute() {
    return (
        <ErrorBoundary>
            <ModuleGate module="market">
                <MarketScreen />
            </ModuleGate>
        </ErrorBoundary>
    );
}
