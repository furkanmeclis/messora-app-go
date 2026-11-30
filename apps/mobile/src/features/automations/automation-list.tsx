import { Workflow } from 'lucide-react-native';
import { FlatList, RefreshControl, Switch, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useCan, useMe } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { formatWhen } from '@/features/notifications/center';
import { planReadOnly } from '@/features/gates/gates';
import { useI18n } from '@/i18n/i18n';
import {
    Badge,
    EmptyState,
    ErrorState,
    ListRow,
    SkeletonRow,
    useToast,
} from '@/ui';

import {
    canEnable,
    useAutomations,
    useSetActive,
    type Automation,
} from './api';
import { triggerLabel } from './format';

/** The automations with their trigger, last run and an on/off switch. */
export function AutomationList({
    selectedId,
    onSelect,
    header,
}: {
    selectedId?: string;
    onSelect: (a: Automation) => void;
    header?: React.ReactElement;
}) {
    const { t, intl } = useI18n();
    const { colors, spacing } = useTheme();
    const list = useAutomations();
    const items = list.data ?? [];

    let empty;
    if (list.isPending)
        empty = (
            <View testID="automations-loading">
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
                icon={Workflow}
                title={t('automations.emptyTitle')}
                body={t('automations.emptyBody')}
            />
        );

    return (
        <FlatList
            testID="automations-list"
            data={items}
            keyExtractor={(a) => a.id}
            ListHeaderComponent={header}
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
                        testID={`automation-row-${item.id}`}
                        title={item.name}
                        subtitle={[
                            triggerLabel(t, item.trigger_type),
                            item.last_run_at
                                ? t('automations.lastRun', {
                                      when: formatWhen(item.last_run_at, intl),
                                  })
                                : t('automations.neverRun'),
                            t('automations.runCount', {
                                count: item.run_count,
                            }),
                        ].join(' · ')}
                        selected={item.id === selectedId}
                        onPress={() => onSelect(item)}
                        trailing={<ActiveSwitch automation={item} />}
                    />
                </View>
            )}
        />
    );
}

/**
 * The on/off switch: needs automations.manage, a writable plan and no
 * open setup items (the panel's rule); shows a badge when it cannot change.
 */
export function ActiveSwitch({ automation: a }: { automation: Automation }) {
    const t = useI18n().t;
    const can = useCan();
    const me = useMe();
    const toast = useToast();
    const { colors } = useTheme();
    const set = useSetActive();
    const manage = can('automations.manage');
    if (!manage)
        return (
            <Badge
                tone={a.active ? 'success' : 'neutral'}
                label={a.active ? t('automations.on') : t('automations.off')}
            />
        );
    const blocked = !a.active && (!canEnable(a) || planReadOnly(me.data));
    return (
        <Switch
            testID={`automation-switch-${a.id}`}
            accessibilityLabel={t('automations.toggle', { name: a.name })}
            accessibilityHint={
                !canEnable(a) && !a.active
                    ? t('automations.setupOpen')
                    : undefined
            }
            value={a.active}
            disabled={set.isPending}
            trackColor={{ true: colors.primary, false: colors.borderStrong }}
            onValueChange={(v) => {
                if (v && blocked) {
                    toast.show(
                        planReadOnly(me.data)
                            ? t('automations.planReadOnly')
                            : t('automations.setupOpen'),
                        'error',
                    );
                    return;
                }
                set.mutate(
                    { id: a.id, active: v },
                    {
                        onSuccess: () =>
                            toast.show(
                                t(
                                    v
                                        ? 'automations.turnedOn'
                                        : 'automations.turnedOff',
                                    { name: a.name },
                                ),
                                'success',
                            ),
                        onError: (err) =>
                            toast.show(errorMessage(t, err), 'error'),
                    },
                );
            }}
        />
    );
}
