import {
    ArrowDownAZ,
    CalendarArrowDown,
    History,
    type LucideIcon,
} from 'lucide-react-native';

import { TagDot } from '@/features/contacts/tag-picker';
import { useT } from '@/i18n/i18n';
import { ChipBar, FilterChip } from '@/ui/kit';

import type { Template, TemplateTag } from './api';
import { TEMPLATE_SORTS, type TemplateSort } from './sort';

const SORT_ICON: Record<TemplateSort, LucideIcon> = {
    newest: CalendarArrowDown,
    used: History,
    name: ArrowDownAZ,
};

/** The order of the templates, where they are chosen. */
export function SortChips({
    value,
    onChange,
}: {
    value: TemplateSort;
    onChange: (s: TemplateSort) => void;
}) {
    const t = useT();
    return (
        <ChipBar label={t('templates.sort.label')}>
            {TEMPLATE_SORTS.map((s) => (
                <FilterChip
                    key={s}
                    testID={`template-sort-${s}`}
                    icon={SORT_ICON[s]}
                    label={t(`templates.sort.${s}`)}
                    selected={value === s}
                    onPress={() => onChange(s)}
                />
            ))}
        </ChipBar>
    );
}

export type UsedTag = Pick<TemplateTag, 'id' | 'name' | 'color'>;

/** The tags these templates have, by name (none from an older server). */
export function tagsOf(list: readonly Template[]): UsedTag[] {
    const all = new Map(
        list.flatMap((x) => x.tags ?? []).map((x) => [x.id, x]),
    );
    return [...all.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** The tags to filter by; a second tap on one shows all again. */
export function TagChips({
    tags,
    value,
    onChange,
}: {
    tags: readonly UsedTag[];
    value: string | undefined;
    onChange: (id: string | undefined) => void;
}) {
    const t = useT();
    if (!tags.length) return null;
    return (
        <ChipBar label={t('templates.tags.title')}>
            {tags.map((x) => (
                <FilterChip
                    key={x.id}
                    testID={`template-tag-${x.id}`}
                    leading={<TagDot color={x.color} />}
                    label={x.name}
                    selected={value === x.id}
                    onPress={() => onChange(value === x.id ? undefined : x.id)}
                />
            ))}
        </ChipBar>
    );
}
