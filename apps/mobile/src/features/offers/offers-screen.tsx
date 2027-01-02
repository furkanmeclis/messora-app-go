import { Stack, useRouter } from 'expo-router';
import { Gift, ListFilter, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { useCan } from '@/api/use-api';
import { useLayout } from '@/design/layout';
import { useTheme } from '@/design/theme';
import { useDebounced } from '@/features/contacts/parts';
import { useT } from '@/i18n/i18n';
import { OfflineBanner } from '@/ui/error-boundary';
import {
    ChipBar,
    HeaderButton,
    MenuChip,
    StateView,
    searchBarOptions,
    hasLargeTitle,
} from '@/ui/kit';

import { OfferDetail } from './offer-detail';
import { OfferList, type OfferStatusFilter } from './offer-list';

const STATUSES = ['active', 'scheduled', 'draft', 'expired'] as const;

/**
 * The offers module: a native large title with a search bar and the new
 * offer action, a status filter, the list; on wide windows the selected
 * offer beside it.
 */
export function OffersScreen({ initialId }: { initialId?: string }) {
    const t = useT();
    const router = useRouter();
    const can = useCan();
    const { colors } = useTheme();
    const { split, listWidth } = useLayout();
    const [selected, setSelected] = useState<string | undefined>(initialId);
    const [q, setQ] = useState('');
    const query = useDebounced(q, 200);
    const [status, setStatus] = useState<OfferStatusFilter>('all');

    const header = (
        <View>
            <ChipBar label={t('offers.statusFilter')}>
                <MenuChip
                    testID="offers-status"
                    icon={ListFilter}
                    label={t('offers.statusFilter')}
                    value={status === 'all' ? '-' : status}
                    options={[
                        { id: '-', title: t('offers.allStatuses') },
                        ...STATUSES.map((s) => ({
                            id: s,
                            title: t(`offers.statuses.${s}`),
                        })),
                    ]}
                    onChange={(id) =>
                        setStatus(
                            id === '-' ? 'all' : (id as OfferStatusFilter),
                        )
                    }
                />
            </ChipBar>
            <OfflineBanner />
        </View>
    );
    const create = () => router.push('/offers/new' as never);
    const list = (
        <OfferList
            selectedId={split ? selected : undefined}
            query={query}
            status={status}
            header={header}
            onCreate={can('templates.manage') ? create : undefined}
            onSelect={(o) =>
                split
                    ? setSelected(o.id)
                    : router.push(`/offers/${o.id}` as never)
            }
        />
    );

    return (
        <View testID="offers-screen" style={{ flex: 1 }}>
            <Stack.Screen
                options={{
                    title: t('offers.title'),
                    headerLargeTitle: hasLargeTitle(t('offers.title')),
                    headerSearchBarOptions: searchBarOptions({
                        placeholder: t('offers.searchPlaceholder'),
                        onChange: setQ,
                    }),
                    headerRight: can('templates.manage')
                        ? () => (
                              <HeaderButton
                                  testID="offers-add"
                                  icon={Plus}
                                  label={t('offers.new')}
                                  onPress={create}
                              />
                          )
                        : undefined,
                }}
            />
            {split ? (
                <View style={{ flex: 1, flexDirection: 'row' }}>
                    <View
                        testID="split-list"
                        style={{
                            width: listWidth,
                            borderRightWidth: 1,
                            borderRightColor: colors.border,
                        }}
                    >
                        {list}
                    </View>
                    <View testID="split-detail" style={{ flex: 1 }}>
                        {selected ? (
                            <OfferDetail
                                key={selected}
                                id={selected}
                                onDeleted={() => setSelected(undefined)}
                            />
                        ) : (
                            <StateView
                                kind="empty"
                                icon={Gift}
                                title={t('offers.selectTitle')}
                            />
                        )}
                    </View>
                </View>
            ) : (
                list
            )}
        </View>
    );
}
