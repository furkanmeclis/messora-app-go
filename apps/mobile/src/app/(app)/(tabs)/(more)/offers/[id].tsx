import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Pencil } from 'lucide-react-native';

import { useCan } from '@/api/use-api';
import { useLayout } from '@/design/layout';
import { OfferDetail } from '@/features/offers/offer-detail';
import { OffersScreen } from '@/features/offers/offers-screen';
import { useOffer } from '@/features/offers/api';
import { useT } from '@/i18n/i18n';
import { ModuleGate } from '@/navigation/use-modules';
import { HeaderButton } from '@/ui/kit';

/** An offer: its own screen on phones, the split view on tablets. */
export default function OfferRoute() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const router = useRouter();
    const { split } = useLayout();
    const t = useT();
    const can = useCan();
    const offer = useOffer(id);
    const back = () =>
        router.canGoBack() ? router.back() : router.replace('/offers');
    return (
        <ModuleGate module="offers">
            {split ? (
                <OffersScreen initialId={id} />
            ) : (
                <>
                    <Stack.Screen
                        options={{
                            title: offer.data?.title ?? t('offers.title'),
                            headerRight: can('templates.manage')
                                ? () => (
                                      <HeaderButton
                                          testID="offer-header-edit"
                                          icon={Pencil}
                                          label={t('offers.edit')}
                                          onPress={() =>
                                              router.push({
                                                  pathname: '/offers/edit',
                                                  params: { id },
                                              } as never)
                                          }
                                      />
                                  )
                                : undefined,
                        }}
                    />
                    <OfferDetail id={id} onDeleted={back} />
                </>
            )}
        </ModuleGate>
    );
}
