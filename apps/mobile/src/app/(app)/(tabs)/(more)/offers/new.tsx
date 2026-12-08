import { useRouter } from 'expo-router';

import { OfferGuideScreen } from '@/features/offers/offer-guide';
import { ModuleGate } from '@/navigation/use-modules';

export default function NewOfferRoute() {
    const router = useRouter();
    const back = () =>
        router.canGoBack() ? router.back() : router.replace('/offers');
    return (
        <ModuleGate module="offers">
            <OfferGuideScreen
                onCancel={back}
                onDone={(o) => router.replace(`/offers/${o.id}` as never)}
            />
        </ModuleGate>
    );
}
