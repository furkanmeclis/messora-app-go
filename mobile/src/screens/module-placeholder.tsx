import { Badge, EmptyState, Screen, SkeletonRow, SplitView } from '@/ui';
import { useT } from '@/i18n/i18n';
import { findModule, type ModuleKey } from '@/navigation/modules';
import { View } from 'react-native';

/**
 * A module that later issues of the Messora Mobile project fill in. List
 * modules show the list/detail layout they will use on tablets.
 */
export function ModulePlaceholder({
    module: key,
    split = false,
}: {
    module: ModuleKey;
    split?: boolean;
}) {
    const t = useT();
    const m = findModule(key)!;
    const title = t(m.title);
    const empty = (
        <EmptyState
            icon={m.icon}
            title={t('states.placeholderTitle', { module: title })}
            body={t('states.placeholderBody')}
            action={<Badge tone="primary" label={t('common.comingSoon')} />}
        />
    );
    if (!split)
        return (
            <Screen title={title}>
                <View testID={`placeholder-${key}`} style={{ flex: 1 }}>
                    {empty}
                </View>
            </Screen>
        );
    return (
        <Screen title={title} scroll={false}>
            <View testID={`placeholder-${key}`} style={{ flex: 1 }}>
                <SplitView
                    list={
                        <View style={{ flex: 1 }}>
                            <SkeletonRow />
                            <SkeletonRow />
                            <SkeletonRow />
                            {empty}
                        </View>
                    }
                    detail={
                        <EmptyState
                            icon={m.icon}
                            title={t('states.selectItem')}
                        />
                    }
                />
            </View>
        </Screen>
    );
}
