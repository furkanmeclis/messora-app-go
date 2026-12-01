import { useLocalSearchParams, useRouter } from 'expo-router';

import { OfferFormScreen } from '@/features/offers/offer-form';
import { ModuleGate } from '@/navigation/use-modules';

export default function EditOfferRoute() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const router = useRouter();
    const back = () =>
        router.canGoBack() ? router.back() : router.replace('/offers');
    return (
        <ModuleGate module="offers">
            <OfferFormScreen id={id} onDone={back} onCancel={back} />
        </ModuleGate>
    );
}
