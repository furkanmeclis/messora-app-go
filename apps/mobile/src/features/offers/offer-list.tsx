import { Gift } from 'lucide-react-native';
import { FlatList, RefreshControl, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useTheme } from '@/design/theme';
import { useI18n } from '@/i18n/i18n';
import { EmptyState, ErrorState, ListRow, SkeletonRow } from '@/ui';

import { useOfferList } from './api';
import type { Offer } from './form';
import { formatPeriod, OfferImage, OfferStatusBadge } from './parts';

/** Every offer, latest end first, with its status and period. */
export function OfferList({
    selectedId,
    onSelect,
}: {
    selectedId?: string;
    onSelect: (o: Offer) => void;
}) {
    const { t, intl } = useI18n();
    const { colors, spacing } = useTheme();
    const list = useOfferList();
    let empty;
    if (list.isPending)
        empty = (
            <View testID="offers-loading">
                <SkeletonRow />
                <SkeletonRow />
                <SkeletonRow />
            </View>
        );
    else if (list.isError)
        empty = (
            <ErrorState
                body={errorMessage(t, list.error)}
                onRetry={() => void list.refetch()}
            />
        );
    else
        empty = (
            <EmptyState
                icon={Gift}
                title={t('offers.empty')}
                body={t('offers.emptyHint')}
            />
        );
    return (
        <FlatList
            testID="offers-list"
            data={list.data ?? []}
            keyExtractor={(o) => o.id}
            ListEmptyComponent={empty}
            contentContainerStyle={{
                paddingBottom: spacing.xxl,
                gap: spacing.xxs,
                flexGrow: 1,
            }}
            refreshControl={
                <RefreshControl
                    refreshing={list.isRefetching}
                    onRefresh={() => void list.refetch()}
                    tintColor={colors.primary}
                    colors={[colors.primary]}
                />
            }
            renderItem={({ item }) => (
                <View style={{ paddingHorizontal: spacing.sm }}>
                    <ListRow
                        testID={`offer-row-${item.id}`}
                        title={item.title}
                        subtitle={[
                            item.discount_text,
                            t('offers.period', formatPeriod(item, intl)),
                        ]
                            .filter(Boolean)
                            .join(' · ')}
                        leading={
                            <OfferImage
                                assetId={item.image_asset_id}
                                url={item.image_url}
                                size={44}
                            />
                        }
                        trailing={<OfferStatusBadge status={item.status} />}
                        selected={item.id === selectedId}
                        onPress={() => onSelect(item)}
                    />
                </View>
            )}
        />
    );
}
