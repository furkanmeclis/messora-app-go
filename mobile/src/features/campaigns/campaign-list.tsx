import { Megaphone } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import {
    ActivityIndicator,
    FlatList,
    RefreshControl,
    View,
} from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useTheme } from '@/design/theme';
import { formatWhen } from '@/features/notifications/center';
import { useI18n } from '@/i18n/i18n';
import {
    Badge,
    Chip,
    ChipRow,
    EmptyState,
    ErrorState,
    PressableScale,
    SkeletonRow,
    Text,
} from '@/ui';

import { useCampaignList, useCampaignsLive } from './api';
import {
    CAMPAIGN_STATUSES,
    count,
    progressOf,
    statusTone,
    type Campaign,
    type CampaignStatus,
} from './model';

/** One campaign: name, status, template and a live progress bar. */
export function CampaignRow({
    campaign: c,
    selected,
    onPress,
}: {
    campaign: Campaign;
    selected?: boolean;
    onPress: () => void;
}) {
    const { t, intl } = useI18n();
    const { colors, spacing, radius } = useTheme();
    const p = progressOf(c);
    const status = t(`campaigns.status.${c.status}`);
    const sub =
        c.status === 'scheduled' && c.scheduled_at
            ? t('campaigns.scheduledFor', {
                  when: formatWhen(c.scheduled_at, intl),
              })
            : p.total > 0
              ? t('campaigns.rowProgress', {
                    done: count(p.done, intl),
                    total: count(p.total, intl),
                })
              : c.template_name;
    return (
        <PressableScale
            testID={`campaign-row-${c.id}`}
            role="button"
            accessibilityLabel={`${c.name}, ${status}, ${sub}`}
            accessibilityState={{ selected }}
            pressedScale={0.99}
            onPress={onPress}
            style={{
                marginHorizontal: spacing.sm,
                padding: spacing.md,
                gap: spacing.sm,
                minHeight: 44,
                borderRadius: radius.lg,
                backgroundColor: selected ? colors.primarySoft : 'transparent',
            }}
        >
            <View
                style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.sm,
                }}
            >
                <Text variant="label" numberOfLines={1} style={{ flex: 1 }}>
                    {c.name}
                </Text>
                <Badge tone={statusTone(c.status)} label={status} />
            </View>
            <Text variant="caption" color="textMuted" numberOfLines={1}>
                {sub}
            </Text>
            {p.total > 0 && c.status !== 'draft' ? (
                <View importantForAccessibility="no-hide-descendants">
                    <ProgressLine campaign={c} />
                </View>
            ) : null}
        </PressableScale>
    );
}

function ProgressLine({ campaign }: { campaign: Campaign }) {
    const p = progressOf(campaign);
    const { colors, radius } = useTheme();
    return (
        <View
            style={{
                height: 6,
                borderRadius: radius.full,
                backgroundColor: colors.surfaceSunken,
                overflow: 'hidden',
                flexDirection: 'row',
            }}
        >
            <View
                style={{
                    width: `${(p.total ? (p.done - p.failed) / p.total : 0) * 100}%`,
                    backgroundColor: colors.primary,
                }}
            />
            <View
                style={{
                    width: `${(p.total ? p.failed / p.total : 0) * 100}%`,
                    backgroundColor: colors.danger,
                }}
            />
        </View>
    );
}

/** Status-filtered campaigns, live, page by page, pull to refresh. */
export function CampaignList({
    selectedId,
    onSelect,
}: {
    selectedId?: string;
    onSelect: (c: Campaign) => void;
}) {
    const { t } = useI18n();
    const { colors, spacing } = useTheme();
    const [status, setStatus] = useState<CampaignStatus | undefined>();
    const list = useCampaignList(status);
    useCampaignsLive();
    const items = useMemo(
        () => list.data?.pages.flatMap((p) => p.data) ?? [],
        [list.data],
    );
    const header = (
        <View
            accessibilityLabel={t('campaigns.filter')}
            style={{ paddingVertical: spacing.xs }}
        >
            <ChipRow>
                <Chip
                    testID="campaigns-status-all"
                    label={t('campaigns.all')}
                    selected={!status}
                    onPress={() => setStatus(undefined)}
                />
                {CAMPAIGN_STATUSES.filter((s) => s !== 'preparing').map((s) => (
                    <Chip
                        key={s}
                        testID={`campaigns-status-${s}`}
                        label={t(`campaigns.status.${s}`)}
                        selected={status === s}
                        onPress={() => setStatus(status === s ? undefined : s)}
                    />
                ))}
            </ChipRow>
        </View>
    );
    let empty;
    if (list.isPending)
        empty = (
            <View testID="campaigns-loading">
                <SkeletonRow />
                <SkeletonRow />
                <SkeletonRow />
            </View>
        );
    else if (list.isError && items.length === 0)
        empty = (
            <ErrorState
                body={errorMessage(t, list.error)}
                onRetry={() => void list.refetch()}
            />
        );
    else
        empty = (
            <EmptyState
                icon={Megaphone}
                title={t('campaigns.emptyTitle')}
                body={
                    status
                        ? t('campaigns.emptyFiltered')
                        : t('campaigns.emptyBody')
                }
            />
        );
    return (
        <FlatList
            testID="campaigns-list"
            data={items}
            keyExtractor={(c) => c.id}
            ListHeaderComponent={header}
            ListEmptyComponent={empty}
            contentContainerStyle={{
                paddingBottom: spacing.xxl,
                gap: spacing.xxs,
                flexGrow: 1,
            }}
            onEndReachedThreshold={0.4}
            onEndReached={() => {
                if (list.hasNextPage && !list.isFetchingNextPage)
                    void list.fetchNextPage();
            }}
            refreshControl={
                <RefreshControl
                    refreshing={list.isRefetching && !list.isFetchingNextPage}
                    onRefresh={() => void list.refetch()}
                    tintColor={colors.primary}
                    colors={[colors.primary]}
                />
            }
            ListFooterComponent={
                list.isFetchingNextPage ? (
                    <View
                        accessibilityLabel={t('states.loadMore')}
                        style={{ padding: spacing.lg }}
                    >
                        <ActivityIndicator color={colors.primary} />
                    </View>
                ) : undefined
            }
            renderItem={({ item }) => (
                <CampaignRow
                    campaign={item}
                    selected={item.id === selectedId}
                    onPress={() => onSelect(item)}
                />
            )}
        />
    );
}
