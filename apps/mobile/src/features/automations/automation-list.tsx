import { Workflow } from 'lucide-react-native';
import { Switch } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useCan, useMe } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { formatWhen } from '@/features/notifications/center';
import { planReadOnly } from '@/features/gates/gates';
import { useI18n } from '@/i18n/i18n';
import { Cell, NativeList, SheetIcon, useToast } from '@/ui/kit';

import {
    canEnable,
    useAutomations,
    useSetActive,
    type Automation,
} from './api';
import { triggerLabel } from './format';
import { triggerIcon } from './look';
import { Pill } from './parts';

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
    const list = useAutomations();
    return (
        <NativeList
            testID="automations-list"
            query={list}
            data={list.data ?? []}
            keyExtractor={(a) => a.id}
            header={header}
            extraData={selectedId}
            empty={{
                icon: Workflow,
                title: t('automations.emptyTitle'),
                body: t('automations.emptyBody'),
            }}
            renderItem={({ item }) => {
                const trigger = triggerLabel(t, item.trigger_type);
                const facts = [
                    item.last_run_at
                        ? t('automations.lastRun', {
                              when: formatWhen(item.last_run_at, intl),
                          })
                        : t('automations.neverRun'),
                    item.last_run_at
                        ? t('automations.runCount', { count: item.run_count })
                        : '',
                ]
                    .filter(Boolean)
                    .join(' · ');
                return (
                    <Cell
                        testID={`automation-row-${item.id}`}
                        title={item.name}
                        leading={
                            <SheetIcon
                                icon={triggerIcon(item.trigger_type)}
                                tone={item.active ? 'primary' : 'neutral'}
                            />
                        }
                        subtitle={`${trigger}\n${facts}`}
                        selected={item.id === selectedId}
                        accessibilityLabel={`${item.name}, ${trigger}, ${facts}`}
                        onPress={() => onSelect(item)}
                        accessories={<ActiveSwitch automation={item} />}
                    />
                );
            }}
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
            <Pill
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
