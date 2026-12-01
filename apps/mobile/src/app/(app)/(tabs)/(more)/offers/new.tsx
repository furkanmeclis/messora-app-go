import { useRouter } from 'expo-router';

import { OfferFormScreen } from '@/features/offers/offer-form';
import { ModuleGate } from '@/navigation/use-modules';

export default function NewOfferRoute() {
    const router = useRouter();
    const back = () =>
        router.canGoBack() ? router.back() : router.replace('/offers');
    return (
        <ModuleGate module="offers">
            <OfferFormScreen
                onCancel={back}
                onDone={(o) => router.replace(`/offers/${o.id}` as never)}
            />
        </ModuleGate>
    );
}
