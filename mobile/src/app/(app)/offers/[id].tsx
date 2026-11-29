import { useLocalSearchParams, useRouter } from 'expo-router';

import { useLayout } from '@/design/layout';
import { OfferDetail } from '@/features/offers/offer-detail';
import { OffersScreen } from '@/features/offers/offers-screen';
import { useT } from '@/i18n/i18n';
import { ModuleGate } from '@/navigation/use-modules';
import { OfflineBanner, Screen } from '@/ui';

/** An offer: its own screen on phones, the split view on tablets. */
export default function OfferRoute() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const router = useRouter();
    const { split } = useLayout();
    const t = useT();
    const back = () =>
        router.canGoBack() ? router.back() : router.replace('/offers');
    return (
        <ModuleGate module="offers">
            {split ? (
                <OffersScreen initialId={id} />
            ) : (
                <Screen title={t('offers.title')} onBack={back} scroll={false}>
                    <OfflineBanner />
                    <OfferDetail id={id} onDeleted={back} />
                </Screen>
            )}
        </ModuleGate>
    );
}
