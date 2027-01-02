import { Minus, Plus, Users } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import {
    ErrorNotice,
    FilterChip,
    NativeSheet,
    SheetRow,
    SheetSection,
    StateView,
} from '@/ui/kit';

import { useContactGroups } from './api';

export type BulkGroupChoice = {
    action: 'add_to_group' | 'remove_from_group';
    groupId: string;
    name: string;
};

/**
 * A group for the selected contacts: add them to it or take them out. Mount
 * it with a `key` per opening so each starts with nothing picked.
 */
export function BulkGroupSheet({
    visible,
    subtitle,
    onClose,
    onApply,
}: {
    visible: boolean;
    /** How many contacts it is for. */
    subtitle: string;
    onClose: () => void;
    onApply: (choice: BulkGroupChoice) => void;
}) {
    const t = useT();
    const { spacing } = useTheme();
    const groups = useContactGroups(visible);
    const [remove, setRemove] = useState(false);
    const [picked, setPicked] = useState<string | null>(null);
    const group = groups.data?.find((g) => g.id === picked);
    return (
        <NativeSheet
            visible={visible}
            onClose={onClose}
            icon={Users}
            title={t('contacts.group')}
            subtitle={subtitle}
            size="half"
            testID="bulk-group-sheet"
            action={{
                testID: 'bulk-group-apply',
                label: remove
                    ? t('contacts.bulkTagsRemove')
                    : t('contacts.bulkTagsApply'),
                disabled: !group,
                onPress: () => {
                    if (group)
                        onApply({
                            action: remove
                                ? 'remove_from_group'
                                : 'add_to_group',
                            groupId: group.id,
                            name: group.name,
                        });
                },
            }}
        >
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                <FilterChip
                    icon={Plus}
                    label={t('contacts.bulkAddGroup')}
                    selected={!remove}
                    onPress={() => setRemove(false)}
                />
                <FilterChip
                    testID="bulk-group-mode-remove"
                    icon={Minus}
                    label={t('contacts.bulkRemoveGroup')}
                    selected={remove}
                    onPress={() => setRemove(true)}
                />
            </View>
            {groups.isPending ? <StateView kind="loading" /> : null}
            {groups.isError && !groups.data ? (
                <ErrorNotice
                    title={errorMessage(t, groups.error)}
                    onRetry={() => void groups.refetch()}
                />
            ) : null}
            {groups.data?.length === 0 ? (
                <StateView
                    kind="empty"
                    icon={Users}
                    title={t('contacts.noGroups')}
                    body={t('contacts.noGroupsBody')}
                />
            ) : null}
            <SheetSection>
                {(groups.data ?? []).map((g) => (
                    <SheetRow
                        key={g.id}
                        testID={`bulk-group-${g.id}`}
                        icon={Users}
                        title={g.name}
                        subtitle={[
                            t('contacts.count', { count: g.member_count }),
                            g.description,
                        ]
                            .filter(Boolean)
                            .join(' · ')}
                        choice="radio"
                        checked={g.id === picked}
                        onPress={() => setPicked(g.id)}
                    />
                ))}
            </SheetSection>
        </NativeSheet>
    );
}
