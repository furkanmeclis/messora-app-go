import { useRouter } from 'expo-router';

import { OfferFormScreen } from '@/features/offers/offer-form';
import { useT } from '@/i18n/i18n';
import { ModuleGate } from '@/navigation/use-modules';
import { Screen } from '@/ui';

export default function NewOfferRoute() {
    const router = useRouter();
    const t = useT();
    const back = () =>
        router.canGoBack() ? router.back() : router.replace('/offers');
    return (
        <ModuleGate module="offers">
            <Screen title={t('offers.new')} onBack={back} scroll={false}>
                <OfferFormScreen
                    onDone={(o) => router.replace(`/offers/${o.id}` as never)}
                />
            </Screen>
        </ModuleGate>
    );
}
