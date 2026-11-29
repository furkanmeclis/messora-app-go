import { OffersScreen } from '@/features/offers/offers-screen';
import { ModuleGate } from '@/navigation/use-modules';

export default function OffersRoute() {
    return (
        <ModuleGate module="offers">
            <OffersScreen />
        </ModuleGate>
    );
}
