import { ChevronDown } from 'lucide-react-native';

import { useTheme } from '@/design/theme';
import { useI18n } from '@/i18n/i18n';
import { ActionMenu, FilterChip } from '@/ui/kit';

import type { Department } from './api';

/**
 * The inbox's department chip: "All my departments" or one of them (a
 * member sees theirs; read_all sees every active department).
 */
export function DepartmentPicker({
    departments,
    value,
    onChange,
}: {
    departments: Department[];
    value: string | undefined;
    onChange: (id: string | undefined) => void;
}) {
    const { t } = useI18n();
    const { colors } = useTheme();
    const name = departments.find((d) => d.id === value)?.name;
    return (
        <ActionMenu
            label={t('departments.picker.label')}
            title={t('departments.picker.label')}
            testID="inbox-department"
            items={[
                {
                    id: '-',
                    title: t('departments.picker.all'),
                    checked: !value,
                },
                ...departments.map((d) => ({
                    id: d.id,
                    title: d.name,
                    checked: value === d.id,
                })),
            ]}
            onSelect={(id) => onChange(id === '-' ? undefined : id)}
        >
            <FilterChip
                label={name ?? t('departments.picker.all')}
                selected={Boolean(value)}
                trailing={
                    <ChevronDown
                        color={value ? colors.onPrimarySoft : colors.textMuted}
                        size={14}
                    />
                }
            />
        </ActionMenu>
    );
}
