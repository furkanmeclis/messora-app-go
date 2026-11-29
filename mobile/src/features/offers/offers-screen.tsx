import { useRouter } from 'expo-router';
import { Gift, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { useCan } from '@/api/use-api';
import { useLayout } from '@/design/layout';
import { useT } from '@/i18n/i18n';
import { EmptyState, IconButton, OfflineBanner, Screen, SplitView } from '@/ui';

import { OfferDetail } from './offer-detail';
import { OfferList } from './offer-list';

/** The offers module: list, and the selected offer beside it on tablets. */
export function OffersScreen({ initialId }: { initialId?: string }) {
    const t = useT();
    const router = useRouter();
    const can = useCan();
    const { split } = useLayout();
    const [selected, setSelected] = useState<string | undefined>(initialId);
    return (
        <Screen
            testID="offers-screen"
            title={t('offers.title')}
            scroll={false}
            actions={
                can('templates.manage') ? (
                    <IconButton
                        testID="offers-add"
                        icon={Plus}
                        label={t('offers.new')}
                        tone="primary"
                        onPress={() => router.push('/offers/new' as never)}
                    />
                ) : null
            }
        >
            <OfflineBanner />
            <View style={{ flex: 1 }}>
                <SplitView
                    list={
                        <OfferList
                            selectedId={split ? selected : undefined}
                            onSelect={(o) =>
                                split
                                    ? setSelected(o.id)
                                    : router.push(`/offers/${o.id}` as never)
                            }
                        />
                    }
                    detail={
                        selected ? (
                            <OfferDetail
                                key={selected}
                                id={selected}
                                onDeleted={() => setSelected(undefined)}
                            />
                        ) : (
                            <EmptyState
                                icon={Gift}
                                title={t('offers.selectTitle')}
                            />
                        )
                    }
                />
            </View>
        </Screen>
    );
}
